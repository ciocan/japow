in vec2 vQ; in float vA;
out vec4 o;
void main() {
  float a = smoothstep(1.0, 0.2, length(vQ)) * vA * 0.85;
  o = vec4(finish(sunCol.rgb * 0.7 + skyLight(vec3(0.0, 1.0, 0.0)) * 1.1) * a, a);
}
