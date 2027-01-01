#if defined(PATCH) || defined(NEAR)
uniform float uBlur;
#endif
uniform sampler2D uTrail;
uniform vec4 uRider;     // xyz, height above the snow

uniform vec4 uShade[6];  // balls standing in for the rider: xyz, radius

// The same trail crosses the edge of the fine mesh in front of the
// rider. Sample the slope on both sides of one point all the way out.
vec3 cutNormal(vec3 n, vec2 uv, float height, float weight) {
  // Most of the snow has never seen an edge. On clean snow
  // keep the normal of the terrain without four more reads.
  if (height == 0.0) return n;
  // A powder bank spans several texels. Keep the thin cut of a steel edge.
  float bank = smoothstep(0.018, 0.064, height);
  float e = mix(0.03125, 0.075, bank);
  vec2 stepX = vec2(e/32.0, 0.0), stepZ = stepX.yx;
  float x = textureLod(uTrail, uv-stepX, 0.0).r - textureLod(uTrail, uv+stepX, 0.0).r;
  float z = textureLod(uTrail, uv-stepZ, 0.0).r - textureLod(uTrail, uv+stepZ, 0.0).r;
  return normalize(n + vec3(x, 0.0, z) * (weight * mix(0.85, n.y, bank) / (2.0 * e)));
}

#ifdef NEAR
float outerTrack(vec3 p, inout vec3 n, inout float ao) {
  vec2 off = abs(p.xz - uRider.xz);
  float near = 1.0 - smoothstep(13.0, 15.5, max(off.x, off.y));
  if (near <= 0.0) return 0.0;
  vec2 uv = p.xz / 32.0;
  vec2 t = textureLod(uTrail, uv, 0.0).rg;
  n = cutNormal(n, uv, t.r, near);
  ao *= 1.0 - clamp(-t.r * 1.5, 0.0, 0.55) * near;
  return t.g * near;
}
#endif

// The steel edge sits against the snow and the tips curve up.
// Use the same three planes as the imprint. Leave a thin penumbra
// outside the steel and let the sky back in under the tips.
float underDeck(vec3 p) {
  vec3 d = p-uRider.xyz;
  if (deck[1].w <= 0.0 || dot(d.xz,d.xz)>0.91) return 1.0;
  float x = dot(deck[0].xy,d.xz);
  float z = abs(dot(deck[0].zw,d.xz));
  vec3 end = x>0.0 ? deck[2].xyz : deck[3].xyz;
  vec3 plane = mix(deck[1].xyz,end,smoothstep(0.22,0.74,abs(x)));
  float tip = max(0.0,abs(x)-0.555);
  float gap = max(0.0,dot(plane,vec3(d.xz,1.0))+tip*tip-d.y);
  float side = z-0.123-0.046*x*x;
  float edge = max(side,abs(x)-0.751);
  float soft = 0.037+0.38*gap;
  float roof = 1.0-smoothstep(-soft,soft,edge);
  return 1.0-0.61*deck[1].w*roof*(1.0-smoothstep(0.0,0.143,gap));
}

// How much of the sky the rider's body leaves open above a point.
float underBody(vec3 p, vec3 n) {
  vec2 q = p.xz - uShade[0].xz;
  if (dot(q, q) > 8.0) return 1.0;
  float dark = 0.0;
  for (int i = 0; i < 6; i++) dark += blockedSky(p, n, uShade[i]);
  return underDeck(p) * (1.0 - 0.88 * min(dark * 1.3, 1.0));
}

// At a shallow angle one pixel can cover a long strip of snow. Take
// four staggered samples across it. Keep the rider's own map sharp.
float footprint(vec3 q, vec3 dx, vec3 dy) {
  vec3 a = dx * 0.375 + dy * 0.125;
  vec3 b = dy * 0.375 - dx * 0.125;
  return 0.25 * (shadow1(q + a) + shadow1(q - a) + shadow1(q + b) + shadow1(q - b));
}

