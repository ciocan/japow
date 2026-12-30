layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;
layout(location = 3) in vec4 iAt;
layout(location = 4) in vec4 iHow;
out vec3 vP;
out vec3 vN;
out vec3 vQ;
flat out vec4 vPaint;

void main() {
  vec3 p = aPos, n = aNorm;
  float c = cos(iHow.x), s = sin(iHow.x);
  mat2 yaw = mat2(c,-s,s,c);
  p.xz = yaw * p.xz;
  n.xz = yaw * n.xz;
  vP = iAt.xyz + p;
  vN = n;
  vPaint = aCol;
  vQ = aPos;
  gl_Position = view * vec4(vP, 1.0);
}
