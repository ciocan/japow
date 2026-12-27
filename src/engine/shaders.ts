// GLSL for every pass. `Frame` matches the first 80 floats of the uniform block Blood fills.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
layout(std140) uniform Frame {
  mat4 view;
  mat4 light;
  vec4 eye;       // xyz, time
  vec4 sunDir;    // xyz, night
  vec4 sunCol;    // rgb, cloud
  vec4 zenith;    // rgb, snowfall
  vec4 horizon;   // rgb, fog
  vec4 camR;      // xyz, tan of half the vertical field of view
  vec4 camU;      // xyz, aspect
  vec4 camF;
  vec4 org;       // xyz, distance ridden
  vec4 patchAt;   // lattice offset u, s; z of the first row; first column
  vec4 hole;      // u0, u1, z0, z1
  vec4 misc;      // lens snow, speed, lean, fox trust
};
`

const LIGHT = `
uniform sampler2D uSnow;
uniform sampler2D uVapour;
uniform sampler2DShadow uShadow;
uniform vec2 uSize;

vec3 airCol(vec3 d) {
  float s = max(dot(d, sunDir.xyz), 0.0);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(horizon.rgb, zenith.rgb, 1.0 - exp(-h * 3.6));
  float veil = 1.0 - zenith.w * 0.75;
  float s2 = s * s, s8 = s2 * s2 * s2 * s2;
  return c + sunCol.rgb * (0.035 * s2 + 0.07 * s8 + 0.12 * s8 * s8 * s8 * s8) * veil;
}

vec3 withFog(vec3 c, vec3 p) {
  vec3 d = p - eye.xyz;
  float l = length(d);
  d /= l;
  float k = l * horizon.w;
  float f = 1.0 - exp(-k * sqrt(k) - k * 0.12);
  return mix(c, airCol(vec3(d.x, max(d.y, 0.0) * 0.5, d.z)), f);
}

vec3 skyLight(vec3 n) {
  float up = n.y * 0.5 + 0.5;
  return mix(horizon.rgb * 0.62, zenith.rgb * 0.62 + horizon.rgb * 0.50, up);
}

vec3 finish(vec3 c) {
  vec2 q = gl_FragCoord.xy / uSize - 0.5;
  // Exposure follows the hour, as a photographer would set it.
  c *= mix(mix(0.47, 0.76, zenith.w), 0.80, sunDir.w) * (1.0 - 0.42 * dot(q, q));
  // So does the white balance. A camera takes out most of the colour of the light, which leaves warm sun and blue shade.
  vec3 hue = sunCol.rgb * 0.55 + horizon.rgb * 0.60 + zenith.rgb * 0.25;
  hue /= max(dot(hue, vec3(0.30, 0.55, 0.15)), 1e-3);
  c /= mix(vec3(1.0), hue, 0.58 - 0.30 * sunDir.w);
  c = c * (2.35 * c + 0.05) / (c * (2.25 * c + 0.62) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(0.4545));
  // A little more contrast and colour, as it comes off a phone.
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
  return clamp(mix(vec3(dot(c, vec3(0.30, 0.55, 0.15))), c, 1.10), 0.0, 1.0);
}

// Distance from the middle of the shadow map, 0..1.
float shadowEdge(vec3 q) { return max(abs(q.x - 0.5), abs(q.y - 0.5)) * 2.0; }
vec3 toShadow(vec3 p) { return (light * vec4(p, 1.0)).xyz * 0.5 + 0.5; }
float shadow1(vec3 q) { return texture(uShadow, q); }
float shadow4(vec3 q) {
  const float e = 0.85 / 1024.0;
  return 0.25 * (texture(uShadow, q + vec3(-e, -e * 0.4, 0.0)) + texture(uShadow, q + vec3(e * 0.4, -e, 0.0))
    + texture(uShadow, q + vec3(e, e * 0.4, 0.0)) + texture(uShadow, q + vec3(-e * 0.4, e, 0.0)));
}
`

// The rider has a shadow map of their own, 3 mm to a texel, for the snow and for the folds of their own clothes.
const BODY_SHADOW = `
uniform sampler2DShadow uBody;
uniform vec4 uSelf[3];   // rows that carry a point into it, 0..1

