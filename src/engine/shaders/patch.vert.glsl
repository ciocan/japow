layout(location = 0) in vec2 aAt;    // metres across, metres down
uniform sampler2D uLattice;
uniform ivec2 uOffset;
uniform sampler2D uTrail;
out vec3 vP; out vec2 vN; out vec4 vL; out vec2 vG;   // vG: how pressed, metres across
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
