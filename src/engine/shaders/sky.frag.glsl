in vec3 vD;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  vec3 d = normalize(vD);
  float night = sunDir.w, snow = zenith.w;
  vec3 c = airCol(d);
  float s = dot(d, sunDir.xyz);
  if (d.y > 0.0) {
    if (night > 0.02) {
      vec2 g = vec2(atan(d.x, -d.z) * 70.0, d.y * 78.0);
      vec2 cell = floor(g);
      float r = hash(cell);
      vec2 at = vec2(hash(cell + 7.1), hash(cell + 3.7)) * 0.7 + 0.15;
      float tw = 0.7 + 0.3 * sin(eye.w * (1.0 + r * 3.0) + r * 60.0);
      c += vec3(0.8, 0.9, 1.0) * smoothstep(0.10, 0.0, length(fract(g) - at)) * step(0.80, r) * (r - 0.78) * 6.0 * tw * night * smoothstep(0.02, 0.25, d.y);
      float moon = smoothstep(0.99935, 0.99945, s);
      c = mix(c, vec3(1.25, 1.18, 1.0) * (0.8 + 0.35 * texture(uVapour, d.xy * 5.0).r), moon * night);
    }
    // A camera never shows the disc of the sun. It burns out and bleeds into the sky around it.
    float off = max(1.0 - s, 0.0);
    c += sunCol.rgb * (7.0 * exp(-off * 7000.0) + 1.1 * exp(-off * 900.0) + 0.34 * exp(-off * 110.0) + 0.10 * exp(-off * 16.0)) * (1.0 - night) * (1.0 - snow * 0.85);
    vec2 uv = d.xz / (d.y + 0.16) * 0.10 + vec2(eye.w * 0.0016, 0.0);
    float n = texture(uVapour, uv).r * 0.65 + texture(uVapour, uv * 2.7 + 0.31).g * 0.35;
    float cover = smoothstep(0.84 - sunCol.w * 0.66, 1.30 - sunCol.w * 0.52, n);
    float thick = texture(uVapour, uv + sunDir.xz * 0.025).r;
    vec3 puff = mix(horizon.rgb * 0.95 + sunCol.rgb * 0.16, horizon.rgb * 0.62 + zenith.rgb * 0.30, clamp(thick * 1.2 - 0.1, 0.0, 1.0));
    c = mix(c, puff, cover * smoothstep(0.0, 0.16, d.y) * 0.9);
  }
#ifndef RESORT
  float haze = 1.0 - snow;
  if (d.z < -0.15 && haze > 0.02) {
    vec2 q = vec2(d.x, d.y) / -d.z;
    const float H = 0.205;
    vec2 m = vec2(q.x - 0.055, q.y);
    if (m.y < H * 1.02 && m.y > -0.02) {
      float x = abs(m.x);
      float drop = max(H * 1.03 - m.y, 0.004);
      float fan = m.x / drop;
      float rough = texture(uVapour, vec2(fan * 0.045 + 0.13, drop * 1.3)).r;
      float rough2 = texture(uVapour, vec2(fan * 0.045 + 0.138, drop * 1.3)).r;
      float top = H * exp(-max(x - 0.018, 0.0) * 4.3) * (1.0 - smoothstep(0.55, 1.1, x)) + (rough - 0.5) * 0.010;
      float mask = smoothstep(0.0, 0.0022, top - m.y);
      float across = clamp(m.x / 0.10, -1.0, 1.0);
      float face = 0.5 + 0.42 * across * sign(sunDir.x) * abs(sunDir.x) + (rough - rough2) * 5.5;
      vec3 bright = (sunCol.rgb * 0.62 + skyLight(vec3(0.0, 1.0, 0.0)) * 0.55);
      vec3 dim = zenith.rgb * 0.62 + horizon.rgb * 0.22;
      vec3 rock = mix(dim, bright, clamp(face, 0.0, 1.0));
      float woods = smoothstep(0.078, 0.028, m.y + (rough - 0.5) * 0.06);
      rock = mix(rock, dim * 0.50, woods * 0.62);
      float mist = clamp(0.24 + smoothstep(0.125, 0.0, m.y) * 0.72, 0.0, 1.0);
      c = mix(c, mix(rock, airCol(vec3(d.x, 0.0, d.z)), mist), mask * haze);
      float near = texture(uVapour, vec2(q.x * 0.33 + 0.6, 0.27)).r * 0.060 + texture(uVapour, vec2(q.x * 1.5, 0.61)).g * 0.012 - 0.006;
      c = mix(c, mix(dim * 0.62, airCol(vec3(d.x, 0.0, d.z)), 0.42 + smoothstep(0.045, 0.0, m.y) * 0.5), smoothstep(0.0, 0.0018, near - m.y) * haze);
    }
  }
#endif
  if (d.y < 0.0) {
    vec2 uv = d.xz / (0.03 - d.y) * 0.05;
    float n = texture(uVapour, uv + eye.w * 0.001).r;
    vec3 sea = horizon.rgb * (0.72 + 0.45 * n) + sunCol.rgb * 0.16 * n;
    c = mix(c, sea, smoothstep(0.0, -0.10, d.y) * 0.85);
  }
  c = finish(c);
  o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
