layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;
layout(location = 3) in vec3 aBone;   // two bones and the weight of the first
uniform vec4 uBones[51];
uniform float uGlow;
out vec3 vP; out vec3 vN; out vec3 vC; out vec3 vQ; flat out float vMat; out vec4 vI;
void main() {
  int a = int(aBone.x) * 3, b = int(aBone.y) * 3;
  vec4 r0 = mix(uBones[b], uBones[a], aBone.z);
  vec4 r1 = mix(uBones[b + 1], uBones[a + 1], aBone.z);
  vec4 r2 = mix(uBones[b + 2], uBones[a + 2], aBone.z);
  vec4 p = vec4(aPos, 1.0);
  vP = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
  vN = vec3(dot(r0.xyz, aNorm), dot(r1.xyz, aNorm), dot(r2.xyz, aNorm));
  vC = aCol.rgb; vMat = aCol.w; vQ = aPos;
  vI = vec4(uGlow, 0.5, 0.0, 2.0);
  gl_Position = PROJECTION * vec4(vP, 1.0);
}