// The steel leaves a narrow polished strip on pressed snow.
// The loose crystals on either side still scatter the sunlight.
vec3 pressedLight(vec3 c, vec3 n, vec3 v, vec3 h, float s, float ao, float groom, float churn, float grain, float area, float dist) {
  float pack = smoothstep(0.10, 0.96, groom);
  float cut = smoothstep(0.13, 0.57, churn) * pack;
  float thick = smoothstep(0.10,0.48,churn) * (1.0-pack);
  float amount = (0.58*pack + 0.42*cut + 0.19*thick) * (1.0-smoothstep(20.0,45.0,dist));
  float rough = clamp(0.80 - 0.21*pack - 0.26*cut - 0.11*thick + 0.14*grain,0.295,0.85);
  float a = rough*rough;
  float a2 = a*a + 0.10*smoothstep(0.0004,0.061,area);
  float nl = max(dot(n,sunDir.xyz),0.0);
  float nv = clamp(dot(n,v),0.0,1.0);
  float nh = clamp(dot(n,h),0.0,1.0);
  float edge = 1.0-clamp(dot(v,h),0.0,1.0);
  float edge2 = edge*edge;
  // Ice bends visible light by about 1.31. At straight incidence
  // a clear surface reflects 1.8 percent of the light.
  float fresnel = 0.018 + 0.982*edge*edge2*edge2;
  float shape = 1.0+(a2-1.0)*nh*nh;
  float hide = mix(2.0*nl*nv,nl+nv,a);
  // Roll off the peak at a grazing angle. A broad patch at
  // a fixed maximum would wipe the comb out of the picture.
  float peak = 0.5*nl*fresnel*a2;
  float beam = peak / (0.000001+hide*shape*shape+0.69*peak);
  vec3 ray = reflect(-v,n);
  float rim = 1.0-nv;
  float rim2 = rim*rim;
  float air = 0.018 + (0.982-rough)*rim*rim2*rim2;
  vec3 sky = mix(horizon.rgb,zenith.rgb,clamp(ray.y*1.35,0.0,1.0)*(1.0-a));
  vec3 bed = c*mix(vec3(1.0),vec3(0.74,0.86,0.97),cut);
  vec3 reflected = mix(bed,sky*ao,air) + sunCol.rgb*(s*beam);
  return mix(c,reflected,amount);
}

