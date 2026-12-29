in vec3 vP; in vec2 vN; in vec4 vL; in vec2 vG;
out vec4 o;
void main() {
  vec3 n = vec3(vN.x, sqrt(max(1.0 - dot(vN, vN), 0.0)), vN.y);
  const float e = 0.03125;
  vec2 uv = vP.xz / 32.0;
  vec2 t = texture(uTrail, uv).rg;
  float x0 = texture(uTrail, uv - vec2(e / 32.0, 0.0)).r, x1 = texture(uTrail, uv + vec2(e / 32.0, 0.0)).r;
  float z0 = texture(uTrail, uv - vec2(0.0, e / 32.0)).r, z1 = texture(uTrail, uv + vec2(0.0, e / 32.0)).r;
  n = normalize(n + vec3(x0 - x1, 0.0, z0 - z1) / (2.0 * e) * 0.85);
  float ao = vL.y * (1.0 - clamp(-t.r * 1.5, 0.0, 0.55)) * underBody(vP, n);
  vec3 snow = shadeSnow(vP, n, vL.x, ao, vL.z, t.g, vG.x, vG.y);
#ifdef RESORT
  float road = texture(uCover, ((vP.xz + org.xz - uMap.xy) / uMap.z + 0.5) / uCount).a;
  snow = paved(snow, vP, n, vL.x, road);
#endif
  o = vec4(finish(snow), 1.0);
}
