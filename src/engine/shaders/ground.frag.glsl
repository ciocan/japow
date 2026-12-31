in vec3 vP;
out vec4 o;
void main() {
  if (vP.x > hole.x && vP.x < hole.y && vP.z > hole.z && vP.z < hole.w) discard;
  vec2 f = clamp((vP.xz + org.xz - uMap.xy) / uMap.z, vec2(0.0), uCount - 1.001);
  vec2 uv = (f + 0.5) / uCount;
  vec2 lean = texture(uSlope, uv).xy;
  vec4 cover = texture(uCover, uv);
  vec3 n = vec3(lean.x, sqrt(max(1.0 - dot(lean, lean), 0.0)), lean.y);
  ivec2 c = ivec2(f);
  vec2 t = f - vec2(c);
  float a = aside(c), right = aside(c + ivec2(1, 0)), below = aside(c + ivec2(0, 1)), last = aside(c + ivec2(1, 1));
  float u = mix(mix(a, right, t.x), mix(below, last, t.x), t.y);
  // Where two pistes meet they count from different sides. The machines leave plain pressed snow there.
  if (max(max(a, right), max(below, last)) - min(min(a, right), min(below, last)) > 6.0) u = 0.0;
  float ao = cover.b * besideWall(vP), churn = 0.0;
  vec2 off = abs(vP.xz - uRider.xz);
  float near = 1.0 - smoothstep(13.0, 15.5, max(off.x, off.y));
  if (near > 0.0) {
    const float e = 0.125;
    vec2 k = texture(uTrail, vP.xz / 32.0).rg;
    float tx = texture(uTrail, (vP.xz + vec2(e, 0.0)) / 32.0).r;
    float tz = texture(uTrail, (vP.xz + vec2(0.0, e)) / 32.0).r;
    n = normalize(n + vec3(k.r - tx, 0.0, k.r - tz) / e * near);
    ao *= 1.0 - clamp(-k.r * 1.3, 0.0, 0.5) * near;
    churn = k.g * near;
  }
  vec3 col = paved(shadeSnow(vP, n, cover.g, ao, 0.0, churn, cover.r, u), vP, n, cover.g, cover.a);
  // Past the last tree the forest is a brown haze of twigs over the snow.
  float dist = length(vP - eye.xyz);
  // From above, twigs darken the snow between the nearer trees too. Only that view has a hole turned inside out.
  float under = hole.x > hole.y ? smoothstep(90.0, 320.0, dist) : 0.0;
  float wood = clamp((1.0 - cover.b) * 2.1, 0.0, 1.0) * max(smoothstep(uMap.w * 0.78, uMap.w, dist), 0.55 * under);
  if (wood > 0.0) {
    float grain = texture(uVapour, (vP.xz + org.xz) * 0.021).r;
    vec3 twigs = vec3(0.17, 0.145, 0.14) * (0.7 + 0.6 * grain) * (sunCol.rgb * (0.42 - 0.086 * under) * cover.g + skyLight(n) * 0.9);
    col = mix(col, withFog(twigs, vP), wood * (0.80 + 0.08 * under));
  }
  // Match the fine survey to the wider one. Keep the snow solid
  // on the ride and through the last part of the descent to the piste.
  float alpha = 1.0;
  if (hole.x > hole.y) {
    vec2 inset = min(f, uCount - 1.0 - f) * uMap.z;
    float height = max(0.0, eye.y - vP.y);
    // Let the treeline cross the edge at different distances.
    float rim = texture(uVapour, (vP.xz + org.xz) * 0.00029).g;
    float margin = clamp(dist * 0.15, 55.0, 640.0) * (1.0 - 0.39 * rim);
    // Stop the blend short of the nearest groomed start.
    margin = mix(margin, min(110.0, margin), cover.r);
    float inside = smoothstep(0.0, margin, inset.x) * smoothstep(0.0, margin, inset.y);
    alpha = mix(1.0, inside, smoothstep(180.0, 530.0, height));
  }
  o = vec4(finish(col) * alpha, alpha);
}
