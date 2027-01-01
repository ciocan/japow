in vec3 vD;
out vec4 o;
void main() {
  // Flecks and wet smears of snow, out of focus on the glass, thickest at the edges and sliding off with the wind.
  vec2 q = gl_FragCoord.xy / uSize.y, m = gl_FragCoord.xy / uSize - 0.5;
  float k = misc.x;
  vec2 slip = vec2(0.0, (1.0 - k) * 0.10);
  float smear = texture(uVapour, (q + slip) * vec2(0.55, 0.38)).r * 0.6 + texture(uVapour, (q + slip) * 1.3 + 0.4).g * 0.4;
  float veil = smoothstep(0.62, 1.10, smear * 0.72 + dot(m, m) * 1.35 + k * 0.16) * 0.55;
  float dots = 0.0;
  for (int i = 0; i < 2; i++) {
    float scale = i == 0 ? 11.0 : 23.0;
    vec2 g = (q + slip * 0.6) * scale, c = floor(g);
    ivec2 at = ivec2(c) + i * 71;
    vec4 h = vec4(texelFetch(uVapour, at & 255, 0).a, texelFetch(uVapour, (at + 97) & 255, 0).a,
      texelFetch(uVapour, (at + ivec2(31, 7)) & 255, 0).a, texelFetch(uVapour, (at + ivec2(5, 59)) & 255, 0).a);
    float size = 0.05 + 0.20 * h.g * h.g;
    float d = length(fract(g) - 0.5 - (vec2(h.r, h.b) - 0.5) * (0.9 - 2.0 * size));
    dots = max(dots, (1.0 - smoothstep(size * 0.35, size, d)) * step(1.0 - k * 0.30, h.a) * (0.35 + 0.4 * h.b));
  }
  float a = clamp(max(veil, dots), 0.0, 0.85) * smoothstep(0.0, 0.25, k);
  o = vec4(finish(skyLight(vec3(0.0, 1.0, 0.0)) * 1.05 + sunCol.rgb * 0.35) * a, a);
}
