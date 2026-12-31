uniform sampler2D uSnow;
uniform sampler2D uVapour;
uniform ShadowMap uShadow;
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

// Integrate the sky dome against a cosine. A vertical face sees more
// of the horizon. A bank tilts the split between snow and sky.
vec3 dome(vec3 n) {
  return mix(zenith.rgb, horizon.rgb, 0.135 + 0.19 * (1.0 - clamp(n.y, 0.0, 1.0)));
}

vec3 fillLight(vec3 n) {
  float up = 0.5 + 0.5 * dot(n, groundPlane.xyz);
  return mix(groundLight.rgb, dome(n) * groundLight.w, up);
}

// Fraction of diffuse light a ball blocks above this face.
float blockedSky(vec3 p, vec3 n, vec4 ball) {
  vec3 d = ball.xyz - p;
  float r2 = ball.w * ball.w, l2 = max(dot(d, d), r2);
  return max(dot(n, d), 0.0) * r2 / (l2 * sqrt(l2) + 1e-5);
}

uniform float uScale;
vec3 finish(vec3 c) { return max(c, vec3(0.0)) * uScale; }

vec3 develop(vec3 c) {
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
float shadow1(vec3 q) { return visibility(uShadow, q); }
float shadow4(vec3 q) {
  const float e = 0.85 / 1024.0;
  return 0.25 * (visibility(uShadow, q + vec3(-e, -e * 0.4, 0.0)) + visibility(uShadow, q + vec3(e * 0.4, -e, 0.0))
    + visibility(uShadow, q + vec3(e, e * 0.4, 0.0)) + visibility(uShadow, q + vec3(-e * 0.4, e, 0.0)));
}
