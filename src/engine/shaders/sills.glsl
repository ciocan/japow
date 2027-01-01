uniform sampler2D uSill;    // how close to a wall, snow height
uniform vec4 uFoot;         // centre of the square and inverse width

// Ease back to the open sky before the far edge can come into view.
vec2 atWall(vec3 p) {
  vec3 ray = p - eye.xyz;
  float d2 = dot(ray, ray);
  if (uFoot.w == 0.0 || d2 >= 138.0) return vec2(0.0);
  vec3 q = p + org.xyz - uFoot.xyz;
  vec2 foot = textureLod(uSill, q.xz * uFoot.w + 0.5, 0.0).rg;
  return vec2(foot.x * (1.0 - smoothstep(64.0, 138.0, d2)), q.y - foot.y);
}

// The foot of a wall hides the most sky beside it. Leave a
// broader soft mark in the snow along the bottom of the face.
float besideWall(vec3 p) {
  float t = atWall(p).x;
  return 1.0 - t*t*(0.37 + 0.43*t*t*t);
}