const vec2 DISC[8] = vec2[8](vec2(-0.33, 0.13), vec2(0.42, -0.21), vec2(0.10, 0.55), vec2(-0.18, -0.62),
  vec2(0.83, 0.34), vec2(-0.86, -0.28), vec2(0.45, -0.85), vec2(-0.55, 0.80));

/** Sunlight that gets past the rider. The edge softens by \`soft\` metres. */
float pastBody(vec3 p, float soft) {
  vec4 w = vec4(p, 1.0);
  vec3 q = vec3(dot(uSelf[0], w), dot(uSelf[1], w), dot(uSelf[2], w));
  if (max(abs(q.x - 0.5), abs(q.y - 0.5)) > 0.49 || q.z > 1.0) return 1.0;
  float r = soft * length(uSelf[0].xyz), s = 0.0;
  float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a)) * r;
  for (int i = 0; i < 8; i++) s += texture(uBody, vec3(q.xy + turn * DISC[i], q.z));
  return s * 0.125;
}
`

// ── Snow ─────────────────────────────────────────────────────────────────────

const SNOW_SHADE = `
uniform sampler2D uTrail;
uniform vec4 uRider;     // xyz, height above the snow

vec2 bump(vec2 uv) { return texture(uSnow, uv).xy - 0.5; }

uniform vec4 uShade[6];  // balls standing in for the rider: xyz, radius

// How much of the sky the rider's body leaves open above a point.
float underBody(vec3 p, vec3 n) {
  vec2 q = p.xz - uShade[0].xz;
  if (dot(q, q) > 8.0) return 1.0;
  float dark = 0.0;
  for (int i = 0; i < 6; i++) {
    vec3 d = uShade[i].xyz - p;
    float r2 = uShade[i].w * uShade[i].w, l2 = max(dot(d, d), r2);
    dark += max(dot(n, d), 0.0) * r2 / (l2 * sqrt(l2) + 1e-5);
  }
  return 1.0 - 0.88 * min(dark * 1.3, 1.0);
}

// groom: how pressed the snow is. u: metres across the slope. Ridges run down it.
vec3 shadeSnow(vec3 p, vec3 n, float baked, float ao, float glow, float churn, float groom, float u) {
  vec3 toEye = eye.xyz - p;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  vec2 w = p.xz;
  // Wind crust close up, broad drifts further off. Both tile every 32 m or less, as the origin does.
  float close = exp(-dist * 0.055);
  vec2 d = bump(w / 16.0) * 0.70 + bump(w / 4.0 + 0.37) * 0.72 * close;
  d += bump(w / 1.0) * (0.42 + churn * 1.1) * exp(-dist * 0.12);
  float whole = groom * (1.0 - smoothstep(0.10, 0.45, churn));
  d *= 1.0 - 0.80 * groom * (1.0 - 0.6 * smoothstep(0.1, 0.6, churn));
  n = normalize(n + vec3(d.x, 0.0, d.y));
  float tint = 1.0;
  if (whole > 0.01) {
    // Corduroy: a comb of ridges close up, which melts into the broad stripes of each machine pass.
    const float PITCH = 0.055, PASS = 5.2;
    float wide = max(fwidth(u) / PITCH, 0.0001);
    float comb = (1.0 - smoothstep(0.22, 0.62, wide)) * whole;
    float lane = u / PASS + 0.5, side = mod(floor(lane), 2.0) * 2.0 - 1.0;
    float seam = abs(fract(lane) - 0.5) * 2.0;
    float ridge = u / PITCH * 6.2832;
    n = normalize(n + vec3(cos(ridge) * (0.26 + 0.16 * texture(uVapour, w * 0.09).r) * comb, 0.0, side * 0.045 * whole)
      + vec3(sign(fract(lane) - 0.5) * smoothstep(0.955, 0.985, seam) * 0.30 * whole, 0.0, 0.0));
    tint = 1.0 + (0.055 * side - 0.035) * whole - 0.10 * comb * (0.5 - 0.5 * sin(ridge));
  }

  float nl = dot(n, sunDir.xyz);
  vec3 q = toShadow(p + n * 0.05);
  float edge = shadowEdge(q);
  float s = baked;
  if (edge < 1.0) s = mix(SHADOW(q), baked, smoothstep(0.72, 0.98, edge));
  BODY
  // Light enters snow and comes out nearby, so its terminator is soft and its shade is blue.
  float lit = clamp((nl + 0.16) / 1.16, 0.0, 1.0);
  vec3 sun = sunCol.rgb * lit * s;
  vec3 bleed = sunCol.rgb * vec3(0.05, 0.075, 0.12) * (1.0 - s * 0.5) * smoothstep(-0.4, 0.4, nl);
  float below = uRider.w > 0.0 ? exp(-dot(w - uRider.xz, w - uRider.xz) * 2.4) * smoothstep(0.1, 1.0, uRider.w) * 0.5 : 0.0;
  vec3 c = (sun + (skyLight(n) + bleed) * ao) * vec3(0.90, 0.93, 0.965) * (1.0 - below) * tint;
  // Low sun shines through crests.
  float through = max(dot(-v, sunDir.xyz), 0.0);
  c += sunCol.rgb * s * through * through * through * (0.10 + 0.22 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0));
  // Lanterns glow orange. Floodlights are baked as negative values and are close to white.
  c += (glow > 0.0 ? vec3(1.0, 0.36, 0.08) * (0.03 + 0.48 * sunDir.w) * glow : vec3(1.0, 0.93, 0.82) * -1.6 * sunDir.w * glow) * (0.75 + 0.35 * n.y);

  // Ice crystals. Two layers of noise slide past each other as the eye moves, so grains wink.
  if (dist < 34.0) {
    float grain = exp2(floor(log2(max(dist, 2.0)) - 1.0));
    vec2 uv = w / (2.0 * grain);
    float a = texture(uSnow, uv).a * texture(uSnow, uv + v.xz * 0.05 + 0.21).a;
    float wink = smoothstep(0.60, 0.84, a) * (1.0 - smoothstep(18.0, 34.0, dist));
    c += wink * (sunCol.rgb * s * 3.4 + vec3(1.0, 0.5, 0.18) * abs(glow) * sunDir.w * 1.5 + zenith.rgb * 0.7 + horizon.rgb * 0.5 * sunDir.w);
  }
  return withFog(c, p);
}
`

export const STRIP_VS =
  HEAD +
  `
