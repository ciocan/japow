in vec3 vP; in vec3 vN; in vec3 vQ; in vec3 vM; in vec4 vH; in float vBend;
out vec4 o;
uniform vec4 uRider;
uniform vec4 uPlates[2];
uniform sampler2D uMarks;   // lettering and badges, white on black
#ifdef OTHER
in vec3 vJacket[2];
flat in float vOpacity;
#define uJacket vJacket
#else
uniform vec3 uJacket[2];    // the body, and the shoulders and forearms
#endif

// ── Drawing on cloth ──

/** 1 on a line `w` metres to each side of where d is 0. */
float line(float d, float w) { float e = fwidth(d) + 1e-5; return 1.0 - smoothstep(w - e * 0.5, w + e, abs(d)); }
float past(float d) { float e = fwidth(d) + 1e-5; return smoothstep(-e, e, d); }
/** A row of stitches along `u`, beside a seam. */
float stitch(float d, float u) {
  float t = u * 260.0;
  float thread = mix(step(0.35, fract(t)), 0.65, smoothstep(0.18, 0.55, fwidth(t)));
  return line(abs(d) - 0.0045, 0.0007) * thread;
}
float mark(vec2 at, vec4 box) {
  if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return 0.0;
  vec2 uv = vec2(at.x, 1.0 - at.y);
  vec2 edge = min(uv, 1.0 - uv);
  return texture(uMarks, box.xy + uv * box.zw).r * smoothstep(0.0, 0.035, min(edge.x, edge.y));
}
const vec4 WORD = vec4(0.0, 0.0, 0.5, 1.0), SNOW = vec4(0.5, 0.0, 0.25, 1.0), PEAK = vec4(0.75, 0.0, 0.25, 1.0);

/** Soft noise over the surface, whichever way it faces. */
vec4 cloud(vec3 p, vec3 n, float k) {
  vec3 w = abs(n); w = w * w; w /= w.x + w.y + w.z;
  return texture(uVapour, p.zy * k) * w.x + texture(uVapour, p.xz * k + 0.3) * w.y + texture(uVapour, p.xy * k + 0.6) * w.z;
}

/** Tip the normal as if the surface rose by `h` metres here. */
vec3 raise(vec3 n, float h) {
  vec3 a = dFdx(vP), b = dFdy(vP), r = cross(b, n), s = cross(n, a);
  float det = dot(a, r);
  vec3 g = sign(det) * (dFdx(h) * r + dFdy(h) * s);
  return normalize(abs(det) * n - g + 1e-9 * n);
}

/** What a mirror on the mountain sees: sky, a dark line of trees, then snow. */
vec3 around(vec3 d, float spread) {
  vec3 sky = airCol(d);
  float h = dot(d, groundPlane.xyz);
  return mix(groundLight.rgb, sky, smoothstep(-spread, spread, h));
}

struct Skin { vec3 col; float rough; float gloss; float fuzz; float height; float mirror; };

const vec3 NAVY = vec3(0.020, 0.032, 0.066), CREAM = vec3(0.70, 0.64, 0.52),
  COAL = vec3(0.026, 0.027, 0.032), RUST = vec3(0.50, 0.105, 0.022), TAN = vec3(0.46, 0.235, 0.075), STEEL = vec3(0.42, 0.44, 0.47);
const vec3 SHOULDER = vec3(0.185, 1.338, 0.0), ELBOW = vec3(0.401, 1.131, 0.015), WRIST = vec3(0.532, 0.974, 0.178),
  HIP = vec3(0.090, 0.843, 0.0), KNEE = vec3(0.2419, 0.4842, 0.1571), ANKLE = vec3(0.260, 0.133, -0.020);

