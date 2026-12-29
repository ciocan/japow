// The rider has a shadow map of their own, 3 mm to a texel, for the snow and for the folds of their own clothes.
uniform sampler2DShadow uBody;
uniform vec4 uSelf[3];   // rows that carry a point into it, 0..1

const vec2 DISC[8] = vec2[8](vec2(-0.33, 0.13), vec2(0.42, -0.21), vec2(0.10, 0.55), vec2(-0.18, -0.62),
  vec2(0.83, 0.34), vec2(-0.86, -0.28), vec2(0.45, -0.85), vec2(-0.55, 0.80));

/** Sunlight that gets past the rider. The edge softens by `soft` metres. */
float pastBody(vec3 p, float soft) {
  vec4 w = vec4(p, 1.0);
  vec3 q = vec3(dot(uSelf[0], w), dot(uSelf[1], w), dot(uSelf[2], w));
  if (max(abs(q.x - 0.5), abs(q.y - 0.5)) > 0.49 || q.z > 1.0) return 1.0;
  float r = soft * length(uSelf[0].xyz), s = 0.0;
  float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a)) * r;
  for (int i = 0; i < 8; i++) s += texture(uBody, vec3(q.xy + turn * DISC[i], q.z));
  return s * 0.125;
}
