in vec3 vP; in vec2 vN; in vec4 vL; in float vU;
out vec4 o;
void main() {
  vec3 n = vec3(vN.x, sqrt(max(1.0 - dot(vN, vN), 0.0)), vN.y);
  float ao = vL.y, churn = 0.0;
#ifdef NEAR
  if (vU > hole.x && vU < hole.y && vP.z > hole.z && vP.z < hole.w) discard;
  vec2 off = abs(vP.xz - uRider.xz);
  float near = 1.0 - smoothstep(13.0, 15.5, max(off.x, off.y));
  if (near > 0.0) {
    const float e = 0.125;
    vec2 t = texture(uTrail, vP.xz / 32.0).rg;
    float tx = texture(uTrail, (vP.xz + vec2(e, 0.0)) / 32.0).r;
    float tz = texture(uTrail, (vP.xz + vec2(0.0, e)) / 32.0).r;
    n = normalize(n + vec3(t.r - tx, 0.0, t.r - tz) / e * near);
    ao *= 1.0 - clamp(-t.r * 1.3, 0.0, 0.5) * near;
    churn = t.g * near;
  }
#endif
  o = vec4(finish(shadeSnow(vP, n, vL.x, ao, vL.z, churn, vL.w, vU)), 1.0);
}