Skin jacket(vec3 p, vec3 m) {
  vec3 q = vec3(abs(p.x), p.yz);
  float out1 = dot(q - SHOULDER, normalize(ELBOW - SHOULDER)), out2 = dot(q - ELBOW, normalize(WRIST - ELBOW));
  bool sleeve = q.x > 0.258 && p.y > 0.865;
  Skin s = Skin(uJacket[0], 0.66, 0.04, 0.40, 0.0, 0.0);
  bool front = p.z > 0.0;
  // Dark shoulders and hood, cut along a shallow V, and dark forearms.
  float yoke = p.y - (1.232 + 0.16 * q.x + (front ? 0.02 : 0.0));
  float armhole = min(0.255 - q.x, max(0.094 - out1, 0.186 - q.x));
  float hem = p.y - 0.755 - 0.140 * p.z - 0.083 * q.x;
  float dark = sleeve ? past(out2 - 0.045) : past(min(armhole, yoke));
  s.col = mix(s.col, uJacket[1], dark);
  // Seams: shoulder, sides, armhole, elbow, hem.
  float seam = 0.0, thread = 0.0;
  if (sleeve) {
    seam = max(line(out2 - 0.045, 0.0016), line(out2 - 0.205, 0.0016));
    thread = max(stitch(out2 - 0.045, atan(q.z, q.y) * 0.3), stitch(out2 - 0.205, atan(q.z, q.y) * 0.3));
    // A reinforced elbow, then a wrap tab on the outside of the cuff.
    float pad = past(0.112 - abs(out2 + 0.009)) * past(-m.z - 0.12);
    s.col *= 1.0 - 0.12 * pad;
    float tab = past(out2 - 0.194) * past(0.226 - out2) * past(abs(m.x) - 0.33);
    s.col = mix(s.col, COAL, max(past(out2 - 0.205) * 0.85, tab));
    s.col += vec3(0.075) * line(out2 - 0.209, 0.002) * tab;
    s.height += 0.0016 * tab;
    // A vertical lift pass pocket on the upper arm.
    if (p.x > 0.0 && out1 < 0.26) {
      float run = out1 - 0.155;
      float pocket = line(q.z - 0.044, 0.003) * past(0.056 - abs(run));
      s.col = mix(s.col, COAL, pocket * 0.78);
      s.col = mix(s.col, RUST, line(q.z - 0.044, 0.0048) * line(run + 0.048, 0.011));
      s.height -= 0.0014 * pocket;
    }
  } else {
    seam = max(max(line(min(yoke, armhole), 0.0018), line(hem, 0.0016)), q.x > 0.12 ? line(p.z + 0.006, 0.0014) * step(p.y, 1.24) : 0.0);
    seam = max(seam, line(armhole, 0.0016) * past(p.y - 1.185));
    thread = max(stitch(min(yoke, armhole), p.x), stitch(hem, p.x));
    s.col = mix(s.col, CREAM, line(yoke - 0.006, 0.0022) * past(armhole - 0.004));
    s.col *= 1.0 - 0.12 * past(-hem);
    if (front) {
      // A two-way zip under the edge of a flap, slanted hand pockets and a chest pocket.
      float zip = line(p.x - 0.004, 0.0042);
      s.col = mix(s.col, COAL * (0.7 + 0.9 * step(0.5, fract(p.y * 190.0))), zip * step(p.y, 1.47));
      s.height += 0.0035 * (1.0 - smoothstep(0.034, 0.040, p.x)) * step(0.004, p.x);
      seam = max(seam, line(p.x - 0.038, 0.0009));
      vec2 h = vec2(q.x - 0.118, p.y - 0.880);
      float slant = h.x * 0.93 + h.y * 0.37, run = h.y * 0.93 - h.x * 0.37;
      float pocket = line(slant, 0.0030) * step(abs(run), 0.075);
      s.col = mix(s.col, COAL * 0.8, pocket);
      s.height -= 0.002 * line(slant, 0.007) * step(abs(run), 0.080);
      float pull = line(slant, 0.004) * line(run - 0.049, 0.012);
      s.col = mix(s.col, RUST, pull);
      s.height += 0.002 * pull;
      vec2 c = abs(vec2(p.x + 0.098, p.y - 1.140)) - vec2(0.040, 0.047);
      seam = max(seam, line(max(c.x, c.y), 0.0012));
      float flap = line(c.x + 0.040, 0.041) * line(p.y - 1.183, 0.008);
      s.height += 0.002 * flap;
      s.col *= 1.0 - 0.09 * flap;
      s.col = mix(s.col, CREAM, mark(vec2((p.x + 0.122) / 0.05, (p.y - 1.120) / 0.05), PEAK));
    } else {
      float word = mark(vec2((0.125 - p.x) / 0.25, (p.y - 1.085) / 0.125), WORD);
      s.col = mix(s.col, uJacket[1], word * 0.94);
      s.height += 0.0004 * word;
    }
    // The lining under the hem and inside the collar.
    float inside = max(past(-hem - 0.012), step(1.34, p.y) * step(q.x, 0.10) * step(dot(normalize(m.xz + 1e-4), normalize(p.xz + vec2(0.0, 0.004))), -0.2) * step(-0.09, p.z));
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
  vec3 canvas = vec3(0.054, 0.061, 0.073);
  Skin s = Skin(canvas, 0.78, 0.026, 0.40, 0.0, 0.0);

  // The cut lines follow the same grain as the pocket in pants_field.
  vec3 across = vec3(0.904, 0.417, 0.080);
  float a = u - 0.29, b = dot(q - HIP, cross(up, across)), d = dot(q - HIP, across);
  float seam = 0.0, thread = 0.0;
  if (d > 0.089 && abs(a) < 0.118 && abs(b) < 0.11) {
    float edge = max(abs(a) - 0.090, abs(b) - 0.077);
    float face = past(-edge);
    float flap = face * past(-0.038 - a - 0.15 * abs(b));
    float fold = face * (1.0 - flap) * line(b, 0.009);
    float lip = line(a + 0.038 + 0.15 * abs(b), 0.0038) * face;
    seam = max(line(edge, 0.0021), lip);
    thread = max(stitch(edge, a + b), stitch(a + 0.043 + 0.15 * abs(b), b) * face);
    s.col *= 1.0 + 0.18 * face - 0.27 * fold + 0.16 * flap - 0.32 * lip;
    s.height += 0.003 * flap - 0.002 * fold;
    // A woven badge on one flap and a red bartack at the opening.
    if (p.x > 0.0) {
      float badge = past(min(0.028 - abs(b + 0.032), 0.015 - abs(a + 0.066))) * face;
      s.col = mix(s.col, COAL * 0.28, badge);
      s.col = mix(s.col, CREAM, mark(vec2((-b - 0.020) / 0.024, (-a - 0.054) / 0.024), SNOW) * badge);
    }
    s.col = mix(s.col, RUST, line(a + 0.032, 0.0023) * line(b - 0.065, 0.010));
  }

  float outside = q.z - mix(0.004 + 0.153 * clamp(u / 0.419, 0.0, 1.0), 0.157 - 0.177 * clamp(v / 0.393, 0.0, 1.0), step(0.0, v));
  float side = line(outside, 0.0016) * step(0.2, abs(m.x)) * past(abs(a) - 0.105);
  // Scuff panels across the knees and inside the cuffs.
  float knee = max(0.36 - u, v - 0.135) + 0.20 * abs(q.x - 0.242);
  float guard = p.y - 0.197 - 0.33 * (q.x - 0.238) + 0.11 * q.z;
  float hem = p.y - 0.102 - 0.062 * p.z;
  s.col *= 1.0 - 0.14 * past(-knee) * past(m.z) - 0.30 * past(-guard);
  s.col = mix(s.col, COAL * 0.68, past(-hem));
  seam = max(seam, max(side, line(knee, 0.0017) * past(m.z)));
  seam = max(seam, max(line(guard, 0.0015), line(hem, 0.0018)));
  s.col *= 1.0 - 0.60 * seam + 0.56 * thread;
  s.height -= seam * 0.0012;
  return s;
}

Skin head(vec3 p, vec3 m) {
  vec3 q = vec3(abs(p.x), p.yz);
  Skin s = Skin(vec3(0.022, 0.024, 0.030), 0.40, 0.31, 0.0, 0.0, 0.0);   // a satin helmet
  float rim = mix(1.516, 1.622, smoothstep(0.012, 0.072, p.z)) + 0.010 * (1.0 - smoothstep(-0.12, -0.05, p.z));
  vec3 e = (p - vec3(0.0, 1.598, -0.012)) / vec3(0.109, 0.118, 0.136);
  bool shell = length(e) > 0.93 && p.y > rim - 0.006;
  float strap = abs(p.y - 1.580 + 0.10 * p.z) - 0.020;
  // Match the outline and nose clearance in head_field.
  float x2 = p.x * p.x, y = p.y - 1.573 + 0.94 * x2;
  vec2 section = vec2(p.x / 0.102, y / 0.049);
  float border = (sqrt(length(section * section)) - 1.0) * 0.055;
  float bridge = 1.523 + 0.025 * (1.0 - smoothstep(0.0, 0.034, q.x));
  float outline = max(border, bridge - p.y);
  if (p.z > 0.047 && outline < 0.0015) {
    s = Skin(vec3(0.016, 0.018, 0.024), 0.52, 0.19, 0.0, 0.0, 0.0);
    float face = p.z - 0.136 + x2 * (5.45 + 145.0 * x2) + 6.0 * y * y;
    s.mirror = past(-outline - 0.006) * smoothstep(-0.011, -0.005, face);
    s.rough = mix(s.rough, 0.10, s.mirror);
    s.col += vec3(0.048, 0.059, 0.074) * line(outline + 0.0045, 0.0007);
  } else if (p.z < -0.10 && q.x < 0.0125 && abs(p.y - 1.605) < 0.032) {
    s = Skin(COAL * 0.55, 0.45, 0.12, 0.0, 0.0, 0.0);
    s.col += 0.006 * cos(p.y * 1500.0);
    s.height += 0.0007 * line(q.x - 0.009, 0.001);
  } else if (strap < 0.0005 && length(e) > 0.98) {
    s = Skin(RUST, 0.8, 0.02, 0.5, 0.0, 0.0);
    float along = atan(p.x, -p.z);
    float u = (abs(along) - 0.35) / 0.62;
    s.col = mix(s.col, CREAM, mark(vec2(along > 0.0 ? 1.0 - u : u, (p.y - 1.566 + 0.10 * p.z) / 0.030), WORD));
    s.col = mix(s.col, CREAM * 0.8, line(abs(strap + 0.0025), 0.0012));
    float thread = (p.y + 0.10 * p.z) * 2600.0;
    s.height += 0.00010 * sin(thread) * (1.0 - smoothstep(1.0, 3.0, fwidth(thread)));
  } else if (shell) {
    // Moulded lines run back from the brow, and the vents are dark.
    if (p.y > 1.648) {
      float lane = clamp(round((q.x - 0.022) / 0.030), 0.0, 2.0);
      float z = clamp(p.z, -0.075 + 0.012 * lane, 0.040 - 0.018 * lane);
      float slot = length(vec2(q.x - (0.022 + 0.030 * lane) * (1.016 - 0.44 * z), z - p.z));
      float open = past(0.006 - slot) * smoothstep(1.648, 1.662, p.y);
      s.col = mix(s.col, vec3(0.003), open);
      s.gloss *= 1.0 - open;
      s.rough += 0.46 * open;
      s.height -= 0.001 * open;
    }
    s.col = mix(s.col, CREAM, mark(vec2((0.024 - p.x) / 0.048, (p.y - 1.640) / 0.040), PEAK) * step(p.z, -0.05));
    s.height -= 0.00055 * line(q.x - 0.078 + 0.12 * (p.y - 1.62), 0.0016);
  } else if (p.y > 1.475 && q.x > 0.066 && p.z < 0.05) {
    s = Skin(vec3(0.020), 0.9, 0.0, 0.6, 0.0, 0.0);   // ear pads
  } else {
    s = Skin(NAVY * 1.25, 0.9, 0.0, 0.8, 0.0, 0.0);   // the neck tube, with a printed band
    float wave = sin(length(vec2(fract(p.x * 26.0 + 0.5 * mod(floor(p.y * 44.0), 2.0)) - 0.5, fract(p.y * 44.0) * 0.55)) * 22.0);
    s.col = mix(s.col, CREAM * 0.55, smoothstep(0.55, 0.95, wave) * (1.0 - smoothstep(1.490, 1.500, p.y)) * 0.55);
    s.height += 0.00008 * sin(p.y * 1900.0 + p.x * 300.0);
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
  s.height += cuff * 0.00021 * sin(along * 1500.0);
  s.col = mix(s.col, RUST, line(along - 0.014, 0.0085));
  s.height += 0.0012 * line(along - 0.014, 0.0085);
  float grain = cloud(p, m, 9.0).g;
  s.col *= 0.78 + 0.45 * grain;
  s.height += 0.0010 * grain;
  s.col = mix(s.col, TAN * 0.32, smoothstep(0.35, 0.6, dot(m, normalize(vec3(0.8 * back, -0.5, 0.1)))) * past(along - 0.024));   // leather palms
  s.col *= 1.0 - 0.45 * line(along - 0.080, 0.0010);
  return s;
}

Skin boot(vec3 p, vec3 m, bool free) {
  float side = p.x < 0.0 ? -1.0 : 1.0, a = 0.26 * side + vH.z;
  vec3 c = p - vec3(0.26 * side, 0.0, 0.0);
  vec3 q = vec3(c.x * cos(a) - c.z * sin(a), c.y, c.z * cos(a) + c.x * sin(a));
  // Leather, a stitched rubber toe and a dark outsole below a strip of foam.
  Skin s = Skin(vec3(0.034, 0.032, 0.031), 0.68, 0.11, 0.0, 0.0, 0.0);
  float kick = smoothstep(0.107, 0.148, q.z);
  float sole = q.y - 0.016 * kick;
  float bumper = q.y - 0.048 - 0.11 * smoothstep(0.105, 0.20, q.z);
  s.col = mix(s.col, COAL * 0.54, 1.0 - past(bumper));
  s.col *= 1.0 + 1.7 * stitch(bumper, q.x + q.z);
  s.height -= 0.0010 * line(bumper, 0.0013);
  if (sole < 0.044) {
    float tread = q.z * 68.0 + abs(q.x) * 32.0;
    float lug = (0.5 + 0.5 * cos(6.283 * tread)) * (1.0 - smoothstep(0.14, 0.46, fwidth(tread)));
    s.col = mix(COAL * (0.6 + 0.8 * lug), vec3(0.19, 0.16, 0.13), line(sole - 0.037, 0.0032));
    s.height += 0.0011 * lug;
  }
  float seam = q.z + 0.11 * q.y - 0.05;
  s.height -= 0.0007 * line(seam, 0.0015);
  s.col *= 1.0 + stitch(seam, q.y - q.z) * 0.95;
  if (free) return s;
  float ankle = dot(q - vec3(0.0, 0.110, 0.004), vec3(0.0, -0.526, 0.850));
  float toe = q.z + 6.0 * q.x * q.x - 0.123 - 0.46 * (q.y - 0.063);
  bool rear = abs(ankle) < 0.023 && q.z < 0.09;
  if ((rear || abs(toe) < 0.019) && q.y > 0.026) {
    float e = rear ? ankle / 0.023 : toe / 0.019;
    float rim = line(abs(e) - 0.78, 0.085);
    s = Skin(mix(vec3(0.060, 0.064, 0.072), COAL * 0.48, rim), 0.63, 0.16, 0.0, 0.0, 0.0);
    s.height += 0.0012 * (1.0 - e * e) - 0.0007 * rim;
    // A raised seam around the padded centre.
    float pad = (1.0 - smoothstep(0.026, 0.045, abs(q.x))) * smoothstep(0.055, 0.08, q.y);
    s.col *= 1.0 - pad * (0.32 + line(e, 0.34) * 0.37);
    s.height += pad * 0.0011 * line(e, 0.46);
    // A metal lever on the outside and a row of short teeth up the ladder.
    float station = q.y - (rear ? 0.081 : 0.059);
    float across = q.x * side;
    if (across > 0.039) {
      float teeth = station * 158.0;
      float tooth = (0.5 + 0.5 * cos(6.283 * teeth)) * (1.0 - smoothstep(0.14, 0.49, fwidth(teeth)));
      s.col = mix(s.col, COAL * (0.65 + 1.55 * tooth), line(e, 0.48));
      if (abs(station) < (rear ? 0.016 : 0.012)) {
        float rail = max(line(abs(e) - 0.63, 0.105), line(station - 0.007, 0.0025));
        s.col = mix(COAL, STEEL * 0.7, rail);
        s.col = mix(s.col, RUST, line(station + 0.007, 0.0022) * line(e, 0.43));
        s.rough = 0.32;
        s.gloss = 0.58;
      }
    }
  }
  float ax = q.z + 0.046 - 0.10 * q.y;
  if (length(vec2(q.x, ax)) > 0.0695 && ax < -0.012 && q.y > 0.018) {
    s = Skin(vec3(0.038, 0.040, 0.046), 0.35, 0.40, 0.0, 0.0, 0.0);
    s.col = mix(s.col, RUST, mark(vec2((0.030 - q.x) / 0.06, (q.y - 0.081) / 0.07), PEAK) * step(q.z, -0.05));
    s.height -= 0.0015 * line(abs(q.x) - 0.040, 0.003) * step(0.06, q.y);
    float rib = line(abs(q.x) - 0.048, 0.004) * smoothstep(0.07, 0.11, q.y);
    s.col *= 1.0 - 0.65 * rib;
    float hub = length(q.yz - vec2(0.060, -0.081));
    s.col = mix(s.col, STEEL, max(line(hub, 0.0036), line(hub - 0.009, 0.0008)));
  }
  if (q.y < 0.020) s = Skin(mix(COAL, RUST, line(q.y - 0.012, 0.002)), 0.41, 0.35, 0.0, 0.0, 0.0);
  return s;
}

/** The top sheet, the base, and the sidewalls with their steel edge. `face` is 1, 0 and 2 to 3. */
Skin board(vec3 p, float face) {
  Skin s = Skin(vec3(0.0), 0.22, 0.55, 0.0, 0.0, 0.0);
  float edge = abs(p.z);
  float inset = vH.z;
  float footprint = max(fwidth(inset), 0.00001);
  // Average the strip over the pixel when the edge narrows in the chase view.
  float lip = clamp((0.0022 - inset) / footprint + 0.5, 0.0, 1.0) * min(1.0, 0.0044 / footprint);
  if (face > 1.5) {
    float steel = past(face - 2.76);
    float core = line(face - 2.38, 0.17) * 0.45;
    s.col = mix(mix(vec3(0.015, 0.020, 0.031), RUST, core), STEEL, steel);
    s.gloss = mix(0.18, 0.87, steel);
    s.rough = mix(0.53, 0.32, steel);
  } else if (face > 0.5) {
    // Waves that fade into deep blue, a red sun under the front foot, and the name by the tail.
    vec2 g = vec2(p.x * 17.0, p.z * 28.0);
    float span = length(fwidth(g));
    g.x += mod(floor(g.y), 2.0) * 0.5;
    float ring = sin(length(vec2(fract(g.x) - 0.5, fract(g.y))) * 25.0);
    vec3 deep = mix(vec3(0.010, 0.026, 0.082), vec3(0.016, 0.060, 0.150), smoothstep(-0.8, 0.8, p.x));
    s.col = mix(deep, vec3(0.44, 0.55, 0.66), mix(smoothstep(0.35, 0.65, ring), 0.33, smoothstep(0.06, 0.30, span)) * (1.0 - smoothstep(-0.05, 0.30, p.x)) * smoothstep(-0.75, -0.30, p.x));
    s.col = mix(s.col, vec3(0.66, 0.045, 0.018), 1.0 - past(length(p.xz - vec2(0.56, 0.0)) - 0.088));
    s.col = mix(s.col, CREAM, mark(vec2((p.x + 0.72) / 0.24, (0.056 - p.z) / 0.112), WORD) * 0.95);
    s.col = mix(s.col, CREAM * 0.8, line(p.x, 0.0010) * step(edge, 0.09));
    // A strip of exposed laminate and scuffs where the top sheet meets the wall.
    s.col = mix(s.col, vec3(0.095, 0.12, 0.16), lip);
    s.rough += (1.0 - smoothstep(0.0, 0.022, inset)) * 0.15;
  } else {
    s.col = vec3(0.60, 0.050, 0.020);
    s.col = mix(s.col, CREAM, mark(vec2((0.60 - p.x) / 1.20, (0.115 - p.z) / 0.23), WORD));
    // Wax rubbed thin along the steel. The grooves run down the length of the base.
    float wax = texture(uVapour, vec2(p.z * 6.5, p.x * 0.13)).a;
    float cut = texture(uVapour, vec2(p.z * 23.0, p.x * 0.21)).r;
    float worn = (1.0 - smoothstep(0.002, 0.024, inset)) * (0.32 + 0.68 * wax);
    s.col = mix(s.col * (0.88 + 0.13 * wax + 0.08 * cut), CREAM, 0.19 * worn);
    s.col = mix(s.col, COAL, line(inset - 0.0033, 0.001) * min(1.0, 0.002 / footprint));
    s.col = mix(s.col, STEEL, lip);
    s.gloss = mix(0.40, 0.88, lip);
    s.rough = 0.31 + 0.14 * worn;
  }
  return s;
}

// The reinforcing yarn is 0.44 mm wide on a 5 mm grid.
// Integrate the strip across a pixel and count a crossing once.
// Subtract the average coverage so the cloth keeps the same dye.
float ripstop(vec2 p) {
  float width = max(fwidth(p.x), fwidth(p.y));
  if (width >= 0.42) return 0.0;
  float span = max(width, 0.03);
  vec2 overlap = 0.044 + 0.5 * span - abs(fract(p) - 0.5);
  vec2 thread = clamp(overlap, vec2(0.0), vec2(min(0.088, span))) / span;
  float cover = thread.x + (1.0 - thread.x) * thread.y;
  return (cover - 0.168256) * (1.0 - smoothstep(0.10, 0.42, width));
}

// Cloth catches light on the sides of the fibres. Use Charlie
// for the spread and Neubelt for the share that stays in view.
vec3 yarn(vec3 n, vec3 v, float nv, float nl, vec3 tint, float rough) {
  vec3 ray = v + sunDir.xyz;
  vec3 halfRay = ray * inversesqrt(max(dot(ray, ray), 1e-6));
  float nh = clamp(dot(n, halfRay), 0.0, 1.0);
  float inverseWidth = 1.0 / (rough * rough);
  float fibre = pow(max(1.0 - nh * nh, 1e-5), 0.5 * inverseWidth);
  float lit = max(0.0, nl);
  float visible = lit / max(lit + nv - lit * nv, 0.0001);
  // As in highlight, the light includes the diffuse factor 1/pi.
  return (0.125 * (2.0 + inverseWidth) * fibre * visible) * (0.031 + 0.38 * tint);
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
  else if (piece == 4 || piece == 6) s = boot(vQ, m, piece == 6);
  else if (piece == 7) {
    vec3 pad = mix(COAL, STEEL, 0.65 * line(vQ.y - 0.054, 0.003));
    s = Skin(mix(RUST, pad, past(vQ.y - 0.020)), 0.46, 0.36, 0.0, 0.0, 0.0);
  }
  else s = board(vQ, vH.w);

  // Cloth is never flat: creases everywhere, deeper where it is loose, and bunched at a bent joint.
  float close = 1.0 - smoothstep(5.0, 11.0, dist);
  if (piece <= 1 && close > 0.0) {
    vec4 c = cloud(vQ * vec3(1.0, 1.6, 1.0), m, 0.95), f = cloud(vQ * vec3(1.0, 1.9, 1.0), m, 2.3);
    float crease = (c.b - 0.5) * (0.0011 + 0.0021 * vH.z) + (f.b - 0.5) * 0.00044;
    float bunch = sin((vQ.y * 1.3 + vQ.z * 0.6 + vQ.x * 0.5) * 105.0 + c.r * 7.0) * 0.00115 * vBend;
    // The slack gathers in longer folds between the seams. Keep
    // them on the unbent cloth so they follow the elbow or knee.
    float fold = vQ.y + 0.26 * vQ.x - 0.38 * vQ.z + 0.047 * c.g;
    float wave = 6.2832 * 10.0 * fold;
    float slack = clamp(0.25 + 0.82 * vH.z + 0.44 * vBend, 0.0, 1.0);
    float curl = sin(wave) + 0.34 * sin(2.0 * wave - 0.7);
    crease += 0.002 * curl * slack * (1.0 - smoothstep(0.07, 0.25, 10.0 * fwidth(fold)));
    s.col *= 0.96 + 0.08 * f.r;
    // The tight shell shines more than the canvas. Let the same nap
    // run into the folds and wear smooth over the crown of the knee.
    float nap = 0.17 * (c.g - 0.5) + 0.11 * (f.b - 0.5) - 0.057 * vBend;
    s.rough = clamp(s.rough + close * nap, 0.51, 0.91);
    vec2 weave = vec2(vQ.x + 0.6 * vQ.z, vQ.y + 0.09 * vQ.x) * 200.0;
    float braid = ripstop(weave);
    s.col *= 1.0 + 0.085 * braid;
    s.rough -= 0.055 * braid;
    s.height += 0.000065 * braid;
    n = raise(n, (crease + bunch) * close + s.height);
  } else if (close > 0.0) n = raise(n, s.height * close);
  if (dot(n, v) < 0.0) n = normalize(n - 1.02 * dot(n, v) * v);

  // Snow sticks to whatever has been near it: boots, bindings, the board, shins, and the backs of the gloves.
  float cling = piece == 5 ? (vH.w > 0.5 && vH.w < 1.5 ? 0.25 : 0.0) : piece >= 3 ? 0.26 : piece == 1 ? 0.40 * (1.0 - smoothstep(0.12, 0.50, vQ.y)) + 0.10 : piece == 0 ? 0.08 : 0.05;
  if (s.mirror > 0.0) cling = 0.0;
  vec4 flake = cloud(vQ, m, 7.3), fine = cloud(vQ, m, 23.0);
  float frost = smoothstep(1.00 - cling, 1.22 - cling, flake.r * 0.44 + fine.r * 0.30 + fine.a * 0.10 + 0.20 * m.y + 0.10);
  s.col = mix(s.col, vec3(0.80, 0.84, 0.90), frost * 0.92);
  s.gloss *= 1.0 - frost; s.fuzz = mix(s.fuzz, 0.2, frost); s.mirror *= 1.0 - frost;

  // Light: sun, sky, and a great deal thrown back up by the snow.
  float open = vH.y;
  // The bindings cut off some of the sky reflected in the top sheet.
  if (piece == 5 && vH.w > 0.5 && vH.w < 1.5) {
    vec4 pad = vQ.x > 0.0 ? uPlates[0] : uPlates[1];
    vec2 d = vQ.xz - pad.xy;
    float across = dot(d, pad.zw);
    float along = abs(dot(d, vec2(-pad.w, pad.z)));
    // The rounded corners and the flat end of the plate in rider.blood.
    float flank = length(vec2(across, max(along - 0.088, 0.0))) - 0.062;
    float edge = max(flank, along - 0.122);
    // Rubber leaves a narrow line. The boot blocks a wider patch of sky.
    float plate = 1.0 - smoothstep(-0.002, 0.024, edge);
    float boot = 1.0 - smoothstep(-0.015, 0.148, edge);
    open = 1.0 - 0.50 * plate - 0.38 * boot;
  } else if (piece == 4 || piece == 7) {
    open *= mix(0.32, 1.0, smoothstep(0.004, 0.045, vQ.y));
  }
  vec3 sun = sunCol.rgb;
  float nl = dot(n, sunDir.xyz);
  float shade = shadow1(toShadow(vP + n * 0.05));
#ifndef OTHER
  if (shade > 0.0) shade = min(pastBody(vP + normalize(vN) * 0.012, 0.006), shade);
#endif
  float wrap = piece <= 1 ? 0.10 : 0.04;
  float lit = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0) * shade;
  vec3 fill = fillLight(n);
  vec3 c = s.col * (sun * lit + fill * open);

  // Cloth glows at its edges against the light, and shells have a broad sheen.
  float nv = clamp(dot(n, v), 0.0, 1.0), rim = 1.0 - nv, rim3 = rim * rim * rim;
  float into = max(dot(-v, sunDir.xyz), 0.0);
  float cloth = piece <= 1 ? (1.0 - frost) * (piece == 0 ? 0.71 : 0.89) : 0.0;
  if (cloth > 0.0) {
    vec3 tint = sqrt(s.col);
    vec3 thread = yarn(n, v, nv, nl, tint, s.rough);
    vec3 sky = fill * (0.022 + 0.15 * tint) * (0.08 + rim * rim);
    c += cloth * open * (thread * sun * shade + sky);
  }
  c += (sun * shade * (0.10 + 0.55 * into) + horizon.rgb * 0.14) * rim3 * s.fuzz * (s.col * 0.8 + 0.035) * open * (1.0 - 0.62 * cloth);
  // A rough coat scatters a broad reflection. Steel reflects its
  // own colour and has almost no diffuse return.
  float steel = piece == 5 ? smoothstep(2.69, 2.92, vH.w) : 0.0;
  vec3 f0 = mix(vec3(0.039 + 0.010 * s.gloss), vec3(0.56, 0.57, 0.58), steel);
  float rough = s.rough;
  float r2 = rough * rough;
  vec3 reflected = reflect(-v, n);
  vec3 scene = mix(around(reflected, 0.02 + r2 * 1.55), fill, r2);
  vec3 coat = mix(f0, max(vec3(1.0 - rough), f0), rim3 * rim * rim);
  c *= (1.0 - steel) * 0.96;
  c += sun * shade * highlight(n,v,nv,nl,f0,rough) * (1.0 - cloth);
  float top = piece == 5 ? (1.0 - steel) * 0.32 : 0.0;
  c += scene * open * coat * (1.0 - 0.48 * r2) * (1.0 - top) * (1.0 - 0.74 * cloth);
  if (s.mirror > 0.0) {
    // A coated lens: blue straight on, through violet to orange at the edges.
    vec3 r = reflect(-v, normalize(vN));
    vec3 tint = mix(mix(vec3(0.091, 0.296, 0.89), vec3(0.32, 0.21, 0.80), smoothstep(0.32, 0.64, rim)), vec3(1.0, 0.48, 0.18), smoothstep(0.67, 1.0, rim));
    float glint = max(dot(r, sunDir.xyz), 0.0);
    vec3 shine = sun * shade * (pow(glint, 900.0) * 5.0 + pow(glint, 80.0) * 0.18);
    c = mix(c, (around(r, 0.038) + shine) * tint + vec3(0.001, 0.002, 0.005), s.mirror);
  }
#ifndef OTHER
  for (int i = 0; i < 2; i++) {
    vec4 beam = poolLight[i];
    if (beam.w <= 0.0) continue;
    vec3 power = i == 0 ? vec3(1.0, 0.36, 0.08) * (0.03 + 0.48 * sunDir.w)
                        : vec3(1.0, 0.93, 0.82) * (1.6 * sunDir.w);
    // Opposite lights, such as a pair of masts, fill in each other's shade.
    float narrow = min(1.0, length(beam.xyz));
    float face = max(0.0, (dot(n, beam.xyz) + wrap) / (1.0 + wrap));
    vec3 body = s.col * (face + (1.0 - narrow) * 0.25) * (1.0 - steel) * (1.0 - s.mirror);
    // Broaden the reflection to the size of the lamp.
    vec3 ray = v + beam.xyz / max(0.001, narrow);
    vec3 midway = ray * inversesqrt(max(dot(ray, ray), 1e-6));
    float toward = max(dot(n, midway), 0.0);
    float width = r2 * r2 + 0.018 + 0.06 * (1.0 - narrow);
    float spread = toward * toward * (width - 1.0) + 1.0;
    float flash = min(4.0, 0.28 * width / (spread * spread));
    c += power * beam.w * open * (body + coat * flash * face * narrow * (1.0 - cloth));
  }
#endif
  o = vec4(finish(withFog(c, vP)), 1.0);
#ifdef OTHER
  o *= vOpacity;
#endif
}