layout(location = 0) in vec4 aPos;   // x, y, z, u
layout(location = 1) in vec2 aNorm;
layout(location = 2) in vec4 aLight; // sun, contact shade, lantern glow, how pressed
uniform vec2 uAt;
out vec3 vP; out vec2 vN; out vec4 vL; out float vU;
void main() {
  vP = vec3(aPos.x - org.x, aPos.y + uAt.x, aPos.z + uAt.y);
  vN = aNorm; vL = aLight; vU = aPos.w;
  gl_Position = view * vec4(vP, 1.0);
}`

export const stripFs = (near: boolean) =>
  HEAD +
  `#define SHADOW shadow1\n#define BODY ${near ? 'if (dot(p.xz - uRider.xz, p.xz - uRider.xz) < 900.0) s = min(s, pastBody(p + n * 0.01, uBlur));' : ''}\n` +
  LIGHT +
  (near ? BODY_SHADOW + 'uniform float uBlur;\n' : '') +
  SNOW_SHADE +
  `
in vec3 vP; in vec2 vN; in vec4 vL; in float vU;
out vec4 o;
void main() {
  vec3 n = vec3(vN.x, sqrt(max(1.0 - dot(vN, vN), 0.0)), vN.y);
  float ao = vL.y, churn = 0.0;
  ${
    near
      ? `
  if (vU > hole.x && vU < hole.y && vP.z > hole.z && vP.z < hole.w) discard;
  vec2 off = abs(vP.xz - uRider.xz);
  float near = 1.0 - smoothstep(13.0, 15.5, max(off.x, off.y));
  if (near > 0.0) {
    const float e = 0.125;
    vec2 t = texture(uTrail, vP.xz / 32.0).rg;
    float tx = texture(uTrail, (vP.xz + vec2(e, 0.0)) / 32.0).r;
    float tz = texture(uTrail, (vP.xz + vec2(0.0, e)) / 32.0).r;
    n = normalize(n + vec3(t.r - tx, 0.0, t.r - tz) / e * near);
    ao *= 1.0 - clamp(-t.r * 1.3, 0.0, 0.5) * near;
    churn = t.g * near;
  }`
      : ''
  }
  o = vec4(finish(shadeSnow(vP, n, vL.x, ao, vL.z, churn, vL.w, vU)), 1.0);
}`

