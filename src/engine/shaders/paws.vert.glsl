layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aPrint;
out vec3 vP;
out vec3 vPrint;
void main() {
  vP = aPosition;
  vPrint = aPrint;
  gl_Position = view * vec4(aPosition, 1.0);
}
