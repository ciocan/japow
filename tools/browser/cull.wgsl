// The same four side planes as jp_view. A sample with a negative lifetime is a tree.
// For a puff, age, lifetime and time step go in the first three lanes of timing.
struct Sample {
  ball: vec4f,
  timing: vec4f,
}
struct Scene {
  planes: array<vec4f, 4>,
  eye: vec4f,
  forward: vec4f,
  items: array<Sample>,
}
@group(0) @binding(0) var<storage, read> scene: Scene;
@group(0) @binding(1) var<storage, read_write> visible: array<u32>;

@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= arrayLength(&scene.items)) { return; }
  let sample = scene.items[i];
  let p = sample.ball;
  let t = sample.timing;
  if (t.y >= 0.0) {
    let ahead = dot(p.xyz - scene.eye.xyz, scene.forward.xyz);
    visible[i] = select(0u, 1u, t.x + t.z < t.y && ahead >= 0.15);
    return;
  }
  for (var k = 0u; k < 4u; k++) {
    let plane = scene.planes[k];
    if (dot(plane, vec4f(p.xyz, 1.0)) < -p.w * length(plane.xyz)) {
      visible[i] = 0u;
      return;
    }
  }
  visible[i] = 1u;
}
