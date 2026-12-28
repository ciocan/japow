// The rider's shaders. The model holds only shapes: every seam, zip, strap and graphic is painted here from the
// place on the model that a pixel shows, so it stays sharp close up. Places are in metres, as in game/rider.blood.

import { BODY_SHADOW, HEAD, LIGHT } from './shaders'

/** `other` is somebody else on a resort. They have no shadow map of their own, and their own wind. */
export const riderVs = (depth: boolean, other = false) =>
  HEAD +
  `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aHow;    // piece, open sky, looseness, side or face
layout(location = 3) in vec3 aBone;
layout(location = 4) in vec2 aWeight;
uniform vec4 uBones[66];
uniform vec4 uSelf[3];
uniform float uWind;
out vec3 vP; out vec3 vN; out vec3 vQ; out vec3 vM; out vec4 vH; out float vBend;

vec3 carry(int b, vec4 p) { return vec3(dot(uBones[b], p), dot(uBones[b + 1], p), dot(uBones[b + 2], p)); }

void main() {
  ivec3 b = ivec3(aBone + 0.5) * 3;
  vec3 w = vec3(aWeight, 1.0 - aWeight.x - aWeight.y);
  vec4 p = vec4(aPos, 1.0), n = vec4(aNorm, 0.0);
  // Loose cloth ripples in the wind of riding, in waves that run back along it.
  float gust = aHow.z * smoothstep(3.0, 26.0, ${other ? 'uWind' : 'misc.y'});
  if (gust > 0.0) {
    float t = eye.w;
    float wave = sin(aPos.y * 34.0 + aPos.x * 21.0 + t * 31.0) * 0.6 + sin(aPos.y * 19.0 - aPos.z * 27.0 + t * 47.0 + 1.3) * 0.4;
    p.xyz += aNorm * gust * wave * 0.0075;
    n.xyz += vec3(cos(aPos.x * 21.0 + aPos.y * 34.0 + t * 31.0), cos(aPos.y * 34.0 + aPos.x * 21.0 + t * 31.0), 0.0) * gust * 0.14;
  }
  // The pants narrow where they go up under the jacket, so a raised thigh does not push through it.
  if (aHow.x > 0.5 && aHow.x < 1.5) p.xyz -= aNorm * 0.050 * smoothstep(0.64, 0.80, aPos.y);
  // And the skirt of the jacket stands off them.
  if (aHow.x < 0.5 && abs(aPos.x) < 0.24) p.xyz += aNorm * 0.012 * smoothstep(0.90, 0.76, aPos.y);
  vec3 n0 = carry(b.x, n), n1 = carry(b.y, n);
  vP = carry(b.x, p) * w.x + carry(b.y, p) * w.y + carry(b.z, p) * w.z;
  vN = n0 * w.x + n1 * w.y + carry(b.z, n) * w.z;
  // Where a joint is bent, the cloth between its two bones bunches up.
  vBend = min(4.0 * w.x * w.y, 1.0) * clamp(length(uBones[b.x].xyz - uBones[b.y].xyz) + length(uBones[b.x + 1].xyz - uBones[b.y + 1].xyz) - 0.3, 0.0, 1.6);
  vQ = aPos; vM = aNorm; vH = aHow;
  ${other ? `gl_Position = ${depth ? 'light' : 'view'} * vec4(vP, 1.0);` : depth ? 'vec4 q = vec4(vP, 1.0); gl_Position = vec4(vec3(dot(uSelf[0], q), dot(uSelf[1], q), dot(uSelf[2], q)) * 2.0 - 1.0, 1.0);' : 'gl_Position = view * vec4(vP, 1.0);'}
}`

