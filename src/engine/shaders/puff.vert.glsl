layout(location = 0) in vec4 iAt;     // position, radius
layout(location = 1) in vec4 iHow;    // age 0..1, seed, kind, density
layout(location = 2) in vec3 iPast;   // how it moves past the lens, metres a second
uniform vec4 uRider;
uniform vec4 uShade[6];
uniform ShadowMap uShadow;
uniform ShadowMap uBody;
uniform vec4 uSelf[3];
out float vLit;

// A cloud catches the shadows of both the rider and the trees.
// A grain takes one sample. Shade broad clouds across the quad.
float lit(vec3 p) {
  vec4 point = vec4(p, 1.0);
  vec3 q = (light * point).xyz * 0.5 + 0.5;
  float s = max(abs(q.x - 0.5), abs(q.y - 0.5)) < 0.49 ? visibility(uShadow, q) : 1.0;
  vec3 b = vec3(dot(uSelf[0], point), dot(uSelf[1], point), dot(uSelf[2], point));
  if (max(abs(b.x - 0.5), abs(b.y - 0.5)) < 0.49 && b.z <= 1.0) s *= visibility(uBody, b);
  return s;
}
out vec2 vQ; out vec3 vP; out vec2 vUv; flat out vec4 vI;
const float SHUTTER = 0.011;          // seconds, a ninetieth of a second
void main() {
  vec2 q = corner();
  float kind = iHow.z;
  bool grain = kind > 0.5 && kind < 1.5, spark = kind > 1.5 && kind < 2.5, fan = kind > 2.5;
  // Draw out the grain along its path while the shutter is open.
  vec2 way = vec2(dot(iPast, camR.xyz), dot(iPast, camU.xyz)) * SHUTTER;
  float run = length(way);
  float a = iHow.y * 6.283 + iHow.x * (iHow.y - 0.5) * 2.0;
  vec2 x = run > iAt.w * 0.25 ? way / run : vec2(cos(a), sin(a));
  vec2 y = vec2(-x.y, x.x);
  float size = iAt.w * (grain ? 1.0 : spark ? 0.78 : 1.35), big = size + run * (fan ? 1.6 : 0.5);
  vec2 r = x * q.x * big + y * q.y * size;
  vP = iAt.xyz + camR.xyz * r.x + camU.xyz * r.y;
  // Keep the sun in the same place as the streak turns.
  vQ = x * q.x + y * q.y; vUv = vec2(q.x * big, q.y * size) / max(size, 0.001);
  // A grain that blurs down a streak reflects the same amount of light.
  vI = vec4(iHow.xyz, grain ? clamp(2.8 * size / big, 0.12, 1.0) : 1.0);
  // Thin the snow between the rider and the lens. Fade the whole clump
  // so there is no hard outline around the rider.
  vec3 axis = uRider.xyz + vec3(0.0, 0.65, 0.0) - eye.xyz;
  vec3 puff = iAt.xyz - eye.xyz;
  float along = clamp(dot(puff, axis) / max(0.01, dot(axis, axis)), 0.0, 1.0);
  float gap = length(puff - along * axis);
  vec3 chest = uShade[1].xyz - eye.xyz;
  vec3 over = puff - chest * clamp(dot(puff, chest) / max(0.01, dot(chest, chest)), 0.0, 1.0);
  gap = min(gap, length(over));
  // The thin sheet still leaving the edge belongs in front of a
  // boot. Only the older plume can fill the space up to the lens.
  float pastEdge = fan && kind < 3.5 ? mix(0.92, 1.0, smoothstep(0.06, 0.21, iHow.x)) : 1.0;
  // Keep the fan visible beside the jacket as it separates.
  float cover = 1.0 - smoothstep(0.60, 1.14 + size * 0.77, gap);
  if (kind > 4.5) {
    // The leading spray skims across the tops of the boots.
    float fresh = 1.0 - smoothstep(0.06, 0.27, iHow.x);
    cover = mix(cover, 1.0 - smoothstep(0.48, 0.90 + size * 0.43, gap), fresh);
  }
  // The points cue should be clearest as the grains leave the coat.
  if (spark) vI.w = (0.008 + 0.992 * smoothstep(0.30, 0.74, gap)) * sqrt(size / big);
  else if (grain) vI.w *= 0.045 + 0.955 * smoothstep(0.54, 0.92, gap);
  else {
    // Stretching the sheet during one exposure spreads the same
    // grains over a larger patch. The longest streaks look the thinnest.
    float age = iHow.x;
    float strength = (1.0 - pastEdge * cover) * iHow.w;
    if (fan) strength *= sqrt(size / max(big, 0.001));
    strength *= (1.0 - age * age) * smoothstep(0.0, fan ? 0.048 : 0.19, age) * (fan ? 0.86 : 0.40);
    // Limit the distance by both the screen corner and the rim of
    // the ellipse. Fade out the last fraction of a percent before a
    // sheet fills the lens. Faint blends can tint a packed buffer.
    float depth = dot(puff, camF.xyz);
    float cornerRay = sqrt(1.0 + camR.w * camR.w * (1.0 + camU.w * camU.w));
    float farthest = min(depth * cornerRay, length(puff) + big);
    float limit = strength * smoothstep(1.25, 4.55, farthest);
    vI.w = strength * smoothstep(0.006, 0.014, limit);
    // Hold the mass in a broad fan as the grains spread apart.
    // Leave the fine mist and the leading spray loose.
    if (fan && kind < 3.5) vI.w *= 1.0 + 0.58 * smoothstep(0.25, 0.68, size);
    if (vI.w <= 0.0) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
  }
  if (spark || grain) vI.w *= iHow.w;
  if (spark) vI.y = 0.5 + 0.5 * cos(iHow.y*6.283 + iHow.x*(5.3+4.0*iHow.y));
  vec3 at = iAt.xyz + 0.56 * (vP - iAt.xyz);
  vLit = lit(at);
  vLamp = inBeam(at);
  gl_Position = view * vec4(vP, 1.0);
}
