in vec3 vP; in vec2 vN; in vec4 vL; in float vU;
out vec4 o;
void main() {
  vec3 n = vec3(vN.x, sqrt(max(1.0 - dot(vN, vN), 0.0)), vN.y);
  float ao = vL.y, churn = 0.0;
#ifdef NEAR
  if (vU > hole.x && vU < hole.y && vP.z > hole.z && vP.z < hole.w) discard;
  churn = outerTrack(vP,n,ao);
#endif
  o = vec4(finish(shadeSnow(vP, n, vL.x, ao, vL.z, churn, vL.w, vU)), 1.0);
}
