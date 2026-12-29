in vec3 vP; in vec4 vHow;
out vec4 o;
void main() {
  vec3 n = vec3(vHow.x, sqrt(max(1.0 - dot(vHow.xy, vHow.xy), 0.0)), vHow.y);
  vec2 w = vP.xz + org.xz;
  float lit = clamp((dot(n, sunDir.xyz) + 0.1) / 1.1, 0.0, 1.0);
  float grain = texture(uVapour, w * 0.0021).r * 0.6 + texture(uVapour, w * 0.0083).g * 0.4;
  // Close by, the forest has clearings and the crowns have a grain. Far away both even out.
  float dist = length(vP - eye.xyz), fine = 1.0 - smoothstep(1800.0, 4500.0, dist);
  // Two sizes at different angles, so that the pattern does not show where it repeats.
  vec2 a = mat2(0.80, 0.60, -0.60, 0.80) * w, b = mat2(0.28, -0.96, 0.96, 0.28) * w;
  float gaps = texture(uVapour, a * 0.00137 + 0.37).r * 0.45 + texture(uVapour, b * 0.0061).g * 0.35 + texture(uVapour, a * 0.0173).r * 0.20;
  float twigs = texture(uVapour, w * 0.021).r;
  // A guess at where the forest ends needs a ragged edge. Where it was measured, the edge is ragged enough.
  bool known = vHow.z > 1.5;
  float wood = known ? smoothstep(0.15, 0.80, vHow.z - 2.0 + (grain - 0.5) * 0.25) : smoothstep(0.30, 0.62, vHow.z + (grain - 0.5) * 0.9);
  if (!known) wood *= mix(1.0, smoothstep(0.36, 0.50, gaps), fine);
  vec3 col = mix(vec3(0.88, 0.91, 0.95), (known ? vec3(0.135, 0.12, 0.12) : vec3(0.17, 0.158, 0.16)) * mix(1.0, 0.7 + 0.6 * twigs, fine), wood * (known ? 0.88 : 0.82));
  vec3 c = col * (sunCol.rgb * lit + skyLight(n));
  vec3 v = normalize(eye.xyz - vP);
  c = mix(c, vec3(0.02, 0.05, 0.09) + airCol(reflect(-v, vec3(0.0, 1.0, 0.0))) * (0.10 + 0.75 * pow(1.0 - max(v.y, 0.0), 6.0)), vHow.w);
  o = vec4(finish(withFog(c, vP)), 1.0);
}
