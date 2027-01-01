in vec3 vP; in vec2 vN; in vec4 vL; in vec2 vG;
out vec4 o;
void main() {
  vec3 n = vec3(vN.x, sqrt(max(1.0 - dot(vN, vN), 0.0)), vN.y);
  vec2 uv = vP.xz / 32.0;
  vec2 t = texture(uTrail, uv).rg;
  n = cutNormal(n, uv, t.r, 1.0);
  float ao = vL.y * (1.0 - clamp(-t.r * 1.5, 0.0, 0.55)) * underBody(vP, n);
#ifdef RESORT
  ao *= besideWall(vP);
#endif
  vec3 snow = shadeSnow(vP, n, vL.x, ao, vL.z, t.g, vG.x, vG.y);
#ifdef RESORT
  float road = texture(uCover, ((vP.xz + org.xz - uMap.xy) / uMap.z + 0.5) / uCount).a;
  snow = paved(snow, vP, n, vL.x, road);
#endif
  o = vec4(finish(snow), 1.0);
}