// groom: how pressed the snow is. u: metres across the slope. Ridges run down it.
vec3 shadeSnow(vec3 p, vec3 n, float baked, float ao, float glow, float churn, float groom, float u) {
  vec3 toEye = eye.xyz - p;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  vec2 w = p.xz;
  // Wind crust close up, broad drifts further off. Both tile every 32 m or less, as the origin does.
  float close = exp(-dist * 0.055);
  vec4 bank = texture(uSnow, w / 16.0);
  vec4 ripple = texture(uSnow, w / 4.0 + 0.37);
  vec4 flake = texture(uSnow, w);
  // A pixel on a bank can cover many grains, even close to the eye.
  // Fold each scale into the next before it can flash in a turn.
  vec2 footX = dFdx(w), footZ = dFdy(w);
  float area = max(dot(footX,footX),dot(footZ,footZ));
  float coarse = 1.0-smoothstep(0.0010,0.022,area);
  float fine = 1.0-smoothstep(0.00005,0.00052,area);
  vec2 d = (bank.xy-0.5) * (0.72 + 0.39*coarse*close) + (ripple.xy-0.5) * (1.30*close*coarse);
  d += (flake.xy-0.5) * (0.86+churn*0.93)*exp(-dist*0.12)*fine;
  float whole = groom * (1.0 - smoothstep(0.10, 0.45, churn));
  vec2 crust = d;
  d *= 1.0 - 0.81 * groom * (1.0 - 0.6 * smoothstep(0.1, 0.6, churn));
  // Keep the shadow on the bank while light catches its small ridges.
  vec3 bankNormal = n;
  n = normalize(n + vec3(d.x, 0.0, d.y)*n.y);
  float grain = (ripple.b-0.45)*0.26*coarse + (flake.b-0.45)*0.17*fine + (ripple.a-0.50)*0.048*coarse;
  float tint = 1.0 + grain * (0.55 + 0.45 * close);
  if (whole > 0.01) {
    // The height follows a sine. The normal points against its derivative.
    // Smooth out the ridges before two of them would share a pixel.
    const float PITCH = 0.055, PASS = 5.2;
    float wide = max(fwidth(u) / PITCH, 0.0001);
    float comb = (1.0 - smoothstep(0.075, 0.46, wide)) * whole;
    float lane = u / PASS + 0.5, side = mod(floor(lane), 2.0) * 2.0 - 1.0;
    float seam = abs(fract(lane) - 0.5) * 2.0;
    float ridge = u / PITCH * 6.2832;
    n = normalize(n + vec3(-cos(ridge) * (0.245 + 0.095 * texture(uVapour, w * (3.0 / 32.0)).r) * comb, 0.0, side * 0.022 * whole)
      + vec3(sign(fract(lane) - 0.5) * smoothstep(0.948, 0.985, seam) * (1.0 - smoothstep(0.985, 1.0, seam)) * 0.17 * whole, 0.0, 0.0));
    tint += (0.024 * side - 0.027) * whole - 0.054 * comb * (0.5 - 0.5 * sin(ridge));
  }

  float nl = dot(n, sunDir.xyz);
  vec3 q = toShadow(p + bankNormal * 0.05);
  float edge = shadowEdge(q);
  float s = baked;
#ifdef PATCH
  if (edge < 0.98) s = mix(shadow4(q), baked, smoothstep(0.72, 0.98, edge));
  if (s > 0.0) s = min(s, pastBody(p + bankNormal * 0.01, uBlur));
#else
  vec3 dx = dFdx(q), dy = dFdy(q);
  if (edge < 0.98) s = mix(footprint(q, dx, dy), baked, smoothstep(0.72, 0.98, edge));
#ifdef NEAR
  if (s > 0.0 && dot(p.xz - uRider.xz, p.xz - uRider.xz) < 900.0) s = min(s, pastBody(p + bankNormal * 0.01, uBlur));
#endif
#endif
  // Light enters snow and comes out nearby, so its terminator is soft and its shade is blue.
  float lit = 0.5 * (nl + sqrt(nl * nl + 0.0025));
  vec3 sun = sunCol.rgb * lit * s;
  vec3 bleed = sunCol.rgb * vec3(0.007, 0.011, 0.025) * (1.0 - s * 0.86) * smoothstep(-0.4, 0.4, nl);
  float below = uRider.w > 0.0 ? exp(-dot(w - uRider.xz, w - uRider.xz) * 2.4) * smoothstep(0.1, 1.0, uRider.w) * 0.5 : 0.0;
  // The cut, the comb and the pockets under the rider darken in
  // lamplight too. A negative value belongs to a white floodlight.
  vec3 lamp = glow > 0.0 ? vec3(1.0, 0.36, 0.08) * (0.03 + 0.48 * sunDir.w) * glow
                         : vec3(1.0, 0.93, 0.82) * -1.6 * sunDir.w * glow;
  lamp *= (0.75 + 0.35 * n.y) * ao;
  vec3 c = (sun + (dome(n) + bleed) * ao + lamp) * vec3(0.85, 0.88, 0.91) * (1.0 - below) * tint;
  // Low sun shines through crests.
  float through = max(dot(-v, sunDir.xyz), 0.0);
  c += sunCol.rgb * s * through * through * through * (0.035 + 0.105 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0));

  vec3 h = v + sunDir.xyz;
  vec3 halfway = h * inversesqrt(max(dot(h, h), 1e-6));
  if (dist < 45.0 && (groom > 0.10 || churn > 0.10))
    c = pressedLight(c,n,v,halfway,s,ao,groom,churn,grain,area,dist);

  // Two short strokes of blue dye either side of the ramp. Fade them
  // where the board has dug up the snow. Keep the edges soft over a rise.
  if (dye.z > 0.0) {
    vec2 delta = w - dye.xy;
    float back = dot(delta, vec2(-dye.w, dye.z));
    float side = abs(dot(delta, dye.zw)) - (0.95 + 0.041 * back);
    float width = clamp(fwidth(side) * 0.62, 0.075, 0.28);
    float band = abs(side + crust.x * 0.20);
    float ink = 1.0 - smoothstep(0.066 - width, 0.14 + width, band);
    float reach = min(min(back - 0.4, 12.5 - back), abs(back - 7.0) - 0.60);
    ink *= smoothstep(-0.12, 0.22, reach + 0.65 * crust.y) * (1.0 - smoothstep(41.0, 55.0, dist));
    c *= mix(vec3(1.0), vec3(0.08, 0.36, 0.76), ink * clamp(0.77 + crust.y - 0.53 * churn, 0.04, 0.98));
  }

  // A crystal stays in the crust. How brightly it reflects the sun
  // depends on the angle. The mip chain averages grains smaller than a pixel.
  vec2 uvIce = w * 0.5, dxIce = 0.5*footX, dyIce = 0.5*footZ;
  if (dist < 34.0) {
    vec4 ice = textureGrad(uSnow, uvIce, dxIce, dyIce);
    float facets = smoothstep(0.71, 0.965, ice.a) * smoothstep(0.37, 0.74, ripple.a);
    float side = dot(normalize(n + vec3(ice.x - 0.5, 0.0, ice.y - 0.5) * 2.0), halfway);
    float flash = smoothstep(0.60, 0.99, side);
    float wink = facets * (0.16 + flash) * (1.0 - smoothstep(14.0, 34.0, dist));
    c += wink * (sunCol.rgb * s * (0.238 - 0.092 * sunDir.w) + abs(glow) * sunDir.w * 0.60 + zenith.rgb * 0.055);
  }
  return sunShafts(withFog(c, -v, dist), -v, dist, through);
}