/** The finely tessellated square around the board, displaced by the track. */
export const PATCH_VS =
  HEAD +
  `
layout(location = 0) in vec2 aAt;    // metres across, metres down
uniform sampler2D uLattice;
uniform sampler2D uTrail;
out vec3 vP; out vec2 vN; out vec4 vL; out vec2 vG;   // vG: how pressed, metres across
void main() {
  vec2 g = (patchAt.xy + aAt) * 2.0;
  vec2 f = fract(g);
  ivec2 c = ivec2(g);
  vec4 a = mix(mix(texelFetch(uLattice, c, 0), texelFetch(uLattice, c + ivec2(1, 0), 0), f.x),
               mix(texelFetch(uLattice, c + ivec2(0, 1), 0), texelFetch(uLattice, c + ivec2(1, 1), 0), f.x), f.y);
  c.y += 32;
  vec4 b = mix(mix(texelFetch(uLattice, c, 0), texelFetch(uLattice, c + ivec2(1, 0), 0), f.x),
               mix(texelFetch(uLattice, c + ivec2(0, 1), 0), texelFetch(uLattice, c + ivec2(1, 1), 0), f.x), f.y);
  vP = vec3(b.z, a.x, patchAt.z - g.y * 0.5);
  vec2 rim = min(aAt, vec2(12.0, 13.0) - aAt);
  float keep = smoothstep(0.0, 0.6, min(rim.x, rim.y));
  float t = textureLod(uTrail, vP.xz / 32.0, 0.0).r * keep;
  // Sit just above the coarse mesh where the two overlap.
  vP.y += t + 0.012 * (1.0 - keep);
  vN = a.yz;
  vL = vec4(b.y, a.w, b.x, keep);
  vG = vec2(b.w, hole.x - 0.35 + aAt.x);
  gl_Position = view * vec4(vP, 1.0);
}`

export const PATCH_FS =
  HEAD +
  `#define SHADOW shadow4\n#define BODY s = min(s, pastBody(p + n * 0.01, uBlur));\n` +
  LIGHT +
  BODY_SHADOW +
  'uniform float uBlur;\n' +
  SNOW_SHADE +
  `
in vec3 vP; in vec2 vN; in vec4 vL; in vec2 vG;
out vec4 o;
void main() {
  vec3 n = vec3(vN.x, sqrt(max(1.0 - dot(vN, vN), 0.0)), vN.y);
  const float e = 0.03125;
  vec2 uv = vP.xz / 32.0;
  vec2 t = texture(uTrail, uv).rg;
  float x0 = texture(uTrail, uv - vec2(e / 32.0, 0.0)).r, x1 = texture(uTrail, uv + vec2(e / 32.0, 0.0)).r;
  float z0 = texture(uTrail, uv - vec2(0.0, e / 32.0)).r, z1 = texture(uTrail, uv + vec2(0.0, e / 32.0)).r;
  n = normalize(n + vec3(x0 - x1, 0.0, z0 - z1) / (2.0 * e) * 0.85);
  float ao = vL.y * (1.0 - clamp(-t.r * 1.5, 0.0, 0.55)) * underBody(vP, n);
  o = vec4(finish(shadeSnow(vP, n, vL.x, ao, vL.z, t.g, vG.x, vG.y)), 1.0);
}`

// ── Trees, gates, birds, the rider and the fox ───────────────────────────────

