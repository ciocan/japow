"""Light a captured ride in Cycles. See docs/realism-plan.md."""

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector


def world(vector):
    x, y, z = vector[:3]
    return Vector((x, -z, y))


def axes(vectors):
    return vectors[:, [0, 2, 1]] * (1, -1, 1)


def connect(tree, node, key, value):
    socket = node.inputs[key]
    if isinstance(value, bpy.types.NodeSocket):
        tree.links.new(value, socket)
    else:
        socket.default_value = value


def node(tree, kind, *sockets):
    obj = tree.nodes.new("ShaderNode" + kind)
    for i, source in enumerate(sockets):
        if source is not None:
            connect(tree, obj, i, source)
    return obj


def number(tree, op, *sockets):
    obj = node(tree, "Math", *sockets)
    obj.operation = op
    return obj.outputs[0]


def colour(tree, attribute):
    rgb = node(tree, "VertexColor")
    rgb.layer_name = attribute
    return rgb.outputs[0]


def light(scene, data):
    basis = np.array(data["basis"]).reshape(3, 4)
    camera = bpy.data.cameras.new("Lens")
    camera.sensor_fit = "VERTICAL"
    camera.sensor_height = 24
    camera.lens = camera.sensor_height / (2 * basis[0, 3])
    camera.clip_start = 0.12
    camera.clip_end = 900
    eye = bpy.data.objects.new("Camera", camera)
    scene.collection.objects.link(eye)
    eye.matrix_world = Matrix([world(basis[0]), world(basis[1]), -world(basis[2])]).transposed().to_4x4()
    eye.location = world(data["eye"])
    scene.camera = eye

    # For a white Lambertian surface the outgoing radiance is irradiance / pi.
    ray = bpy.data.lights.new("Sun", "SUN")
    rgb = np.array(data["light"][:3])
    scale = max(rgb)
    ray.energy = math.pi * scale
    ray.color = rgb / scale
    ray.angle = math.radians(0.53)
    sun = bpy.data.objects.new("Sun", ray)
    scene.collection.objects.link(sun)
    sun.rotation_euler = world(data["sun"]).to_track_quat("Z", "Y").to_euler()
    scene.world = sky = bpy.data.worlds.new("Sky")
    if bpy.app.version < (5, 0, 0):
        sky.use_nodes = True
    tree = sky.node_tree
    # Match the game's dome. Cycles integrates its light over the hemisphere.
    direction = node(tree, "TexCoord").outputs["Generated"]
    height = node(tree, "SeparateXYZ", direction).outputs["Z"]
    decay = number(tree, "MULTIPLY", -3.6, number(tree, "MAXIMUM", 0.0, height))
    blend = number(tree, "EXPONENT", decay)
    def to(rgb):
        return (*rgb[:3], 1)

    dome = node(tree, "MixRGB", blend, to(data["zenith"]), to(data["horizon"]))
    connect(tree, tree.nodes["Background"], "Color", dome.outputs[0])


def material(name, base=None, snow=False, glass=False, steel=False):
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    tree = mat.node_tree
    coat = tree.nodes["Principled BSDF"]
    if snow:
        tint = (0.85, 0.88, 0.91, 1)
        rough = 0.64
        # The piste is combed at 55 mm intervals. Use distance across the slope.
        lateral = node(tree, "Attribute")
        lateral.attribute_name = "Across"
        pitch = number(tree, "MULTIPLY", math.tau / 0.055, lateral.outputs["Fac"])
        ridge = number(tree, "SINE", pitch)
        groom = node(tree, "Attribute")
        groom.attribute_name = "Pressed"
        height = number(tree, "MULTIPLY", ridge, groom.outputs["Fac"])
        noise = node(tree, "TexNoise", node(tree, "NewGeometry").outputs["Position"])
        noise.inputs["Scale"].default_value = 22
        height = number(tree, "ADD", height, number(tree, "MULTIPLY", 1.8, noise.outputs[0]))
        bump = node(tree, "Bump")
        connect(tree, bump, "Height", height)
        bump.inputs["Distance"].default_value = 0.0025
        connect(tree, coat, "Normal", bump.outputs[0])
    elif glass:
        # A blue coating over a reflective curved surface.
        tint = (0.095, 0.30, 0.88, 1)
        rough = 0.095
    else:
        # A camera ray sees the full resolution paint, before any lighting.
        # Rays from elsewhere on the mountain use paint at the vertices.
        tint = colour(tree, "Colour")
        if base:
            uv = node(tree, "TexCoord").outputs["Window"]
            image = bpy.data.images.load(str(base) + "-albedo.png")
            image.colorspace_settings.name = "Non-Color"
            sample = node(tree, "TexImage")
            sample.image = image
            connect(tree, sample, "Vector", uv)
            pixel = sample.outputs["Color"]
            decode = node(tree, "VectorMath", pixel, pixel)
            decode.operation = "MULTIPLY"
            primary = node(tree, "LightPath").outputs["Is Camera Ray"]
            tint = node(tree, "MixRGB", primary, tint, decode.outputs[0]).outputs[0]
        finish = node(tree, "SeparateXYZ", colour(tree, "Finish"))
        rough = finish.outputs["X"]
    connect(tree, coat, "Base Color", tint)
    connect(tree, coat, "Roughness", rough)
    if glass or steel:
        coat.inputs["Metallic"].default_value = 1.0
    return mat


