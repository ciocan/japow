layout(location = 0) in vec2 aAt;    // metres across, metres down
uniform sampler2D uLattice;
uniform ivec2 uOffset;
uniform sampler2D uTrail;
out vec3 vP; out vec2 vN; out vec4 vL; out vec2 vG;   // vG: how pressed, metres across
uniform vec4 uRider;

// Press the fine mesh beneath the base. Blend across the same range
// as the two end bones. Loose snow can cover the sides and the tail.
float packedDepth(vec3 p, inout vec2 normal) {
  vec3 d = p - uRider.xyz;
  if (deck[1].w <= 0.0 || dot(d.xz, d.xz) > 0.91) return 0.0;
  float x = dot(deck[0].xy, d.xz);
  float z = dot(deck[0].zw, d.xz);
  float soft = deck[2].w;
  float lead = smoothstep(-0.45, 0.12, x * deck[3].w);
  float halfWidth = mix(0.17, 0.050, soft);
  float span = 0.275 - halfWidth;
  float t = clamp((abs(z) - halfWidth) / span, 0.0, 1.0);
  float near = 1.0 - smoothstep(0.69, 0.81, abs(x));
  vec3 end = x > 0.0 ? deck[2].xyz : deck[3].xyz;
  vec3 plane = mix(deck[1].xyz, end, smoothstep(0.22, 0.74, abs(x)));
  float tip = max(0.0, abs(x) - 0.555);
  float y = dot(plane, vec3(d.xz, 1.0)) + tip * tip;
  float depth = 0.05 + soft * (0.112 - 0.106 * soft * (1.0 - lead));
  float push = near * deck[1].w * clamp(d.y - y, 0.0, depth);
  // A low lip around the leading end catches the light. The slope
  // is the derivative of the same cross section, in board space.
  // The ridge occupies the outer half. A quartic with peak one at
  // t = 0.75 meets both sides with zero slope.
  float ridge = soft * lead * 0.21;
  float bank = max(t - 0.50, 0.0);
  float shape = 1.0 - t*t*(3.0 - 2.0*t) - ridge * 256.0 * bank*bank * (1.0 - t)*(1.0 - t);
  float slope = -6.0*t*(1.0-t) - ridge * 512.0 * bank * (1.0 - t) * (1.50 - 2.0*t);
  vec3 n = vec3(normal.x, sqrt(max(1.0 - dot(normal,normal), 0.0)), normal.y);
  n.xz += deck[0].zw * (n.y * push * slope * sign(z) / span);
  normal = normalize(n).xz;
  return push * shape;
}

void main() {
  vec2 g = (patchAt.xy + aAt) * 2.0;
  vec2 f = fract(g);
  ivec2 c = ivec2(g) + uOffset;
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
  float depth = packedDepth(vP, vN);
  vP.y -= depth;
  a.w *= 1.0 - clamp(depth * 2.0, 0.0, 0.24);
#ifdef RESORT
  // On the map b.x gives the distance across the piste in place of lantern light.
  vL = vec4(b.y, a.w, 0.0, keep);
  vG = vec2(b.w, b.x);
#else
  vL = vec4(b.y, a.w, b.x, keep);
  vG = vec2(b.w, hole.x - 0.35 + aAt.x);
#endif
  gl_Position = view * vec4(vP, 1.0);
}
