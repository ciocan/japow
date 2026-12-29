layout(location = 0) in vec3 aAt;
layout(location = 1) in vec4 aHow;   // the normal's x and z, forest, and 2 more where it was measured, water
uniform vec2 uRange;
out vec3 vP; out vec4 vHow;
void main() {
  vP = aAt - org.xyz;
  // The earth falls away, and the air bends the light part of the way back.
  float d = length(vP.xz - eye.xz);
  vP.y -= d * d / 14640000.0;
  vHow = aHow;
  vec4 q = view * vec4(vP, 1.0);
  // The same lens with a range of its own.
  q.z = (q.w * (uRange.y + uRange.x) - 2.0 * uRange.x * uRange.y) / (uRange.y - uRange.x);
  gl_Position = q;
}