def surface(scene, base, data, name, materials):
    spec = data[name]
    points = np.fromfile(f"{base}-{name}-v.bin", dtype="<f4").reshape(spec["n"], spec["stride"])
    faces = np.fromfile(f"{base}-{name}-i.bin", dtype="<u2").reshape(spec["triangles"], 3)
    if faces.max() >= len(points) or not np.isfinite(points).all():
        raise ValueError(f"Bad mesh for {name}")
    xyz = axes(points[:, :3])
    if name == "person":
        normals = axes(points[:, 3:6])
        normals /= np.maximum(1e-8, np.linalg.norm(normals, axis=1, keepdims=True))
        packed = np.fromfile(f"{base}-paint.bin", np.uint8).reshape(2, len(xyz), 4).astype(np.float32) / 255
        paint, finish = packed
        paint[:, :3] **= 2
    else:
        if name == "snow":
            xz = points[:, 3:5]
            pressed, across = points[:, 5:7].T
        else:
            xz = points[:, 4:6]
            pressed, across = points[:, 9], points[:, 3]
            x1, x2, z1, z2 = data["hole"]
            x, z = across[faces].mean(axis=1), points[faces, 2].mean(axis=1)
            faces = faces[(x < x1) | (x > x2) | (z < z1) | (z > z2)]
        up = np.sqrt(np.maximum(0, 1 - np.sum(xz * xz, axis=1)))
        normals = np.column_stack((xz[:, 0], -xz[:, 1], up))

    a, b, c = xyz[faces].transpose(1, 0, 2)
    face_normal = np.cross(b - a, c - a)
    flip = np.sum(face_normal * normals[faces].sum(axis=1), axis=1) < 0
    faces[flip] = faces[flip, ::-1]
    faces = faces[np.linalg.norm(face_normal, axis=1) > 1e-12]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(xyz.tolist(), [], faces.tolist(), shade_flat=False)
    mesh.update()
    mesh.normals_split_custom_set_from_vertices(normals.tolist())
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    if name == "person":
        for key, values in [("Colour", paint), ("Finish", finish)]:
            layer = mesh.color_attributes.new(name=key, type="FLOAT_COLOR", domain="POINT")
            layer.data.foreach_set("color", values.ravel())
        for mat in materials[1:]:
            mesh.materials.append(mat)
        mirror = finish[faces, 2].mean(axis=1) > 0.5
        steel = (points[faces[:, 0], 6] == 5) & (points[faces, 9].mean(axis=1) > 2.76)
        mesh.polygons.foreach_set("material_index", mirror.astype(np.int32) + 2 * steel.astype(np.int32))
    else:
        for key, values in [("Across", across), ("Pressed", pressed)]:
            layer = mesh.attributes.new(name=key, type="FLOAT", domain="POINT")
            layer.data.foreach_set("value", values.copy())
        mesh.materials.append(materials[0])


def render(base, data, samples, threads):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = data["w"]
    scene.render.resolution_y = data["h"]
    scene.render.resolution_percentage = 100
    scene.render.threads_mode = "FIXED"
    scene.render.threads = threads
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.seed = 4242
    light(scene, data)
    mats = [material("Snow", snow=True), material("Kit", base), material("Lens", glass=True), material("Edge", steel=True)]
    for name in data:
        if name in ("person", "snow") or name.startswith("strip"):
            surface(scene, base, data, name, mats)
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.render.filepath = str(base) + ".exr"
    bpy.ops.render.render(write_still=True)


