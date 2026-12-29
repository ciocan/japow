uniform highp usampler2D uHeight;  // centimetres
uniform highp isampler2D uAcross;  // centimetres from the middle of the nearest piste
uniform sampler2D uSlope;    // the normal's x and z
uniform sampler2D uCover;    // how pressed, sun, sky, road
uniform vec4 uMap;           // the corner of the map, its step, how far trees are drawn
uniform vec2 uCount;
uniform vec3 uLean;          // the plane under the heights: at the first point, and its rise for each point east and south
float curve(float a, float b, float c, float d, float t) {
  return b + 0.5 * t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a)));
}
float high(ivec2 c) { return float(texelFetch(uHeight, c, 0).r) * 0.01 + uLean.x + dot(uLean.yz, vec2(c)); }
float aside(ivec2 c) { return float(texelFetch(uAcross, c, 0).r) * 0.01; }
float row(ivec2 c, float t) {
  return curve(high(c + ivec2(-1, 0)), high(c), high(c + ivec2(1, 0)), high(c + ivec2(2, 0)), t);
}
// The same curve that the rider stands on.
float tall(vec2 w) {
  vec2 f = clamp((w - uMap.xy) / uMap.z, vec2(1.0), uCount - 2.001);
  ivec2 c = ivec2(f);
  f -= vec2(c);
  return curve(row(c + ivec2(0, -1), f.x), row(c, f.x), row(c + ivec2(0, 1), f.x), row(c + ivec2(0, 2), f.x), f.y);
}
