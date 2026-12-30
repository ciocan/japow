in float vLit; in vec2 vQ; in vec3 vP; in vec2 vUv; flat in vec4 vI;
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
    float grain = texture(uVapour, g * vec2(0.65, 0.20)).a * 0.68 + texture(uVapour, g * 1.7).a * 0.32;
    if (fan) a *= smoothstep(0.16, 0.56, grain + n * 0.27 - 0.24 * r);
    a *= mix(0.30 + 1.25 * grain, 1.0, fan ? 0.25 * age : 0.55 + 0.45 * age);
    a *= (1.0 - age * age) * smoothstep(0.0, fan ? 0.048 : 0.19, age) * (fan ? 0.86 : 0.40);
    // The one filming rides through what hangs in the air, so it thins out before it covers the rider.
    a *= vI.w * smoothstep(1.25, 4.55, dist);
    vec2 l = vec2(dot(sunDir.xyz, camR.xyz), dot(sunDir.xyz, camU.xyz));
    // The part nearest the surface is dense. At the rim more of
    // the light can get through the drifting grains.
    float flank = dot(vQ, l);
    float cap = smoothstep(-0.15, 0.50, flank + 0.42 * (n - 0.5));
    float thin = max(age, 1.0 - body * body);
    float side = mix(0.28, 0.91, cap) + 0.26 * thin + 0.62 * (grain - 0.5);
    // Snow in the air scatters forward, so it lights up against the sun.
    // The core of a new sheet shades itself. Its rim lets light through.
    float scatter = 1.0 - 0.53 * body * (1.0 - age) * (1.0 - cap * 0.42);
    vec3 c = sunCol.rgb * vLit * (0.61 + 1.34 * into * into * into) * side * scatter
      + sky * (0.50 + 0.22 * n + 0.31 * thin) * vec3(0.80, 0.94, 1.06);
    c += scattered()*(0.5+0.48*grain+0.52*thin)*scatter;
    a = clamp(a, 0.0, 0.95);
    o = vec4(finish(withFog(c * 0.96, vP)) * a, a);
  } else if (vI.z < 1.5) {
    float a = (1.0 - smoothstep(0.48, 1.0, r)) * (1.0 - smoothstep(0.7, 1.0, age)) * vI.w * smoothstep(0.7, 2.0, dist);
    // The rider cuts off sunlight independently of the lamps.
    vec3 light = sunCol.rgb * vLit * (0.53 + 0.78 * into * into * into * into);
    o = vec4(finish(withFog(light + sky + scattered(), vP)) * a, a);
  } else {
    // A small hot facet and a soft amber rim. Fade in as the grains
    // separate. Vary when each one catches the light as it turns.
    float turn = vI.y;
    float core = 1.0 - smoothstep(0.061,0.32,r);
    float rim = max(0.0,1.0-r);
    float glow = smoothstep(0.012,0.116,age)*(1.0-smoothstep(0.31,0.87,age));
    float a = glow*vI.w*(0.72+0.28*turn)*(0.90*core+0.099*rim*rim)*smoothstep(0.91,2.50,dist);
    vec3 shine = sunCol.rgb*(0.17*vLit)+sky*0.42+scattered()*0.16;
    vec3 c = mix(vec3(1.52,0.46,0.049),vec3(1.95,0.88,0.19),core*turn);
    c += shine*vec3(0.95,0.66,0.23)*core;
    o = vec4(finish(withFog(c,vP))*a,a);
  }
}
