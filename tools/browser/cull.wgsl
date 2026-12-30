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

// The first four words are the arguments of drawIndirect.
struct Draw {
  vertices: u32,
  instances: atomic<u32>,
  firstVertex: u32,
  firstInstance: u32,
  indices: array<u32>,
}
@group(0) @binding(2) var<storage, read_write> trees: Draw;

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
  // Only opaque trees can be drawn in workgroup order.
  let slot = atomicAdd(&trees.instances, 1u);
  trees.indices[slot] = i;
}

// Each tree owns a pixel in the 64 by 64 test image, starting at the top left.
@vertex
fn mark(@location(0) tree: u32) -> @builtin(position) vec4f {
  let centre = vec2f(vec2u(tree % 64u, tree / 64u)) + vec2f(0.5);
  let clip = centre * vec2f(1.0 / 32.0, -1.0 / 32.0) + vec2f(-1.0, 1.0);
  return vec4f(clip, 0.0, 1.0);
}

@fragment
fn ink() -> @location(0) u32 {
  return 1u;
}
