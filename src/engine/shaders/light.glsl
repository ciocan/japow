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

vec3 withFog(vec3 c, vec3 d, float metres) {
  float k = metres * horizon.w;
  float f = 1.0 - exp(-k * sqrt(k) - k * 0.12);
  return mix(c, airCol(vec3(d.x, max(d.y, 0.0) * 0.5, d.z)), f);
}

vec3 withFog(vec3 c, vec3 p) {
  vec3 d = p - eye.xyz;
  float l = length(d);
  return withFog(c, d / l, l);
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

// The upper half of the steel reflects the sky, the lower half the piste.
// Make the line between them broader on brushed metal.
vec3 outside(vec3 ray, float rough) {
  vec3 field = groundLight.rgb + sunCol.rgb * (0.18 + 0.13 * max(0.0, ray.y));
  vec3 dark = mix(field,vec3(0.044,0.07,0.105),0.73);
  vec3 trees = mix(field,dark,smoothstep(-0.3-rough,-0.05+rough,ray.y));
  return mix(trees,airCol(ray),smoothstep(0.01-rough,0.165+rough,ray.y));
}

// The same grain of metal can catch the sun and hide its
// neighbour. Use the GGX distribution and Smith visibility.
// Sunlight in this pass already includes the diffuse factor 1/pi.
vec3 highlight(vec3 n, vec3 v, float nv, float nl, vec3 f0, float rough) {
  vec3 halfRay = v + sunDir.xyz;
  vec3 h = halfRay * inversesqrt(max(dot(halfRay, halfRay), 1e-6));
  float nh = max(dot(n, h), 0.0);
  float a = rough * rough, a2 = a * a;
  float lobe = nh * nh * (a2 - 1.0) + 1.0;
  float lightCos = max(nl, 0.0);
  float vis = 0.5 / max(0.0001, lightCos * sqrt(nv * nv * (1.0 - a2) + a2)
    + nv * sqrt(lightCos * lightCos * (1.0 - a2) + a2));
  float grazing = 1.0 - clamp(dot(v, h), 0.0, 1.0);
  float g2 = grazing * grazing;
  vec3 fresnel = mix(f0, vec3(1.0), grazing * g2 * g2);
  return min(lightCos * a2 * vis / (lobe * lobe), 44.0) * fresnel;
}

// Zinc weathers to grey. The castings are darker and coarser
// than the handrails. The wear travels with a moving chair.
vec3 steelLight(vec3 c, vec3 paint, vec3 p, vec3 n, vec3 v, float dist, float sun, float polish) {
  float close = 1.0-smoothstep(7.0,24.0,dist);
  float marks = 0.0;
  if (close > 0.0) {
    vec2 at = vec2(p.x-0.63*p.z, p.y+0.38*p.z);
    vec3 grain = texture(uVapour,at*vec2(2.2,0.64)).rgb;
    marks = (grain.b-0.5 + 0.37*(grain.g-grain.r))*close;
  }
  float bare = smoothstep(0.08,0.52,paint.g);
  float rough = clamp(0.69 - 0.19*bare - 0.17*polish + 0.13*marks + 0.085*(1.0-close),0.28,0.78);
  float mirror = clamp(0.24 + 0.37*bare + 0.28*polish + 0.08*marks,0.16,0.96);
  mirror *= smoothstep(0.055,0.175,paint.g);
  float nv = clamp(dot(n,v),0.0,1.0);
  float f = 1.0-nv, f2=f*f;
  vec3 f0 = mix(vec3(0.041),vec3(0.56,0.57,0.58),mirror);
  vec3 coat = mix(f0,max(vec3(1.0-rough),f0),f2*f2*f);
  vec3 ray = reflect(-v,n);
  float a = rough*rough;
  vec3 scene = mix(outside(ray,0.012+0.66*a),fillLight(n),a);
  vec3 spec = highlight(n,v,nv,dot(n,sunDir.xyz),f0,rough);
  // Let a bright glint keep some of the grain.
  vec3 shine = sunCol.rgb*sun*spec*inversesqrt(vec3(1.0)+spec*spec/9.61);
  return c*(1.0-mirror)*(0.96+0.17*marks) + shine + scene*coat*(1.0-0.43*a);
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
  // Match the mid grey of the camera. The two leading terms
  // agree so white approaches the top of the scale without
  // crossing it. Leave a few more steps for the dark folds.
  c = c * (2.35 * c + 0.053) / (c * (2.35 * c + 0.60) + 0.14);
  c = pow(max(c,vec3(0.0)),vec3(0.4545));
  c = mix(c,c*c*(3.0-2.0*c),0.166);
  // Keep the colour of the low sun in the lit snow. Fade the
  // extra saturation before a bright or dark channel clips.
  float y = dot(c, vec3(0.30, 0.55, 0.15));
  float peak = max(c.r,max(c.g,c.b));
  float low = min(c.r,min(c.g,c.b));
  float room = min(1.0-peak,low);
  float colour = min(0.12,room*0.98);
  return c+(c-vec3(y))*colour;
}

// Distance from the middle of the shadow map, 0..1.
float shadowEdge(vec3 q) { return max(abs(q.x - 0.5), abs(q.y - 0.5)) * 2.0; }
vec3 toShadow(vec3 p) { return (light * vec4(p, 1.0)).xyz * 0.5 + 0.5; }
float shadow1(vec3 q) { return visibility(uShadow, q); }
// Sample either side of the ray. Average only the surfaces
// between the sun and the receiver. Both maps store linear depth.
float blocker(sampler2D source, vec3 q, float reach, float span) {
  vec2 a = vec2(reach, reach * 0.41);
  vec2 b = vec2(a.y, -a.x);
  vec4 d = vec4(textureLod(source, q.xy + a, 0.0).r, textureLod(source, q.xy - a, 0.0).r,
                textureLod(source, q.xy + b, 0.0).r, textureLod(source, q.xy - b, 0.0).r);
  vec4 gap = max(vec4(q.z) - d, vec4(0.0));
  return dot(gap, vec4(span)) / max(1.0, dot(step(vec4(0.00001), gap), vec4(1.0)));
}

// The terrain map covers 60 m across. Its depth also includes
// the tall towers on a resort. Recover that span from its projection.
uniform sampler2D uOccluder;
float shadow4(vec3 q) {
  const float texel = 1.0 / 1024.0;
  float span = 2.0 / length(vec3(light[0].z, light[1].z, light[2].z));
  float gap = blocker(uOccluder, q, 2.75 * texel, span);
  // A shadow texel is 5.86 cm across. Away from contact let the
  // samples overlap the next texel to soften steps on a diagonal.
  float r = gap * 0.00465 * 0.65 / 60.0;
  // A thin rail can fit between all four search taps. Keep the
  // same filter at its edge even where the search sees only sky.
  float edge = texel * 0.74 * (gap > 0.0 ? smoothstep(0.0, 0.43, gap) : 1.0);
  r = min(length(vec2(r, edge)), 2.6 * texel);
  vec2 a = vec2(r, r * 0.4);
  vec2 b = vec2(-a.y, a.x);
  return 0.25 * (shadow1(q + vec3(a, 0.0)) + shadow1(q - vec3(a, 0.0))
    + shadow1(q + vec3(b, 0.0)) + shadow1(q - vec3(b, 0.0)));
}

// Follow a ray through the local shadow map to the first surface.
// Only mist near a low sun sends much light back towards the eye.
vec3 sunShafts(vec3 c, vec3 d, float metres, float toward) {
  if (toward <= 0.68 || metres <= 3.0 || sunDir.y >= 0.43 || sunDir.w >= 0.5 || horizon.w < 0.0002) return c;
  float low = (1.0 - smoothstep(0.25, 0.43, sunDir.y)) * (1.0 - smoothstep(0.0, 0.5, sunDir.w));
  float path = min(metres, 32.0) - 3.0;
  float beam = (toward - 0.68) * 3.125;
  float density = min(horizon.w, 0.0032) * (1.0 - zenith.w) * low;
  float scatter = path * density * beam * beam - 0.0005;
  if (scatter <= 0.0) return c;

  // Keep the first three metres clear. Stagger the samples between
  // pixels so a narrow gap in the branches leaves no regular bands.
  const int STEPS = 8;
  vec3 ray = mat3(light) * d * 0.5;
  vec3 stride = ray * (path / float(STEPS));
  float offset = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 at = toShadow(eye.xyz) + ray * 3.0 + stride * offset;
  float open = 0.0;
  for (int i = 0; i < STEPS; i++) {
    vec3 edge = abs(at - 0.5);
    float fade = clamp((0.49 - max(edge.x, max(edge.y, edge.z))) * 16.0, 0.0, 1.0);
    open += fade * shadow1(at);
    at += stride;
  }
  return c + sunCol.rgb * ((0.63 / float(STEPS)) * scatter * open);
}
