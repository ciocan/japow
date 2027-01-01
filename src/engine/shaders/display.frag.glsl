uniform sampler2D uScene;
out vec4 o;
void main() {
  vec3 c = texelFetch(uScene, ivec2(gl_FragCoord.xy), 0).rgb / uScale;
  // Half a step each way. A still frame keeps the same pattern.
  float d = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  o = vec4(develop(c) + d / 255.0, 1.0);
}
