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
    a *= vI.w * smoothstep(1.4, 5.2, dist);
    vec2 l = vec2(dot(sunDir.xyz, camR.xyz), dot(sunDir.xyz, camU.xyz));
    float side = clamp(0.66 + 0.30 * dot(vQ, l) + 0.40 * (n - 0.5), 0.0, 1.2);
    // Snow in the air scatters forward, so it lights up against the sun.
    vec3 c = sunCol.rgb * (0.60 + 1.1 * into * into * into) * side + sky * (0.78 + 0.25 * n);
    a = clamp(a, 0.0, 0.95);
    o = vec4(finish(withFog(c * 0.96, vP)) * a, a);
  } else if (vI.z < 1.5) {
    float a = (1.0 - smoothstep(0.35, 1.0, r)) * (1.0 - smoothstep(0.7, 1.0, age)) * vI.w * smoothstep(0.7, 2.0, dist);
    o = vec4(finish(withFog(sunCol.rgb * (0.85 + 0.6 * into * into) + sky, vP)) * a, a);
  } else {
    vec2 q = abs(vQ);
    float star = max(0.0, 1.0 - (q.x + q.y) - 6.0 * q.x * q.y) + 0.9 * (1.0 - smoothstep(0.0, 0.30, r));
    float a = star * (1.0 - age);
    o = vec4(vec3(1.0, 0.80, 0.36) * a, a * 0.25);
  }
}
