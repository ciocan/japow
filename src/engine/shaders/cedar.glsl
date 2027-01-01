uniform sampler2D uCedar;    // growth rings, fibres, slopes along and across

// Stagger the cuts from one board to the next. Take the pixel
// footprint before the shift so the grain runs up to the join.
void cedar(inout vec3 col, inout vec3 n, float along, float row, float board, bool upright) {
  vec2 p = vec2(along * 0.31, row * 0.25);
  vec2 dx = dFdx(p), dy = dFdy(p);
  vec2 at = p + fract(vec2(0.618, 0.073) * board);
  vec4 cut = textureGrad(uCedar, at, dx, dy);
  float fade = 1.0 - smoothstep(0.07, 0.39, max(abs(dx.y), abs(dy.y)));
  float warmth = fract(board * 0.421 + 0.37) - 0.5;
  float tone = 1.0 + 1.02 * (cut.r - 0.595) + 0.32 * (cut.g - 0.5);
  col *= mix(vec3(1.0), vec3(tone) + warmth * vec3(0.19, 0.096, 0.05), fade);
  vec3 up = vec3(0.0, 1.0, 0.0);
  vec2 slope = (cut.ba - 0.5) * fade;
  slope *= vec2(0.39, 0.235);
  if (upright) slope = slope.yx;
  n = normalize(n + cross(n, up) * slope.x + up * slope.y);
}