def read(path, raw=False):
    image = bpy.data.images.load(str(path))
    if raw:
        image.colorspace_settings.name = "Non-Color"
    w, h = image.size
    a = np.empty(4 * w * h, np.float32)
    image.pixels.foreach_get(a)
    bpy.data.images.remove(image)
    return a.reshape(h, w, 4)[:, :, :3]


def display(data, rgb):
    # Apply precisely the same exposure and display transform to the reference.
    night, snow = data["sun"][3], data["zenith"][3]
    sun, horizon, zenith = (np.array(data[k][:3]) for k in ("light", "horizon", "zenith"))
    y, x = np.indices(rgb.shape[:2], dtype=np.float32)
    w, h = data["w"], data["h"]
    r2 = ((x + 0.5) / w - 0.5) ** 2 + ((y + 0.5) / h - 0.5) ** 2
    exposure = (0.47 + 0.29 * snow) * (1 - night) + 0.80 * night
    c = np.maximum(0, rgb) * ((1 - 0.42 * r2[:, :, None]) * exposure)
    hue = sun * 0.55 + horizon * 0.60 + zenith * 0.25
    weights = (0.30, 0.55, 0.15)
    hue /= hue @ weights
    c /= 1 + (hue - 1) * (0.58 - 0.30 * night)
    c = c * (2.35 * c + 0.053) / (c * (2.35 * c + 0.60) + 0.14)
    c = np.maximum(c, 0) ** 0.4545
    c += 0.166 * (c * c * (3 - 2 * c) - c)
    room = np.minimum(1 - c.max(axis=2), c.min(axis=2))
    colour = np.minimum(0.12, room * 0.98)
    return c + (c - (c @ weights)[:, :, None]) * colour[:, :, None]


def compare(base, data):
    raw = read(str(base) + ".exr")
    frame = read(str(base) + ".png", raw=True)
    mask = read(str(base) + "-mask.png", raw=True)
    ref = display(data, raw)
    if ref.shape != frame.shape or not np.isfinite(ref).all():
        raise ValueError(f"{base} bad render")
    image = bpy.data.images.new("Reference", width=data["w"], height=data["h"], alpha=False)
    image.colorspace_settings.name = "Non-Color"
    rgba = np.ones((*ref.shape[:2], 4), dtype=np.float32)
    rgba[:, :, :3] = ref
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(base) + "-cycles.png"
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)
    rows = {}
    kinds = ["jacket", "pants", "goggles", "steel", "board", "gear", "snow", "sky"]
    for i, name in enumerate(kinds, 1):
        tag = np.array((i / 10, i * 0.43 % 1, i * 0.71 % 1), dtype=np.float32)
        chosen = np.all(np.abs(mask - tag) < 0.006, axis=2)
        if name != "steel":
            for j in (0, 1):
                chosen &= np.roll(chosen, 1, axis=j) & np.roll(chosen, -1, axis=j)
        count = int(chosen.sum())
        if count < 10:
            continue
        row = rows[name] = {"pixels": count}
        for key, source in [("webgl", frame), ("cycles", ref)]:
            colors = source[chosen] * 255
            gray = colors @ (0.2126, 0.7152, 0.0722)
            row[key] = {
                "median": np.median(colors, axis=0).round().astype(int).tolist(),
                "levels": np.percentile(gray, [5, 50, 95]).round().astype(int).tolist(),
                "clipped": int(np.count_nonzero(gray > 254.5)),
            }
        row["error"] = round(float(np.abs(frame[chosen] - ref[chosen]).mean()) * 255, 2)
        print(data["name"], name, count, row["webgl"]["median"], row["cycles"]["median"], row["error"])
    expected = {'snow', 'sky', 'jacket', 'pants', 'board', 'goggles'}
    if data['name'] == 'edge':
        expected.add('steel')
    if not expected <= rows.keys():
        raise ValueError(f"{base} missing swatches {expected - rows.keys()}")
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("path", type=Path)
    parser.add_argument("--samples", type=int, default=64)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--name")
    parser.add_argument("--compare", action="store_true")
    options = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    folder = options.path.resolve()
    rows = json.loads((folder / "study.json").read_text())
    report = {}
    for data in rows:
        if options.name and data["name"] != options.name:
            continue
        base = folder / "tools/shots" / ("study-" + data["name"])
        if not options.compare:
            render(base, data, options.samples, options.threads)
        report[data["name"]] = compare(base, data)
    if not report or (not options.name and len(report) != 5):
        raise ValueError("Incomplete set of frames")
    output = "swatches.json" if not options.name else f"swatches-{options.name}.json"
    (folder / output).write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
