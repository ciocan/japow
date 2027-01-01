// The rider has a shadow map of their own, 3 mm to a texel, for the snow and for the folds of their own clothes.
uniform ShadowMap uBody;
uniform vec4 uSelf[3];   // rows that carry a point into it, 0..1

const vec2 DISC[8] = vec2[8](vec2(-0.33, 0.13), vec2(0.42, -0.21), vec2(0.10, 0.55), vec2(-0.18, -0.62),
  vec2(0.83, 0.34), vec2(-0.86, -0.28), vec2(0.45, -0.85), vec2(-0.55, 0.80));

// The same depth map, without comparison or interpolation.
uniform sampler2D uSilhouette;

float pastBody(vec3 p, float soft) {
  vec4 w = vec4(p, 1.0);
  vec3 q = vec3(dot(uSelf[0], w), dot(uSelf[1], w), dot(uSelf[2], w));
  if (max(abs(q.x - 0.5), abs(q.y - 0.5)) > 0.49 || q.z > 1.0) return 1.0;
  // The sun spans about half a degree. Across the map its radius
  // grows by 4.65 mm per metre from the edge that blocks it.
  float scale = length(uSelf[0].xyz);
  // The chest is 2.5 m into the map. Start searching 90 cm above it.
  float reach = clamp((q.z * 60.0 - 1.6) * 0.00465, soft * 0.65, 0.05);
  float gap = blocker(uSilhouette, q, reach * scale, 60.0);
  if (gap == 0.0) return visibility(uBody, q);
  // At the board, keep one texel to soften the steps in the edge.
  float r = clamp(0.00465 * gap, 0.003125, 0.06) * scale, s = 0.0;
  float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a)) * r;
  for (int i = 0; i < 8; i++) s += visibility(uBody, vec3(q.xy + turn * DISC[i], q.z));
  return s * 0.125;
}
