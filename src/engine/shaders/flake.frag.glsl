in vec2 vQ; in float vA;
out vec4 o;
void main() {
  float a = (1.0 - smoothstep(0.2, 1.0, length(vQ))) * vA * 0.85;
  o = vec4(finish(sunCol.rgb * 0.7 + skyLight(vec3(0.0, 1.0, 0.0)) * 1.1 + scattered()) * a, a);
}
