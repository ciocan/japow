vec3 paved(vec3 col, vec3 p, vec3 n, float sun, float road) {
  if (road <= 0.0) return col;
  float grain = texture(uVapour, (p.xz + org.xz) * 0.09).r;
  float bare = smoothstep(0.25, 0.60, road + (grain - 0.5) * 0.5) * min(road * 1.3, 1.0);
  float lit = max(dot(n, sunDir.xyz), 0.0);
  return mix(col, withFog(vec3(0.085, 0.088, 0.096) * (0.75 + 0.5 * grain) * (sunCol.rgb * lit * sun + skyLight(n)), p), bare);
}
