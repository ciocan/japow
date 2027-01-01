in vec3 vD;
out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

#ifndef RESORT
uniform sampler2D uPeak;
vec3 highCountry(vec3 sky, vec3 d, float snow) {
  // The volcano stays across the valley. The real mountains have
  // their own survey and horizon.
  float clear = 1.0 - smoothstep(0.04, 0.93, snow);
  if (clear <= 0.0 || d.y > 0.24 || d.y < -0.48) return sky;
  vec3 air = airCol(vec3(d.x, 0.0, d.z));
  vec3 blue = dome(vec3(0.0, 1.0, 0.0));
  vec2 ground = d.xz * 0.46;
  vec3 wisps = texture(uVapour, ground + vec2(0.0, d.y * 1.63)).rgb;
  clear *= 1.0 - smoothstep(0.19, 0.23, d.y);
  vec3 c = sky;
  if (d.z < -0.66) {
    vec2 p = (d.xy / -d.z - vec2(0.055, -0.003)) * vec2(1.09, 1.12);
    vec2 uv = vec2(p.x / 1.12 + 0.5, p.y / 0.21);
    vec4 peak = texture(uPeak, uv);
    float cover = peak.a * smoothstep(-0.02, -0.003, p.y) * (1.0 - smoothstep(0.44, 0.56, abs(p.x)));
    if (cover > 0.0) {
      vec2 side = vec2(2.0 * peak.r - 1.0, peak.g);
      vec3 n = vec3(side.x, sqrt(max(1.0 - dot(side, side), 0.0)), side.y);
      vec4 grain = texture(uVapour, p * vec2(3.9, 2.3));
      float ridge = texture(uVapour, vec2(p.x / max(0.25 - p.y, 0.048), p.y) * vec2(0.81, 3.9)).b;
      float nl = dot(n, sunDir.xyz);
      float lit = max(nl + 0.06, 0.0) * (0.88 + 0.18 * ridge);
      vec3 snowLight = blue * (1.0 + 0.23 * n.y) + horizon.rgb * 0.38 + sunCol.rgb * (0.06 + lit);
      float thin = (1.0 - smoothstep(0.21, 0.74, n.y)) * (0.54 + 0.45 * grain.g);
      vec3 ice = snowLight * vec3(0.95, 0.97, 1.0) * (0.85 + 0.17 * grain.b - 0.30 * thin);
      float forest = clamp(peak.b + 0.62 * (grain.g - 0.58) + 0.48 * (grain.a - 0.5), 0.0, 1.0);
      vec3 trees = (blue * 0.34 + sunCol.rgb * (0.13 * lit)) * (0.42 + 0.87 * grain.b + 0.28 * grain.a);
      vec3 face = mix(trees, ice, forest);
      float distanceFog = 0.13 + 0.028 * (1.0 - smoothstep(0.025, 0.135, p.y));
      c = mix(c, mix(face, air, distanceFog), cover);
    }
    // A cap of blowing snow catches the wind on the ridge.
    vec2 drift = p - vec2(0.021, 0.174);
    float cap = 1.0 - smoothstep(0.24, 1.1, length(drift * vec2(9.4, 37.0)));
    float plume = texture(uVapour, p * vec2(2.1, 4.7) - vec2(eye.w * 0.002, 0.0)).g;
    c = mix(c, air * 1.14 + sunCol.rgb * 0.25, cap * plume * (0.48 + 0.25 * sunCol.w));
  }
  // Two overlapping shoulders. The lower one breaks into small
  // snowfields where the valley opens.
  vec3 hills = texture(uVapour, ground * 1.72 + vec2(0.0, d.y * 4.0)).rgb;
  vec4 trees = texture(uVapour, ground * 5.7 + vec2(0.0, d.y * 9.0));
  float high = 0.068 * wisps.r + 0.019 * hills.g + 0.006 * trees.r - 0.012;
  float ridge = smoothstep(-0.0006, 0.002, high - d.y);
  vec2 grove = vec2(d.x - d.z * 0.47, 2.8 * d.y);
  vec4 branches = texture(uVapour, grove * vec2(5.5, 6.4));
  float groveLight = clamp(0.45 * branches.g + 0.32 * branches.a + 0.37 * trees.b + 0.33 * hills.g, 0.0, 1.0);
  vec3 rock = blue * (0.22 + 0.21 * trees.r + 0.14 * branches.b) + sunCol.rgb * (0.033 * groveLight * groveLight);
  c = mix(c, mix(rock, air, 0.20), ridge);
  float near = 0.063 * wisps.g + 0.020 * hills.r + trees.b * 0.001 - 0.063;
  float wood = smoothstep(-0.002, 0.003, near - d.y);
  float gap = smoothstep(0.66, 0.84, hills.g + 0.08 * trees.r + 0.077 * branches.g);
  vec3 bank = blue * (0.2 + 0.115 * branches.b + 0.31 * gap) + sunCol.rgb * (0.016 * groveLight + 0.055 * gap);
  c = mix(c, mix(bank, air, 0.155), wood);
  // Cloud pools in the valley. Keep its top broken by the wind.
  float sea = 1.0 - smoothstep(-0.165, 0.01, d.y + 0.03 * (wisps.g - 0.5) + 0.026 * hills.r + 0.009 * trees.r);
  c = mix(c, sky, sea);
  // A low wooded spur stands out of the mist. Fade it into the
  // same air the course sees at the end of its longest sight line.
  float shoulder = 0.109 * wisps.g + 0.021 * hills.g + trees.r * 0.0035 - 0.196;
  float front = smoothstep(-0.006, 0.008, shoulder - d.y) * smoothstep(-0.39, -0.165, d.y);
  float gullies = smoothstep(0.48, 0.92, 0.44 * hills.g + 0.50 * trees.r + 0.28 * branches.b);
  vec3 spur = blue * (0.22 + 0.25 * groveLight) + sunCol.rgb * (0.020 + 0.066 * gullies);
  float veil = 0.39 + 0.22 * wisps.b + 0.14 * hills.r;
  c = mix(c, mix(spur, sky, veil), front);
  return mix(sky, c, clear);
}
#endif

