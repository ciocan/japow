layout(location = 0) in vec4 aPos;   // x, y, z, u
layout(location = 1) in vec2 aNorm;
layout(location = 2) in vec4 aLight; // sun, contact shade, lantern glow, how pressed
uniform vec2 uAt;
out vec3 vP; out vec2 vN; out vec4 vL; out float vU;
void main() {
  vP = vec3(aPos.x - org.x, aPos.y + uAt.x, aPos.z + uAt.y);
  vN = aNorm; vL = aLight; vU = aPos.w;
  gl_Position = view * vec4(vP, 1.0);
}
