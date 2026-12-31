uniform sampler2D uCountry;
uniform vec4 uLand; // corner, inverse size in metres and half a texel
in vec3 vP; in vec4 vHow;
out vec4 o;
void main() {
  vec3 n = vec3(vHow.x, sqrt(max(1.0 - dot(vHow.xy, vHow.xy), 0.0)), vHow.y);
  vec2 w = vP.xz + org.xz;
  float lit = clamp((dot(n, sunDir.xyz) + 0.1) / 1.1, 0.0, 1.0);
  float grain = texture(uVapour, w * 0.0021).r * 0.6 + texture(uVapour, w * 0.0083).g * 0.4;
  // Close by, the forest has clearings and the crowns have a grain. Far away both even out.
  float dist = length(vP - eye.xyz), fine = 1.0 - smoothstep(1800.0, 4500.0, dist);
  // Two sizes at different angles, so that the pattern does not show where it repeats.
  vec2 a = mat2(0.80, 0.60, -0.60, 0.80) * w, b = mat2(0.28, -0.96, 0.96, 0.28) * w;
  float gaps = texture(uVapour, a * 0.00137 + 0.37).r * 0.45 + texture(uVapour, b * 0.0061).g * 0.35 + texture(uVapour, a * 0.0173).r * 0.20;
  float twigs = texture(uVapour, w * 0.021).r;
  // A guess at where the forest ends needs a ragged edge. Where it was measured, the edge is ragged enough.
  bool known = vHow.z > 1.5;
  float wood = known ? smoothstep(0.15, 0.80, vHow.z - 2.0 + (grain - 0.5) * 0.25) : smoothstep(0.30, 0.62, vHow.z + (grain - 0.5) * 0.9);
  if (!known) wood *= mix(1.0, smoothstep(0.36, 0.50, gaps), fine);
  vec3 col = mix(vec3(0.88, 0.91, 0.95), (known ? vec3(0.135, 0.12, 0.12) : vec3(0.17, 0.158, 0.16)) * mix(1.0, 0.7 + 0.6 * twigs, fine), wood * (known ? 0.88 : 0.82));
  float water = vHow.w;
  if (hole.x > hole.y) {
    // The small map holds light from the original grid. It meets
    // the coarser rings again over the last three kilometres.
    vec2 uv = (w - uLand.xy) * uLand.z + uLand.w;
    vec2 rim = min(uv, 1.0 - uv);
    float high = smoothstep(220.0, 1050.0, eye.y - vP.y) * smoothstep(0.0, 0.1, min(rim.x, rim.y));
    // Let each stand of trees break up the outlines of the next.
    vec4 banks = texture(uVapour, a * 0.000127);
    vec4 groves = texture(uVapour, b * 0.000346 + banks.rg * 0.235);
    vec4 crowns = texture(uVapour, w * 0.00111 + groves.rg * 0.20);
    float leaf = banks.a * 0.39 + groves.a * 0.26 + crowns.r * 0.35;
    float brush = (groves.r - 0.5) * 0.52 + (crowns.g - 0.5) * 0.43 + (leaf - 0.5) * 1.33;
    vec4 land = texture(uCountry, uv);
    float ridge = land.g - 0.5;
    float forest = known ? land.b * 0.93 : 0.80 * land.b + 0.05;
    float cover = forest + (brush - ridge * 0.41) * 0.65;
    float woods = smoothstep(0.06, 0.86, cover);
    // Let the snow show between the trees. Bend the two finer
    // layers around the crowns so they do not form a grid.
    vec4 canopy = texture(uVapour, b * 0.00189 + crowns.rg * 0.76);
    vec4 stands = texture(uVapour, a * 0.00419 + canopy.rg * 0.33 + groves.rg);
    float branch = 0.5 + (canopy.g - 0.5) * 0.75 + (stands.r - 0.5) * 0.94 + (stands.b - 0.5) * 0.48;
    float clearings = smoothstep(0.13, 0.85, leaf + branch - 0.5);
    float coverSky = clamp(1.0 - woods * 0.35 + ridge * 0.33, 0.05, 1.0);
    vec3 grove = vec3(0.17, 0.145, 0.14) * (0.7 + 0.6 * branch);
    float shade = clamp(woods * 0.82 - (clearings - 0.5) * woods * 0.60, 0.0, 1.0);
    vec3 upland = mix(vec3(0.81, 0.86, 0.93) * (0.91 + 0.18 * crowns.r), grove, shade);
    col = mix(col, upland * (0.98 + ridge * 0.72) * (1.0 - 0.02 * woods), high);
    float sun = clamp(land.r * 1.26 - 0.033 + (clearings - 0.5) * 0.18, 0.0, 1.0);
    lit = mix(lit, sun * coverSky, high);
    float shore = smoothstep(0.30, 0.69, land.a + brush * 0.30);
    water = mix(water, shore * (0.93 + 0.07 * groves.g), high);
  }
  vec3 c = col * (sunCol.rgb * lit + skyLight(n));
  vec3 v = normalize(eye.xyz - vP);
  c = mix(c, vec3(0.02, 0.05, 0.09) + airCol(reflect(-v, vec3(0.0, 1.0, 0.0))) * (0.10 + 0.75 * pow(1.0 - max(v.y, 0.0), 6.0)), water);
  o = vec4(finish(withFog(c, vP)), 1.0);
}