void main() {
  vec3 d = normalize(vD);
  float night = sunDir.w, snow = zenith.w;
  vec3 c = airCol(d);
  float s = dot(d, sunDir.xyz);
  // The key changes direction when both lights are out.
  float sun = smoothstep(0.0, 0.24, max(sunCol.r, max(sunCol.g, sunCol.b)));
  if (d.y > 0.0) {
    if (night > 0.02) {
      vec2 g = vec2(atan(d.x, -d.z) * 70.0, d.y * 78.0);
      vec2 cell = floor(g);
      float r = hash(cell);
      vec2 at = vec2(hash(cell + 7.1), hash(cell + 3.7)) * 0.7 + 0.15;
      float tw = 0.7 + 0.3 * sin(eye.w * (1.0 + r * 3.0) + r * 60.0);
      c += vec3(0.8, 0.9, 1.0) * (1.0 - smoothstep(0.0, 0.10, length(fract(g) - at))) * step(0.80, r) * (r - 0.78) * 6.0 * tw * night * smoothstep(0.02, 0.25, d.y);
      float moon = smoothstep(0.99935, 0.99945, s);
      c = mix(c, vec3(1.25, 1.18, 1.0) * (0.8 + 0.35 * texture(uVapour, d.xy * 5.0).r), moon * night * sun);
    }
    // A camera never shows the disc of the sun. It burns out and bleeds into the sky around it.
    float off = max(1.0 - s, 0.0);
    c += sunCol.rgb * (7.0 * exp(-off * 7000.0) + 1.1 * exp(-off * 900.0) + 0.34 * exp(-off * 110.0) + 0.10 * exp(-off * 16.0)) * (1.0 - night) * (1.0 - snow * 0.85);
    // Long fibres high above the banks. Their wind follows a
    // different bearing and carries them across the sky more slowly.
    float amount = sunCol.w;
    float glare = 1.0 / (1.0 + 10.0 * off);
    vec2 plane = d.xz / (d.y + 0.185);
    vec2 shear = vec2(dot(plane, vec2(0.82, 0.57)), dot(plane, vec2(-0.57, 0.82)));
    vec2 cirrus = shear * vec2(0.096, 0.438) - vec2(0.00032, 0.00022) * eye.w;
    vec3 silk = texture(uVapour, cirrus).rgb;
    float strands = dot(silk, vec3(0.40, 0.42, 0.18));
    float wisps = smoothstep(0.0, 0.28, amount) * smoothstep(0.56 - 0.20 * amount, 0.85, strands);
    vec3 thread = mix(horizon.rgb, zenith.rgb, 0.26) + sunCol.rgb * ((0.26 + 0.22 * glare) * (1.0 - 0.69 * snow));
    c = mix(c, thread, wisps * smoothstep(0.02, 0.28, d.y) * 0.40);

    // A clear resort morning needs just the high cloud. On the run,
    // sample the same bank towards the sun to light its thin edges.
    if (amount > 0.12) {
      vec2 uv = plane * 0.266 + vec2(0.06, 0.172) - vec2(0.00225, 0.001) * eye.w;
      const vec3 billows = vec3(0.54, 0.30, 0.16);
      float mass = dot(texture(uVapour, uv).rgb, billows);
      float depth = smoothstep(0.12, 0.25, amount) * smoothstep(0.78 - amount * 0.65, 0.877 - amount * 0.115, mass);
      float cover = depth * (2.0 - depth) * smoothstep(0.01, 0.16, d.y);
      vec2 sunward = sunDir.xz * (0.012 + 0.019 * (1.0 - sunDir.y)) * sun;
      float shade = dot(texture(uVapour, uv + sunward).rgb, billows);
      float edge = clamp(0.62 + 3.1 * (mass - shade) - 0.80 * depth, 0.0, 1.0);
      float silver = (0.06 + 0.43 * edge + 0.23 * glare) * (1.0 - depth * 0.66);
      vec3 puff = mix(horizon.rgb * (0.97 - 0.43 * depth), zenith.rgb, 0.20 * depth);
      puff += sunCol.rgb * (silver * (1.0 - 0.44 * shade));
      c = mix(c, puff, cover);
    }
  }
  if (d.y < 0.0) {
    vec2 uv = d.xz / (0.03 - d.y) * 0.05;
    float n = texture(uVapour, uv + eye.w * 0.001).r;
    vec3 sea = horizon.rgb * (0.72 + 0.45 * n) + sunCol.rgb * 0.16 * n;
    c = mix(c, sea, (1.0 - smoothstep(-0.10, 0.0, d.y)) * 0.85);
  }
#ifndef RESORT
  c = highCountry(c, d, snow);
  c = sunShafts(c, d, 32.0, s);
#endif
  o = vec4(finish(c), 1.0);
}
