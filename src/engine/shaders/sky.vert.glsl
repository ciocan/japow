out vec3 vD;
void main() {
  vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vD = camF.xyz + camR.xyz * q.x * camR.w * camU.w + camU.xyz * q.y * camR.w;
  gl_Position = vec4(q, 1.0, 1.0);
}