export const riderFs = (depth: boolean, other = false) =>
  depth
    ? HEAD + `void main() {}`
    : HEAD +
      LIGHT +
      (other ? '' : BODY_SHADOW) +
      `
in vec3 vP; in vec3 vN; in vec3 vQ; in vec3 vM; in vec4 vH; in float vBend;
out vec4 o;
uniform vec4 uRider;
uniform float uGlow;
uniform sampler2D uMarks;   // lettering and badges, white on black
uniform vec3 uJacket[2];    // the body, and the shoulders and forearms

// ── Drawing on cloth ──

/** 1 on a line \`w\` metres to each side of where d is 0. */
float line(float d, float w) { float e = fwidth(d) + 1e-5; return 1.0 - smoothstep(w - e * 0.5, w + e, abs(d)); }
float past(float d) { float e = fwidth(d) + 1e-5; return smoothstep(-e, e, d); }
/** A row of stitches along \`u\`, beside a seam. */
float stitch(float d, float u) { return line(abs(d) - 0.0045, 0.0007) * step(0.35, fract(u * 260.0)); }
float mark(vec2 at, vec4 box) {
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return 0.0;
  return texture(uMarks, box.xy + vec2(at.x, 1.0 - at.y) * box.zw).r;
}
const vec4 WORD = vec4(0.0, 0.0, 0.5, 1.0), SNOW = vec4(0.5, 0.0, 0.25, 1.0), PEAK = vec4(0.75, 0.0, 0.25, 1.0);

/** Soft noise over the surface, whichever way it faces. */
vec4 cloud(vec3 p, vec3 n, float k) {
  vec3 w = abs(n); w = w * w; w /= w.x + w.y + w.z;
  return texture(uVapour, p.zy * k) * w.x + texture(uVapour, p.xz * k + 0.3) * w.y + texture(uVapour, p.xy * k + 0.6) * w.z;
}

/** Tip the normal as if the surface rose by \`h\` metres here. */
vec3 raise(vec3 n, float h) {
  vec3 a = dFdx(vP), b = dFdy(vP), r = cross(b, n), s = cross(n, a);
  float det = dot(a, r);
  vec3 g = sign(det) * (dFdx(h) * r + dFdy(h) * s);
  return normalize(abs(det) * n - g + 1e-9 * n);
}

/** What a mirror on the mountain sees: sky, a dark line of trees, then snow. */
vec3 around(vec3 d) {
  vec3 sky = airCol(vec3(d.x, max(d.y, 0.0), d.z));
  float s = max(dot(d, sunDir.xyz), 0.0);
  sky += sunCol.rgb * (pow(s, 220.0) * 5.0 + pow(s, 24.0) * 0.35);
  vec3 snow = (sunCol.rgb * max(sunDir.y, 0.0) + zenith.rgb * 0.35 + horizon.rgb * 0.45) * 0.80;
  float trees = 0.05 + 0.05 * texture(uVapour, vec2(atan(d.x, d.z) * 0.8, 0.3)).g;
  vec3 c = mix(snow, sky, smoothstep(-0.02, 0.01, d.y));
  return mix(c, horizon.rgb * 0.16 + zenith.rgb * 0.05, smoothstep(-0.03, 0.0, d.y) * smoothstep(trees + 0.02, trees, d.y) * 0.85);
}

struct Skin { vec3 col; float rough; float gloss; float fuzz; float height; float mirror; };

const vec3 NAVY = vec3(0.020, 0.032, 0.066), CREAM = vec3(0.70, 0.64, 0.52),
  COAL = vec3(0.026, 0.027, 0.032), RUST = vec3(0.50, 0.105, 0.022), TAN = vec3(0.46, 0.235, 0.075), STEEL = vec3(0.42, 0.44, 0.47);
const vec3 SHOULDER = vec3(0.185, 1.338, 0.0), ELBOW = vec3(0.401, 1.131, 0.015), WRIST = vec3(0.532, 0.974, 0.178),
  HIP = vec3(0.090, 0.843, 0.0), KNEE = vec3(0.2419, 0.4842, 0.1571), ANKLE = vec3(0.260, 0.133, -0.020);

Skin jacket(vec3 p, vec3 m) {
  vec3 q = vec3(abs(p.x), p.yz);
  float out1 = dot(q - SHOULDER, normalize(ELBOW - SHOULDER)), out2 = dot(q - ELBOW, normalize(WRIST - ELBOW));
  bool sleeve = q.x > 0.225 && p.y > 0.86;
  Skin s = Skin(uJacket[0], 0.66, 0.04, 0.40, 0.0, 0.0);
  bool front = p.z > 0.0;
  // Dark shoulders and hood, cut along a shallow V, and dark forearms.
  float yoke = p.y - (1.232 + 0.16 * q.x + (front ? 0.02 : 0.0));
  float dark = sleeve ? past(out2 - 0.045) : past(yoke);
  if (sleeve && out2 < 0.0) dark = 0.0;
  if (!sleeve && q.x > 0.185) dark = max(0.0, dark - past(out1 - 0.045));
  s.col = mix(s.col, uJacket[1], dark);
  // Seams: shoulder, sides, armhole, elbow, hem.
  float seam = 0.0, thread = 0.0;
  if (sleeve) {
    seam = max(line(out2 - 0.045, 0.0016), line(out2 - 0.205, 0.0016));
    thread = max(stitch(out2 - 0.045, atan(q.z, q.y) * 0.3), stitch(out2 - 0.205, atan(q.z, q.y) * 0.3));
    // The cuff and its tab.
    s.col = mix(s.col, COAL, past(out2 - 0.205) * 0.75);
  } else {
    seam = max(max(line(yoke, 0.0018), line(p.y - 0.768, 0.0016)), q.x > 0.12 ? line(p.z + 0.006, 0.0014) * step(p.y, 1.24) : 0.0);
    seam = max(seam, q.x > 0.14 ? line(out1 - 0.045, 0.0016) : 0.0);
    thread = max(stitch(yoke, p.x), stitch(p.y - 0.768, p.x));
    s.col = mix(s.col, CREAM, line(yoke - 0.006, 0.0022));
    if (front) {
      // A two-way zip under the edge of a flap, slanted hand pockets and a chest pocket.
      float zip = line(p.x - 0.004, 0.0042);
      s.col = mix(s.col, COAL * (0.7 + 0.9 * step(0.5, fract(p.y * 190.0))), zip * step(p.y, 1.47));
      s.height += 0.0035 * smoothstep(0.040, 0.034, p.x) * step(0.004, p.x);
      seam = max(seam, line(p.x - 0.038, 0.0009));
      vec2 h = vec2(q.x - 0.118, p.y - 0.880);
      float slant = h.x * 0.93 + h.y * 0.37, run = h.y * 0.93 - h.x * 0.37;
      float pocket = line(slant, 0.0030) * step(abs(run), 0.075);
      s.col = mix(s.col, COAL * 0.8, pocket);
      s.height -= 0.002 * line(slant, 0.007) * step(abs(run), 0.080);
      vec2 c = abs(vec2(p.x + 0.098, p.y - 1.140)) - vec2(0.040, 0.047);
      seam = max(seam, line(max(c.x, c.y), 0.0012));
      s.col = mix(s.col, CREAM, mark(vec2((p.x + 0.122) / 0.05, (p.y - 1.120) / 0.05), PEAK));
    } else {
      float word = mark(vec2((0.125 - p.x) / 0.25, (p.y - 1.085) / 0.125), WORD);
      s.col = mix(s.col, uJacket[1], word * 0.94);
      s.height += 0.0004 * word;
    }
    // The lining under the hem and inside the collar.
    float inside = max(step(m.y, -0.55) * step(p.y, 0.81), step(1.34, p.y) * step(q.x, 0.10) * step(dot(normalize(m.xz + 1e-4), normalize(p.xz + vec2(0.0, 0.004))), -0.2) * step(-0.09, p.z));
    s.col = mix(s.col, COAL * 0.6, inside);
  }
  s.col = mix(s.col, s.col * 0.55, seam);
  s.col = mix(s.col, s.col * 1.5 + 0.02, thread * 0.7);
  s.height -= seam * 0.0012;
  return s;
}

Skin pants(vec3 p, vec3 m) {
  vec3 q = vec3(abs(p.x), p.yz);
  vec3 up = normalize(KNEE - HIP), low = normalize(ANKLE - KNEE);
  float u = dot(q - HIP, up), v = dot(q - KNEE, low);
  Skin s = Skin(COAL, 0.72, 0.02, 0.55, 0.0, 0.0);
  float seam = 0.0;
  // Outer and inner seams, a knee panel, and the pocket with its flap.
  vec3 out3 = vec3(0.880, 0.385, 0.279), over = vec3(-0.300, 0.0, 0.954);
  vec3 c = q - (HIP + (KNEE - HIP) * 0.62 + vec3(0.074, 0.010, 0.006));
  float a = dot(c, up), b = dot(c, over), d = dot(c, out3);
  if (d > -0.025 && v < 0.02) {
    vec2 r = abs(vec2(a, b)) - vec2(0.074, 0.058);
    seam = max(seam, line(max(r.x, r.y), 0.0014) * step(max(r.x, r.y), 0.02));
    float flap = line(a + 0.038, 0.0022) * step(abs(b), 0.058);
    s.height += 0.0016 * step(abs(b), 0.058) * smoothstep(-0.034, -0.040, a) * step(-0.074, a);
    s.col = mix(s.col, s.col * 0.4, flap);
    if (p.x > 0.0) s.col = mix(s.col, CREAM * 0.9, mark(vec2((0.022 - b) / 0.044, (0.020 - a) / 0.044), SNOW) * step(-0.012, d));
  }
  seam = max(seam, line(q.z - 0.004 - 0.157 * clamp(u / 0.419, 0.0, 1.0) * step(v, 0.0) - 0.157 * (1.0 - clamp(v / 0.393, 0.0, 1.0)) * step(0.0, v), 0.0013) * step(0.2, abs(m.x)));
  seam = max(seam, max(line(u - 0.33, 0.0014) * step(v, 0.0), line(v - 0.12, 0.0014)) * step(0.1, m.z));
  // Scuffed hems.
  s.col = mix(s.col, vec3(0.055), past(v - 0.330) * 0.7);
  seam = max(seam, line(v - 0.330, 0.0014));
  s.col = mix(s.col, s.col * 0.45, seam);
  s.height -= seam * 0.0012;
  return s;
}

Skin head(vec3 p, vec3 m) {
  vec3 q = vec3(abs(p.x), p.yz);
  Skin s = Skin(vec3(0.022, 0.024, 0.030), 0.34, 0.45, 0.0, 0.0, 0.0);   // a satin helmet
  float rim = mix(1.516, 1.622, smoothstep(0.012, 0.072, p.z)) + 0.010 * smoothstep(-0.05, -0.12, p.z);
  vec3 e = (p - vec3(0.0, 1.598, -0.012)) / vec3(0.109, 0.118, 0.136);
  bool shell = length(e) > 0.93 && p.y > rim - 0.006;
  float strap = abs(p.y - 1.580 + 0.10 * p.z) - 0.020;
  float lens = length(vec2(p.x / 0.0915, (p.y - 1.575) / 0.0445));
  float frame = length(vec2(p.x / 0.103, (p.y - 1.573) / 0.054));
  bool facing = p.z > 0.050;
  if (facing && frame < 1.02 && p.y < 1.634 && !(p.y < 1.545 && q.x < 0.024)) {
    s = Skin(vec3(0.016), 0.5, 0.25, 0.0, 0.0, 0.0);
    float glass = 1.0 - smoothstep(0.955, 0.955 + fwidth(lens) * 1.5, lens);
    if (glass > 0.0) { s.mirror = glass; s.rough = 0.08; }
  } else if (strap < 0.0005 && length(e) > 0.98) {
    s = Skin(RUST, 0.8, 0.02, 0.5, 0.0, 0.0);
    float along = atan(p.x, -p.z);
    s.col = mix(s.col, CREAM, mark(vec2((abs(along) - 0.35) / 0.62, (p.y - 1.566 + 0.10 * p.z) / 0.030), WORD) * step(0.0, 1.0));
    s.col = mix(s.col, CREAM * 0.8, line(abs(strap + 0.0025), 0.0012));
    s.height += 0.0006 * sin(p.y * 2600.0);
  } else if (shell) {
    // Moulded lines run back from the brow, and the vents are dark.
    s.col = mix(s.col, vec3(0.004), smoothstep(-0.003, 0.004, 0.955 - length(e)));
    s.col = mix(s.col, CREAM, mark(vec2((p.x + 0.024) / 0.048, (p.y - 1.640) / 0.040), PEAK) * step(p.z, -0.05));
    s.height -= 0.0012 * line(q.x - 0.078 + 0.12 * (p.y - 1.62), 0.0016);
  } else if (p.y > 1.475 && q.x > 0.066 && p.z < 0.05) {
    s = Skin(vec3(0.020), 0.9, 0.0, 0.6, 0.0, 0.0);   // ear pads
  } else {
    s = Skin(NAVY * 1.25, 0.9, 0.0, 0.8, 0.0, 0.0);   // the neck tube, with a printed band
    float wave = sin(length(vec2(fract(p.x * 26.0 + 0.5 * mod(floor(p.y * 44.0), 2.0)) - 0.5, fract(p.y * 44.0) * 0.55)) * 22.0);
    s.col = mix(s.col, CREAM * 0.55, smoothstep(0.55, 0.95, wave) * smoothstep(1.500, 1.490, p.y) * 0.55);
    s.height += 0.0004 * sin(p.y * 1900.0 + p.x * 300.0);
  }
  return s;
}

Skin glove(vec3 p, vec3 m) {
  float back = p.x < 0.0 ? 1.0 : -1.0;
  vec3 dir = normalize(vec3((WRIST.x - ELBOW.x) * -back, WRIST.y - ELBOW.y, WRIST.z - ELBOW.z));
  float along = dot(p - vec3(-back * WRIST.x, WRIST.yz), dir);
  Skin s = Skin(vec3(0.034, 0.033, 0.036), 0.58, 0.10, 0.15, 0.0, 0.0);
  // A knitted cuff, a strap over the wrist, and seams along the fingers.
  float cuff = past(-0.004 - along);
  s.col = mix(s.col, COAL * 1.6, cuff);
  s.height += cuff * 0.0010 * sin(along * 1500.0);
  s.col = mix(s.col, RUST, line(along - 0.014, 0.0085));
  s.height += 0.0012 * line(along - 0.014, 0.0085);
  float grain = cloud(p, m, 9.0).g;
  s.col *= 0.78 + 0.45 * grain;
  s.height += 0.0010 * grain;
  s.col = mix(s.col, TAN * 0.32, smoothstep(0.35, 0.6, dot(m, normalize(vec3(0.8 * back, -0.5, 0.1)))) * past(along - 0.024));   // leather palms
  s.col *= 1.0 - 0.45 * line(along - 0.080, 0.0010);
  return s;
}

Skin boot(vec3 p, vec3 m) {
  float side = p.x < 0.0 ? -1.0 : 1.0, a = 0.26 * side;
  vec3 c = p - vec3(0.26 * side, 0.0, 0.0);
  vec3 q = vec3(c.x * cos(a) - c.z * sin(a), c.y, c.z * cos(a) + c.x * sin(a));
  Skin s = Skin(vec3(0.030, 0.030, 0.034), 0.60, 0.12, 0.0, 0.0, 0.0);
  float ankle = dot(q - vec3(0.0, 0.110, 0.004), vec3(0.0, -0.526, 0.850)), toe = dot(q - vec3(0.0, 0.060, 0.098), vec3(0.0, -0.25, 0.968));
  // Sole, tread, panels.
  s.col = mix(s.col, vec3(0.33, 0.31, 0.27), step(q.y, 0.046) * step(0.018, q.y));
  s.height += 0.0010 * step(q.y, 0.045) * sin(q.z * 420.0);
  s.height -= 0.0014 * max(line(q.z - 0.030, 0.0015) * step(0.05, q.y), line(q.y - 0.165, 0.0014));
  s.col = mix(s.col, RUST * 0.8, line(q.y - 0.205, 0.006) * step(q.z, 0.0));
  bool strap = (abs(ankle) < 0.022 && q.y > 0.030 && q.z < 0.10) || (abs(toe) < 0.014 && q.y > 0.030);
  if (strap && q.y > 0.034) {
    float e = abs(ankle) < 0.022 ? ankle / 0.022 : toe / 0.014;
    s = Skin(vec3(0.050, 0.052, 0.058), 0.42, 0.28, 0.0, 0.0, 0.0);
    s.height += 0.0012 * (1.0 - e * e);
    // Ratchet and ladder on the outside.
    if (q.x * side > 0.026) { s.col = mix(STEEL * 0.55, vec3(0.03), step(0.5, fract(q.y * 210.0))); s.gloss = 0.7; s.rough = 0.25; }
  }
  if (q.y < 0.020) s = Skin(vec3(0.045, 0.047, 0.052), 0.38, 0.35, 0.0, 0.0, 0.0);
  float ax = q.z + 0.046 - 0.10 * q.y;
  if (length(vec2(q.x, ax)) > 0.0695 && ax < -0.012 && q.y > 0.018) {
    s = Skin(vec3(0.038, 0.040, 0.046), 0.35, 0.40, 0.0, 0.0, 0.0);
    s.col = mix(s.col, RUST, mark(vec2((q.x * -1.0 + 0.030) / 0.06, (q.y - 0.150) / 0.07), PEAK) * step(q.z, -0.05));
    s.height -= 0.0015 * line(abs(q.x) - 0.040, 0.003) * step(0.06, q.y);
  }
  return s;
}

/** The top sheet, the base, and the sidewalls with their steel edge. \`face\` is 1, 0 and 2 to 3. */
Skin board(vec3 p, float face) {
  Skin s = Skin(vec3(0.0), 0.22, 0.55, 0.0, 0.0, 0.0);
  float edge = abs(p.z);
  if (face > 1.5) {
    float steel = smoothstep(2.70, 2.76, face);
    s.col = mix(vec3(0.016, 0.018, 0.024), STEEL, steel);
    s.gloss = mix(0.3, 0.9, steel);
    s.rough = 0.3;
  } else if (face > 0.5) {
    // Waves that fade into deep blue, a red sun under the front foot, and the name by the tail.
    vec2 g = vec2(p.x * 17.0, p.z * 28.0);
    g.x += mod(floor(g.y), 2.0) * 0.5;
    float ring = sin(length(vec2(fract(g.x) - 0.5, fract(g.y))) * 25.0);
    vec3 deep = mix(vec3(0.010, 0.026, 0.082), vec3(0.016, 0.060, 0.150), smoothstep(-0.8, 0.8, p.x));
    s.col = mix(deep, vec3(0.44, 0.55, 0.66), smoothstep(0.35, 0.65, ring) * smoothstep(0.30, -0.05, p.x) * smoothstep(-0.75, -0.30, p.x));
    s.col = mix(s.col, vec3(0.66, 0.045, 0.018), 1.0 - past(length(p.xz - vec2(0.56, 0.0)) - 0.088));
    s.col = mix(s.col, CREAM, mark(vec2((p.x + 0.72) / 0.24, (0.056 - p.z) / 0.112), WORD) * 0.95);
    s.col = mix(s.col, CREAM * 0.8, line(p.x, 0.0010) * step(edge, 0.09));
  } else {
    s.col = vec3(0.60, 0.050, 0.020);
    s.col = mix(s.col, CREAM, mark(vec2((0.60 - p.x) / 1.20, (0.115 - p.z) / 0.23), WORD));
    s.rough = 0.30; s.gloss = 0.40;
    // Hairline scratches from the length of the board.
    float scratch = texture(uVapour, vec2(p.z * 5.0, p.x * 0.05)).a;
    s.col *= 0.92 + 0.10 * scratch;
  }
  return s;
}

void main() {
  int piece = int(vH.x + 0.5);
  vec3 n = normalize(vN), m = normalize(vM);
  vec3 toEye = eye.xyz - vP;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  // The jacket hides the top of the pants, whatever the hips do.
  if (piece == 1 && vQ.y > 0.806 + 0.055 * smoothstep(0.09, 0.15, abs(vQ.x))) discard;
  Skin s;
  if (piece == 0) s = jacket(vQ, m);
  else if (piece == 1) s = pants(vQ, m);
  else if (piece == 2) s = head(vQ, m);
  else if (piece == 3) s = glove(vQ, m);
  else if (piece == 4) s = boot(vQ, m);
  else s = board(vQ, vH.w);

  // Cloth is never flat: creases everywhere, deeper where it is loose, and bunched at a bent joint.
  float close = 1.0 - smoothstep(5.0, 11.0, dist);
  if (piece <= 1 && close > 0.0) {
    vec4 c = cloud(vQ * vec3(1.0, 1.6, 1.0), m, 0.95), f = cloud(vQ * vec3(1.0, 1.9, 1.0), m, 2.3);
    float crease = (c.b - 0.5) * (0.006 + 0.011 * vH.z) + (f.b - 0.5) * 0.0022;
    float bunch = sin((vQ.y * 1.3 + vQ.z * 0.6 + vQ.x * 0.5) * 120.0 + c.r * 14.0) * 0.0024 * vBend;
    n = raise(n, (crease + bunch) * close + s.height);
    s.col *= 0.95 + 0.10 * f.r;
  } else if (close > 0.0) n = raise(n, s.height * close);
  if (dot(n, v) < 0.0) n = normalize(n - 1.02 * dot(n, v) * v);

  // Snow sticks to whatever has been near it: boots, bindings, the board, shins, and the backs of the gloves.
  float cling = piece == 5 ? (vH.w > 0.5 && vH.w < 1.5 ? 0.30 : 0.0) : piece == 4 ? 0.36 : piece == 3 ? 0.26 : piece == 1 ? 0.40 * smoothstep(0.50, 0.12, vQ.y) + 0.10 : piece == 0 ? 0.08 : 0.05;
  if (s.mirror > 0.0) cling = 0.0;
  vec4 flake = cloud(vQ, m, 7.3), fine = cloud(vQ, m, 23.0);
  float frost = smoothstep(1.00 - cling, 1.22 - cling, flake.r * 0.44 + fine.r * 0.30 + fine.a * 0.10 + 0.20 * m.y + 0.10);
  s.col = mix(s.col, vec3(0.80, 0.84, 0.90), frost * 0.92);
  s.gloss *= 1.0 - frost; s.fuzz = mix(s.fuzz, 0.2, frost); s.mirror *= 1.0 - frost;

  // Light: sun, sky, and a great deal thrown back up by the snow.
  float open = vH.y;
  vec3 sun = sunCol.rgb;
  float nl = dot(n, sunDir.xyz);
  float shade = ${other ? '' : 'min(pastBody(vP + normalize(vN) * 0.012, 0.006), '}shadow1(toShadow(vP + n * 0.05))${other ? '' : ')'};
  float wrap = piece <= 1 ? 0.10 : 0.04;
  float lit = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0) * shade;
  vec3 floorLight = (sun * max(sunDir.y, 0.05) * 0.80 + skyLight(vec3(0.0, 1.0, 0.0)) * 0.75) * 0.80;
  float down = clamp(0.5 - 0.5 * n.y, 0.0, 1.0);
  vec3 fill = skyLight(n) * (1.0 - down * 0.65) + floorLight * down * 0.62;
  vec3 c = s.col * (sun * lit + fill * open);

  // Cloth glows at its edges against the light, and shells have a broad sheen.
  float nv = clamp(dot(n, v), 0.0, 1.0), rim = 1.0 - nv, rim3 = rim * rim * rim;
  float into = max(dot(-v, sunDir.xyz), 0.0);
  c += (sun * shade * (0.10 + 0.55 * into) + horizon.rgb * 0.14) * rim3 * s.fuzz * (s.col * 0.8 + 0.035) * open;
  vec3 h = normalize(v + sunDir.xyz);
  float nh = max(dot(n, h), 0.0), a2 = s.rough * s.rough * s.rough * s.rough;
  float lobe = nh * nh * (a2 - 1.0) + 1.0;
  float fres = 0.04 + 0.96 * rim3 * rim * rim;
  c += sun * shade * max(nl, 0.0) * min(a2 / (lobe * lobe) * 0.08, 6.0) * (0.10 + s.gloss * 1.2) * mix(vec3(1.0), s.col * 2.0 + 0.25, s.fuzz);
  if (s.gloss > 0.0) c += around(reflect(-v, n)) * open * s.gloss * (fres * (1.0 - s.rough) + 0.03);
  if (s.mirror > 0.0) {
    // A coated lens: blue straight on, through violet to orange at the edges.
    vec3 r = reflect(-v, normalize(vN));
    vec3 tint = mix(mix(vec3(0.10, 0.34, 0.95), vec3(0.50, 0.20, 0.80), smoothstep(0.10, 0.55, rim)), vec3(1.0, 0.48, 0.18), smoothstep(0.50, 0.95, rim));
    c = mix(c, around(r) * tint * 1.05 + vec3(0.004, 0.006, 0.014), s.mirror);
  }
  float night = sunDir.w;
  c += s.col * (uGlow > 0.0 ? vec3(1.0, 0.50, 0.18) * uGlow * (0.08 + 0.75 * night) : vec3(1.0, 0.93, 0.82) * -1.6 * uGlow * night);
  o = vec4(finish(withFog(c, vP)), 1.0);
}`

