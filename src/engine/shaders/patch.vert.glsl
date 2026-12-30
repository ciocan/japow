layout(location = 0) in vec2 aAt;    // metres across, metres down
uniform sampler2D uLattice;
uniform ivec2 uOffset;
uniform sampler2D uTrail;
out vec3 vP; out vec2 vN; out vec4 vL; out vec2 vG;   // vG: how pressed, metres across
uniform vec4 uRider;

// Press the fine mesh beneath the base. Blend across the same range
// as the two end bones. Leave loose powder free to cover the board.
float packedDepth(vec3 p) {
  vec3 d = p - uRider.xyz;
  if (deck[1].w <= 0.0 || dot(d.xz, d.xz) > 0.91) return 0.0;
  float x = dot(deck[0].xy, d.xz);
  float z = dot(deck[0].zw, d.xz);
  float near = (1.0 - smoothstep(0.17, 0.275, abs(z))) * (1.0 - smoothstep(0.60, 0.76, abs(x)));
  vec3 end = x > 0.0 ? deck[2].xyz : deck[3].xyz;
  vec3 plane = mix(deck[1].xyz, end, smoothstep(0.22, 0.74, abs(x)));
  float tip = max(0.0, abs(x) - 0.555);
  float y = dot(plane, vec3(d.xz, 1.0)) + tip * tip;
  return near * deck[1].w * clamp(d.y - y, 0.0, 0.05);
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
  vP.y -= packedDepth(vP);
  vN = a.yz;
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
