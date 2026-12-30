layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;
layout(location = 3) in vec4 iAt;
layout(location = 4) in vec4 iHow;
out vec3 vP;
out vec3 vN;
out vec3 vQ;
flat out float vOccupied;
flat out float vNear;
flat out vec4 vPaint;

void main() {
  vec3 p = aPos, n = aNorm;
  if (aCol.a == 46.0 || aCol.a == 47.0) {
    // The same swing as the hand in Game.sit.
    vec2 axle = vec2(-2.9,0.55);
    float ca = cos(iHow.w), sa = sin(iHow.w);
    mat2 swing = mat2(ca,sa,-sa,ca);
    p.yz = axle + swing*(p.yz-axle);
    n.yz = swing*n.yz;
  }
  float c = cos(iHow.x), s = sin(iHow.x);
  mat2 yaw = mat2(c,-s,s,c);
  p.xz = yaw * p.xz;
  n.xz = yaw * n.xz;
  vP = iAt.xyz + p;
  vN = n;
  vPaint = aCol;
  vQ = aPos;
  vOccupied = iHow.y;
  vNear = smoothstep(0.0,1.0,iHow.z);
  gl_Position = view * vec4(vP, 1.0);
}