/** Draw the lettering that the rider's gear wears, white on black. */
export function drawMarks() {
  const c = document.createElement('canvas'),
    ink = c.getContext('2d')
  c.width = 1024
  c.height = 128
  if (!ink) return c
  ink.fillStyle = '#000'
  ink.fillRect(0, 0, 1024, 128)
  ink.fillStyle = ink.strokeStyle = '#fff'
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.save()
  ink.translate(256, 66)
  ink.transform(1, 0, -0.16, 1, 0, 0)
  ink.font = '900 132px "Arial Black", "Helvetica Neue", Arial, sans-serif'
  const wide = ink.measureText('JAPOW').width
  ink.scale(470 / wide, 0.92)
  ink.fillText('JAPOW', 0, 0)
  ink.restore()
  ink.font = '700 112px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif'
  ink.fillText('\u96ea', 640, 68)
  // Mt. Yotei with the sun behind its shoulder.
  ink.beginPath()
  ink.arc(934, 46, 24, 0, Math.PI * 2)
  ink.fill()
  ink.globalCompositeOperation = 'destination-out'
  ink.beginPath()
  ink.moveTo(780, 118)
  ink.quadraticCurveTo(860, 90, 884, 26)
  ink.lineTo(904, 26)
  ink.quadraticCurveTo(928, 90, 1008, 118)
  ink.fill()
  ink.globalCompositeOperation = 'source-over'
  ink.beginPath()
  ink.moveTo(790, 118)
  ink.quadraticCurveTo(866, 92, 888, 34)
  ink.lineTo(900, 34)
  ink.quadraticCurveTo(922, 92, 998, 118)
  ink.fill()
  return c
}