const SOLID_FS = (depth: boolean, near = false) =>
  depth
    ? HEAD + `void main() {}`
    : HEAD +
      LIGHT +
      `
in vec3 vP; in vec3 vN; in vec3 vC; in vec3 vQ; flat in float vMat; in vec4 vI; // glow, seed, shake, height
out vec4 o;
uniform vec4 uRider;
void main() {
  ${
    near
      ? `
  // Whatever comes between the lens and the rider dissolves.
  vec3 ab = uRider.xyz + vec3(0.0, 0.9, 0.0) - eye.xyz, ap = vP - eye.xyz;
  float along = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
  float clear = smoothstep(0.55, 1.75, length(ap - ab * along)) + smoothstep(0.86, 1.0, along);
  if (clear < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`
      : ''
  }
  vec3 n = normalize(vN);
  vec3 toEye = eye.xyz - vP;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  if (dot(n, v) < 0.0 && vMat != 1.0) n = -n;
  vec3 col = vC;
  float gloss = 0.0, fur = 0.0, wrap = 0.12, sheen = 24.0;
  vec3 emit = vec3(0.0);
  float night = sunDir.w;
  if (vMat == 1.0) {                                   // snow
    wrap = 0.35;
    if (dist < 40.0) n = normalize(n + vec3(texture(uSnow, vQ.xz * 0.9).xy - 0.5, 0.0).xzy * 0.7);
  } else if (vMat == 2.0) {                            // lamps
    float beat = 0.92 + 0.08 * sin(eye.w * 7.0 + vI.y * 40.0) * sin(eye.w * 3.1 + vI.y * 9.0);
    emit = vC * (0.25 + 3.2 * night) * beat;
  } else if (vMat == 4.0) {                            // needles
    col = mix(col, vec3(0.72, 0.78, 0.86), clamp(zenith.w * 0.35 + n.y * 0.30, 0.0, 0.6));
    wrap = 0.3;
  } else if (vMat == 5.0) { gloss = 0.55;              // lacquer and lenses
  } else if (vMat == 6.0) {                            // bark
    col *= 0.72 + 0.5 * texture(uVapour, vec2(vQ.x + vQ.z, vQ.y * 3.0) * 0.21).g;
  } else if (vMat == 7.0) { fur = 1.0; wrap = 0.4;
    n = normalize(n + (vec3(texture(uSnow, vQ.xy * 2.3).xy, 0.5) - 0.5) * 0.5);
  } else if (vMat == 8.0) {                            // the board
    vec2 b = vC.xy;
    gloss = 0.8; sheen = 60.0;
    if (vC.z > 0.5) {
      vec2 g = vec2(b.x * 16.0, b.y * 26.0);
      g.x += mod(floor(g.y), 2.0) * 0.5;
      vec2 f = vec2(fract(g.x) - 0.5, fract(g.y));
      float ring = sin(length(f) * 24.0);
      col = mix(vec3(0.018, 0.05, 0.17), vec3(0.62, 0.74, 0.86), smoothstep(0.2, 0.5, ring) * smoothstep(0.62, 0.2, b.x));
      col = mix(col, vec3(0.80, 0.055, 0.02), smoothstep(0.105, 0.10, length(b - vec2(0.50, 0.0))));
    } else {
      col = vec3(0.80, 0.075, 0.025);
      vec2 m = b - vec2(0.0, -0.015);
      float paw = smoothstep(0.066, 0.06, length(m * vec2(1.0, 1.15)));
      for (int i = 0; i < 4; i++) {
        float a = (float(i) - 1.5) * 0.52;
        paw = max(paw, smoothstep(0.032, 0.027, length(m - vec2(cos(a) * 0.12, sin(a) * 0.12))));
      }
      col = mix(col, vec3(0.9), paw);
    }
  }
  // Trees on a real mountain carry a mark. Frozen fog makes every twig of the high ones white, and the others are the
  // brown that a birch wood is in winter.
  if (vI.x < -8.0) { col = mix(col, vec3(0.80, 0.85, 0.92), 0.82); wrap = 0.4; }
  else if (vI.x < -4.0 && vMat != 1.0 && vMat != 4.0) col *= vec3(0.42, 0.37, 0.35);
  vec3 q = toShadow(vP + n * 0.09);
  float s = shadowEdge(q) < 0.98 ? shadow1(q) : 1.0;
  float nl = dot(n, sunDir.xyz);
  float lit = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0);
  float ground = smoothstep(-0.2, 1.6, vI.w);
  vec3 bounce = (sunCol.rgb * 0.26 + horizon.rgb * 0.35) * clamp(0.55 - n.y * 0.55, 0.0, 1.0);
  vec3 c = col * (sunCol.rgb * lit * s + (skyLight(n) * 0.9 + bounce) * mix(0.62, 1.0, ground));
  float edge = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  float into = max(dot(-v, sunDir.xyz), 0.0);
  c += (sunCol.rgb * s * (0.12 + 0.75 * into) + horizon.rgb * 0.16) * edge * edge * edge * (0.25 + 0.25 * fur) * (col * 0.7 + 0.12);
  if (gloss > 0.0) {
    vec3 h = normalize(v + sunDir.xyz);
    c += sunCol.rgb * s * pow(max(dot(n, h), 0.0), sheen) * gloss;
    c += airCol(reflect(-v, n)) * gloss * (0.05 + 0.5 * edge * edge * edge);
  }
  if (vI.x > -4.0) c += col * (vI.x > 0.0 ? vec3(1.0, 0.50, 0.18) * vI.x * (0.08 + 0.75 * night) : vec3(1.0, 0.93, 0.82) * -1.6 * vI.x * night) + emit;
  o = vec4(finish(withFog(c, vP)), 1.0);
}`

export const propVs = (depth: boolean) =>
  HEAD +
  `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;    // colour, material
layout(location = 3) in vec4 iAt;     // position, scale
layout(location = 4) in vec4 iHow;    // yaw, glow, shake, seed
uniform float uFar;
uniform float uFlap;
uniform float uTilt;     // 1 when iHow.z is a slope to lie along instead of a shake
out vec3 vP; out vec3 vN; out vec3 vC; out vec3 vQ; flat out float vMat; out vec4 vI;
void main() {
  vec3 p = aPos;
  float t = eye.w;
  if (aCol.w == 3.0) {
    if (uFlap > 0.0) {
      // A few beats, then a glide. The tips follow the arms, so the wing bends.
      float go = smoothstep(-0.3, 0.3, sin(t * 3.0 + iHow.w * 30.0) + iHow.z), out1 = max(abs(p.x) - 0.10, 0.0);
      float beat = sin(t * 34.0 + iHow.w * 60.0 - out1 * 5.0) * go;
      p.y += out1 * (0.22 + beat * 1.15);
      p.x *= 1.0 - 0.18 * abs(beat) * smoothstep(0.1, 0.4, abs(p.x));
    } else {
      p.z += sin(t * 5.0 + p.y * 4.0 + p.x * 3.0 + iHow.w * 20.0) * 0.07;
    }
  }
  p.y += p.z * iHow.z * uTilt;
  float sway = (1.0 - uTilt) * iHow.z * sin(t * 30.0 + iHow.w * 9.0) * 0.045 + (1.0 - uTilt) * sin(t * 1.3 + iHow.w * 30.0) * 0.004;
  p.x += sway * max(p.y - 0.6, 0.0) * (1.0 - uFlap);
  float c = cos(iHow.x), s = sin(iHow.x);
  float grow = iAt.w * smoothstep(uFar, uFar * 0.86, length(iAt.xyz - eye.xyz));
  vQ = p;
  p *= grow;
  vP = iAt.xyz + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  vN = vec3(aNorm.x * c + aNorm.z * s, aNorm.y, aNorm.z * c - aNorm.x * s);
  vC = aCol.rgb; vMat = aCol.w;
  vI = vec4(iHow.y, iHow.w, iHow.z, aPos.y + uFlap * 2.0);
  gl_Position = ${depth ? 'light' : 'view'} * vec4(vP, 1.0);
}`

export const skinVs = (depth: boolean) =>
  HEAD +
  `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;
layout(location = 3) in vec3 aBone;   // two bones and the weight of the first
uniform vec4 uBones[51];
uniform float uGlow;
out vec3 vP; out vec3 vN; out vec3 vC; out vec3 vQ; flat out float vMat; out vec4 vI;
void main() {
  int a = int(aBone.x) * 3, b = int(aBone.y) * 3;
  vec4 r0 = mix(uBones[b], uBones[a], aBone.z);
  vec4 r1 = mix(uBones[b + 1], uBones[a + 1], aBone.z);
  vec4 r2 = mix(uBones[b + 2], uBones[a + 2], aBone.z);
  vec4 p = vec4(aPos, 1.0);
  vP = vec3(dot(r0, p), dot(r1, p), dot(r2, p));
  vN = vec3(dot(r0.xyz, aNorm), dot(r1.xyz, aNorm), dot(r2.xyz, aNorm));
  vC = aCol.rgb; vMat = aCol.w; vQ = aPos;
  vI = vec4(uGlow, 0.5, 0.0, 2.0);
  gl_Position = ${depth ? 'light' : 'view'} * vec4(vP, 1.0);
}`

export const solidFs = SOLID_FS
export { BODY_SHADOW, HEAD, LIGHT, SNOW_SHADE }

// ── Sky, Mt. Yotei and the sea of cloud ──────────────────────────────────────

export const SKY_VS =
  HEAD +
  `
out vec3 vD;
void main() {
  vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  vD = camF.xyz + camR.xyz * q.x * camR.w * camU.w + camU.xyz * q.y * camR.w;
  gl_Position = vec4(q, 1.0, 1.0);
}`

export const SKY_FS =
  HEAD +
  LIGHT +
  `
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
  if (d.y < 0.0) {
    vec2 uv = d.xz / (0.03 - d.y) * 0.05;
    float n = texture(uVapour, uv + eye.w * 0.001).r;
    vec3 sea = horizon.rgb * (0.72 + 0.45 * n) + sunCol.rgb * 0.16 * n;
    c = mix(c, sea, smoothstep(0.0, -0.10, d.y) * 0.85);
  }
  c = finish(c);
  o = vec4(c + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`

// ── Powder, flakes and snow on the lens ──────────────────────────────────────

const CORNER = `vec2 corner() { return vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2.0 - 1.0; }`

export const PUFF_VS =
  HEAD +
  CORNER +
  `
layout(location = 0) in vec4 iAt;     // position, radius
layout(location = 1) in vec4 iHow;    // age 0..1, seed, kind, unused
layout(location = 2) in vec3 iPast;   // how it moves past the lens, metres a second
out vec2 vQ; out vec3 vP; out vec2 vUv; flat out vec4 vI;
const float SHUTTER = 0.011;          // seconds, a ninetieth of a second
void main() {
  vec2 q = corner();
  float kind = iHow.z;
  bool grain = kind > 0.5 && kind < 1.5, spark = kind > 1.5 && kind < 2.5, fan = kind > 2.5;
  // Everything but a spark is drawn out along its path while the shutter is open.
  vec2 way = vec2(dot(iPast, camR.xyz), dot(iPast, camU.xyz)) * SHUTTER;
  float run = spark ? 0.0 : length(way);
  float a = iHow.y * 6.283 + iHow.x * (iHow.y - 0.5) * 2.0;
  vec2 x = run > iAt.w * 0.25 ? way / run : vec2(cos(a), sin(a));
  if (spark) x = vec2(1.0, 0.0);
  vec2 y = vec2(-x.y, x.x);
  float size = iAt.w * (grain || spark ? 1.0 : 1.35), big = size + run * (fan ? 1.6 : 0.5);
  vec2 r = x * q.x * big + y * q.y * size;
  vP = iAt.xyz + camR.xyz * r.x + camU.xyz * r.y;
  vQ = q; vUv = vec2(q.x * big, q.y * size) / max(size, 0.001);
  // A grain that blurs over ten times its size is a tenth as bright.
  vI = vec4(iHow.xyz, grain ? clamp(2.2 * size / big, 0.12, 1.0) : 1.0);
  gl_Position = view * vec4(vP, 1.0);
}`

export const PUFF_FS =
  HEAD +
  LIGHT +
  `
in vec2 vQ; in vec3 vP; in vec2 vUv; flat in vec4 vI;
out vec4 o;
void main() {
  float r = length(vQ);
  if (r > 1.0) discard;
  vec3 d = vP - eye.xyz;
  float dist = length(d);
  d /= dist;
  float into = max(dot(d, sunDir.xyz), 0.0);
  vec3 sky = skyLight(vec3(0.0, 0.7, 0.7));
  float age = vI.x;
  if (vI.z < 0.5 || vI.z > 2.5) {
    bool fan = vI.z > 2.5;
    // Eaten away by noise as it ages, so it frays into wisps instead of fading as a disc.
    vec2 uv = vUv * (fan ? 0.16 : 0.13) + vec2(vI.y * 7.0, vI.y * 3.0);
    float n = texture(uVapour, uv).r * 0.60 + texture(uVapour, uv * 2.7 + 0.2).g * 0.40;
    float body = 1.0 - r * r;
    float a = smoothstep(0.0, fan ? 0.55 : 0.75, body * 1.25 - (1.0 - n) * (0.75 + 0.9 * age));
    // Up close it is grains, not smoke. The fan keeps them longest.
    vec2 g = vUv * vec2(fan ? 0.10 : 0.4, 0.55) + vI.y * 5.0;
    float grain = texture(uVapour, g).a * 0.6 + texture(uVapour, g * 2.3).a * 0.4;
    a *= mix(0.30 + 1.25 * grain, 1.0, fan ? 0.25 * age : 0.55 + 0.45 * age);
    a *= (1.0 - age * age) * smoothstep(0.0, fan ? 0.10 : 0.16, age) * (fan ? 0.80 : 0.46);
    // The one filming rides through what hangs in the air, so it thins out before it covers the rider.
    a *= smoothstep(1.4, 5.2, dist);
    vec2 l = vec2(dot(sunDir.xyz, camR.xyz), dot(sunDir.xyz, camU.xyz));
    float side = clamp(0.66 + 0.30 * dot(vQ, l) + 0.40 * (n - 0.5), 0.0, 1.2);
    // Snow in the air scatters forward, so it lights up against the sun.
    vec3 c = sunCol.rgb * (0.60 + 1.1 * into * into * into) * side + sky * (0.78 + 0.25 * n);
    a = clamp(a, 0.0, 0.95);
    o = vec4(finish(withFog(c * 0.96, vP)) * a, a);
  } else if (vI.z < 1.5) {
    float a = smoothstep(1.0, 0.35, r) * smoothstep(1.0, 0.7, age) * vI.w * smoothstep(0.7, 2.0, dist);
    o = vec4(finish(withFog(sunCol.rgb * (0.85 + 0.6 * into * into) + sky, vP)) * a, a);
  } else {
    vec2 q = abs(vQ);
    float star = max(0.0, 1.0 - (q.x + q.y) - 6.0 * q.x * q.y) + 0.9 * smoothstep(0.30, 0.0, r);
    float a = star * (1.0 - age);
    o = vec4(vec3(1.0, 0.80, 0.36) * a, a * 0.25);
  }
}`

export const FLAKE_VS =
  HEAD +
  CORNER +
  `
uniform vec3 uCam;       // the camera's place within one box, 0..1
uniform vec3 uRush;      // how far air moves past the lens in one exposure
out vec2 vQ; out float vA;
const vec3 BOX = vec3(18.0, 12.0, 18.0);
void main() {
  float id = float(gl_InstanceID);
  vec3 h = fract(vec3(id * 0.61803, id * 0.75488, id * 0.56984) + 0.13);
  float k = fract(id * 0.3719);
  vec3 p = (fract(h - uCam + vec3(sin(eye.w * 0.7 + k * 30.0) * 0.012, 0.0, 0.0)) - 0.5) * BOX;
  vec3 at = eye.xyz + p;
  vec4 a = view * vec4(at - uRush * 0.5, 1.0), b = view * vec4(at + uRush * 0.5, 1.0);
  vec2 q = corner();
  vQ = q;
  float size = 0.007 + 0.010 * k;
  float depth = min(a.w, b.w);
  vec2 dir = b.xy / max(b.w, 0.01) - a.xy / max(a.w, 0.01);
  dir.x *= camU.w;
  float l = length(dir);
  dir = l > 0.0001 ? dir / l : vec2(1.0, 0.0);
  vec4 c = q.x > 0.0 ? b : a;
  vec2 off = (dir * q.x + vec2(-dir.y, dir.x) * q.y) * size / camR.w;
  c.xy += vec2(off.x / camU.w, off.y);
  vec3 e = abs(p) / (BOX * 0.5);
  vA = (1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(0.7, 2.0, depth) * mix(1.0, 0.35, clamp(l * 5.0, 0.0, 1.0));
  gl_Position = depth < 0.3 ? vec4(2.0, 2.0, 2.0, 1.0) : c;
}`

export const FLAKE_FS =
  HEAD +
  LIGHT +
  `
in vec2 vQ; in float vA;
out vec4 o;
void main() {
  float a = smoothstep(1.0, 0.2, length(vQ)) * vA * 0.85;
  o = vec4(finish(sunCol.rgb * 0.7 + skyLight(vec3(0.0, 1.0, 0.0)) * 1.1) * a, a);
}`

export const LENS_FS =
  HEAD +
  LIGHT +
  `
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
    dots = max(dots, smoothstep(size, size * 0.35, d) * step(1.0 - k * 0.30, h.a) * (0.35 + 0.4 * h.b));
  }
  float a = clamp(max(veil, dots), 0.0, 0.85) * smoothstep(0.0, 0.25, k);
  o = vec4(finish(skyLight(vec3(0.0, 1.0, 0.0)) * 1.05 + sunCol.rgb * 0.35) * a, a);
}`
