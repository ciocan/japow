in vec3 vP; in vec3 vN; in vec3 vC; in vec3 vQ; flat in float vMat; in vec4 vI; // glow, seed, slide, height
out vec4 o;
uniform vec4 uRider;
uniform float uFlap;
#ifdef NEAR
uniform vec4 uShade[6];
#endif

// A row of battens. When a bay is smaller than a pixel, keep its
// share of the light instead of flashing between paper and timber.
float batten(float t, float halfWidth) {
  float pixel = max(fwidth(t),0.0001);
  float near = abs(fract(t+0.5)-0.5);
  float line = clamp((halfWidth-near)/pixel+0.5,0.0,1.0)*min(1.0,2.0*halfWidth/pixel);
  return mix(line,2.0*halfWidth,smoothstep(0.13,0.55,pixel));
}
// The frame origin moves by 32 metres. Use whole repeats in that
// distance. Blend the three planes so a turn over the lip has no seam.
vec3 onFace(vec3 n) {
  vec3 w = n*n;
  w *= w;
  return w / (w.x+w.y+w.z);
}
// Only the ends of the fir boughs and the snow overhanging a rock
// let the low sun through. Keep the centre of each pad in shade.
vec3 transmitted(float snow, float nl, float into, float edge, float dist) {
  float beam = smoothstep(0.18,0.96,into)*(1.0-smoothstep(-0.08,0.42,nl));
  beam *= (1.0-smoothstep(0.0,0.5,sunDir.w))*(1.0-smoothstep(0.5,1.0,sunCol.w));
  beam *= 1.0-smoothstep(18.0,38.0,dist);
  if (beam < 0.001) return vec3(0.0);
  vec3 colour;
  float path;
  if (vMat == 4.0) {
    // The branch carries its depth of snow and how much sky it sees.
    // Keep a little green where the last needles poke through.
    beam *= (1.0-smoothstep(0.12,0.53,vC.x))*vC.y*(0.38+0.62*edge);
    colour = mix(vec3(0.009,0.026,0.007),vec3(0.134,0.202,0.239),snow);
    path = 0.052+0.086*snow;
  } else {
    // Follow the oval rings in rock(). Exclude the underside.
    vec2 side = (vQ.xz-vec2(0.053,-0.011))*vec2(1.0,1.15);
    beam *= smoothstep(0.36,0.86,dot(side,side))*smoothstep(-0.65,0.28,vN.y)*smoothstep(0.16,0.84,edge);
    colour = vec3(0.134,0.202,0.239);
    path = 0.17;
  }
  if (beam < 0.001) return vec3(0.0);
  // Look just beyond the snow. A branch above it still casts a shadow.
  vec3 ray = toShadow(vP+sunDir.xyz*path);
  beam *= 1.0-smoothstep(0.80,0.98,shadowEdge(ray));
  return beam > 0.0 ? colour*sunCol.rgb*(beam*shadow1(ray)) : vec3(0.0);
}
void main() {
#ifdef NEAR
  // Follow the chest into the turn. Carry the space around the line
  // of sight all the way to the helmet, even in a deep lean.
  vec3 ab = uShade[1].xyz - eye.xyz;
  vec3 ap = vP - eye.xyz;
  float along = clamp(dot(ap, ab) / max(dot(ab, ab), 0.001), 0.0, 1.0);
  float inFront = dot(ab-ap,ab) * inversesqrt(max(dot(ab, ab), 0.001));
  float radius = 0.45 + 0.20*smoothstep(0.14, 1.3, inFront);
  float clear = smoothstep(radius, radius+0.16, length(ap - ab * along));
  clear = max(clear, 1.0-smoothstep(-0.09,0.04,inFront));
  if (clear < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
#endif
  vec3 n = normalize(vN);
  vec3 toEye = eye.xyz - vP;
  float dist = length(toEye);
  vec3 v = toEye / dist;
  if (dot(n, v) < 0.0 && vMat != 1.0 && vMat != 25.0) n = -n;
  vec3 col = vC;
  float gloss = 0.0, fur = 0.0, wrap = 0.12, sheen = 24.0;
  vec3 emit = vec3(0.0);
  float metal = 0.0;
  float night = sunDir.w;
  float snow = 0.0;
  if (vMat == 1.0 || vMat == 18.0 || vMat == 30.0 || vMat == 39.0) {                                   // snow
    wrap = 0.35;
    if (dist < 40.0) n = normalize(n + vec3(texture(uSnow, vQ.xz * 0.9).xy - 0.5, 0.0).xzy * (0.7 * (1.0 - smoothstep(18.0,40.0,dist))));
  } else if (vMat == 25.0) {              // the rolled lip over a rock
    wrap = 0.35;
    if (dist < 40.0) {
      vec3 p = vP*0.90625;
      vec3 w = onFace(n);
      vec3 grain = vec3(texture(uSnow,p.xz).xy - 0.5,0.0).xzy*w.y
                 + vec3(texture(uSnow,p.xy).xy - 0.5,0.0)*w.z
                 + vec3(0.0,texture(uSnow,p.yz).xy - 0.5)*w.x;
      n = normalize(n + grain*(0.62*(1.0-smoothstep(18.0,40.0,dist))));
    }
  } else if (vMat == 2.0) {                            // lamps
    float beat = 0.92 + 0.08 * sin(eye.w * 7.0 + vI.y * 40.0) * sin(eye.w * 3.1 + vI.y * 9.0);
    emit = vC * (0.25 + 3.2 * night) * beat;
  } else if (vMat == 4.0) {                            // needles
    // The branch carries a skin of snow. Open small gaps around
    // the edges where the darker needles hang clear.
    float coat = vC.x + 0.07;
    float close = 1.0 - smoothstep(13.0, 38.0, dist);
    if (close > 0.0) {
      vec3 grain = texture(uSnow, (vQ.xz + vQ.y*vec2(0.35,0.64))*0.73).rgb;
      vec2 uv = vec2(vQ.x-vQ.z, vQ.y*0.27 + 0.21*(vQ.x+vQ.z));
      vec4 tuft = texture(uVapour, uv*1.3);
      coat += close * (1.55 * (tuft.g-0.5) + 0.86 * (grain.b-0.5));
#ifdef NEAR
      float fringe = (1.0 - vI.z) * (1.0 - smoothstep(4.0, 9.0, dist));
      if (coat + tuft.b < mix(-1.6, 0.42, fringe)) discard;
#endif
      n = normalize(n + vec3(grain.x-0.5, 0.0, grain.y-0.5)*close*0.67);
    }
    snow = smoothstep(0.25, 0.75, coat + zenith.w*0.18);
    vec3 leaf = mix(vec3(0.015,0.028,0.021), vec3(0.035,0.066,0.049),vC.z);
    col = mix(leaf,vec3(0.86,0.90,0.96),snow)*(0.08+0.92*vC.y);
    wrap = 0.27 + 0.09*snow;
  } else if (vMat == 5.0) { gloss = 0.55;              // lacquer and lenses
  } else if (vMat == 6.0) {                            // bark
    vec2 wood = vec2(vQ.x + vQ.z, vQ.y);
    vec3 bark = texture(uVapour,wood*vec2(0.66,1.6)).rgb;
    float mark = smoothstep(0.57,0.72,bark.g+0.22*(bark.b-0.5));
    col *= (0.72+0.45*bark.r) * (1.0-0.78*mark*(1.0-smoothstep(7.0,32.0,dist)));
  } else if (vMat == 7.0) { fur = 1.0; wrap = 0.4;
    n = normalize(n + (vec3(texture(uSnow, vQ.xy * 2.3).xy, 0.5) - 0.5) * 0.5);
  } else if (vMat == 8.0) {                            // the board
    vec2 b = vC.xy;
    gloss = 0.8; sheen = 60.0;
    if (vC.z > 0.5) {
      vec2 g = vec2(b.x * 16.0, b.y * 26.0);
      g.x += mod(floor(g.y), 2.0) * 0.5;
      vec2 f = vec2(fract(g.x) - 0.5, fract(g.y));
      float ring = sin(length(f) * 24.0);
      col = mix(vec3(0.018, 0.05, 0.17), vec3(0.62, 0.74, 0.86), smoothstep(0.2, 0.5, ring) * smoothstep(0.62, 0.2, b.x));
      col = mix(col, vec3(0.80, 0.055, 0.02), smoothstep(0.105, 0.10, length(b - vec2(0.50, 0.0))));
    } else {
      col = vec3(0.80, 0.075, 0.025);
      vec2 m = b - vec2(0.0, -0.015);
      float paw = smoothstep(0.066, 0.06, length(m * vec2(1.0, 1.15)));
      for (int i = 0; i < 4; i++) {
        float a = (float(i) - 1.5) * 0.52;
        paw = max(paw, smoothstep(0.032, 0.027, length(m - vec2(cos(a) * 0.12, sin(a) * 0.12))));
      }
      col = mix(col, vec3(0.9), paw);
    }
  } else if (vMat == 9.0) {                            // vermilion lacquer
    float wet = 1.0-smoothstep(0.52,1.52,vQ.y);
    float close = 1.0-smoothstep(6.0,28.0,dist);
    float streak = texture(uVapour, vec2((vQ.x+vQ.z)*2.7, vQ.y*0.24)).g - 0.5;
    col *= (1.0 + 0.21*streak*close) * (1.0 - 0.27*wet);
    gloss = 0.18 + 0.20*wet;
    sheen = 54.0;
  } else if (vMat == 10.0) {                           // light inside a paper lantern
    float h = vQ.y-3.424;
    float phase = h * 202.0;
    float rib = (1.0-smoothstep(1.0, 3.8, fwidth(phase)))*cos(phase);
    float core = 1.0-smoothstep(0.05,0.245,abs(h));
    col *= (0.50 + 0.33*core + 0.15*rib);
    emit = vec3(1.0,0.315,0.054) * (0.08 + 2.45*night) * (0.44 + 0.56*core + 0.10*rib);
    wrap = 0.38;
  } else if (vMat == 11.0) {                           // plaited straw
    float phase = vQ.x*38.0;
    float twist = dot(vN.yz, vec2(cos(phase),sin(phase)));
    col *= 1.0 + 0.42*twist*(1.0-smoothstep(0.73,2.5,fwidth(phase)));
    wrap = 0.26;
  } else if (vMat == 12.0) {
    wrap = 0.48;
  } else if (vMat == 13.0 && vQ.z > 0.296) {           // a snow crystal set in brass
    vec2 p = abs(vQ.xy-vec2(0.0,4.58));
    float brass = abs(max(p.x-0.276,p.y-0.513))-0.011;
    float ring = abs(length(p)-0.201)-0.009;
    // Fold six arms into one. Keep the forks clear of the ring.
    vec2 a = p;
    if (p.y*1.732 > p.x) a = vec2(dot(p,vec2(0.5,0.866)),abs(dot(p,vec2(-0.866,0.5))));
    float stem = max(a.y-0.013,a.x-0.164);
    float fork = max(abs(a.x-a.y-0.080)-0.014,a.x-0.134);
    float mark = min(min(stem,fork),min(ring,brass));
    float aa = max(0.002,0.57*fwidth(mark));
    float gold = (1.0-smoothstep(-aa,aa,mark))*(1.0-smoothstep(0.014,0.058,aa));
    col = mix(col,vec3(0.81,0.46,0.115),gold);
    gloss = 0.13+0.38*gold;
    sheen = 40.0;
  } else if (vMat == 14.0) {                           // the upright canes
    vec3 side = vec3(n.z,0.0,-n.x);
    float curve = sqrt(max(0.0,1.0-vC.x*vC.x));
    n = normalize(n*curve + side*vC.x);
    float h = vI.w;
    float aa = max(fwidth(h)*0.63,0.001);
    float cap = smoothstep(-aa,aa,h-vC.y+0.010*vC.x*vC.x+0.004*vC.x);
    float node = 1.0-smoothstep(0.005,0.009+aa,abs(fract(h*4.8+vC.z)-0.5)/4.8);
    node *= 1.0-smoothstep(0.005,0.048,aa);
    float under = min(abs(h-0.22),abs(h-0.558));
    float knot = abs(under-0.029-0.003*vC.x) - 0.006;
    float tie = (1.0-smoothstep(-aa,aa,knot))*(1.0-smoothstep(0.01,0.076,aa));
    float grain = cos(71.0*vC.x+3.1*h) * (1.0-smoothstep(1.0,3.8,fwidth(vC.x)*71.0));
#ifdef NEAR
    float drop = 0.043*(1.0-curve)*(1.0-smoothstep(3.0,6.0,dist));
    if (drop > 0.0 && h > vC.y+0.051-drop) discard;
#endif
    vec3 cane = mix(vec3(0.56,0.36,0.115),vec3(0.21,0.14,0.047),vC.z);
    cane *= (0.82+0.13*grain-0.24*node) * (0.68+0.32*smoothstep(-0.02,0.16,h));
    col = mix(cane,vec3(0.024,0.019,0.016),tie);
    col = mix(col,vec3(0.83,0.88,0.95),cap);
    n = normalize(n+vec3(0.0, (0.25 + 2.0*curve)*cap, 0.0));
    gloss = 0.12*(1.0-cap);
    wrap = 0.19+0.16*cap;
  } else if (vMat == 15.0) {                           // snow on the rails
    float h = vI.w - vC.y;
    float aa = max(fwidth(h)*0.63,0.001);
    float joint = abs(fract(-vQ.z*3.0)-0.5)/3.0;
    float tie = (1.0-smoothstep(0.005,0.012,abs(joint-0.039)))*(1.0-smoothstep(0.01,0.055,fwidth(vQ.z)));
    float cap = smoothstep(0.015-aa,0.022+aa,h+0.006*cos(15.7*vQ.z));
    col = mix(vec3(0.345,0.212,0.063),vec3(0.027,0.020,0.015),tie);
    col = mix(col,vec3(0.85,0.89,0.95),cap);
    wrap = 0.2+0.15*cap;
  } else if (vMat == 16.0 || vMat == 17.0) {           // granite
    vec2 uv = vec2(vQ.x-0.71*vQ.z, vQ.y + 0.29*(vQ.x+vQ.z));
    vec3 vein = texture(uVapour,uv*1.72).rgb;
    float close = 1.0-smoothstep(3.0,12.0,dist);
    float pits = 0.5+close*(texture(uSnow,uv*3.1).b-0.5);
    float grey = 0.80+0.40*vein.r + 0.89*(pits-0.5);
    col = (vMat == 16.0 ? vC : vec3(0.135,0.141,0.156)) * grey;
    if (vMat == 17.0) {
      // The front has a crescent cut through the stone. The opposite
      // face has a round opening. A lattice covers each side.
      vec2 p = vec2(0.77*vC.x,vC.y);
      float aa = max(0.009,0.61*max(fwidth(p.x),fwidth(p.y)));
      float moon = length(p)-0.58;
      if (vC.z < 0.5) moon = max(moon,0.49-length(p-vec2(0.194,0.114)));
      float pane = max(abs(p.x)-0.54,abs(p.y)-0.60);
      float bars = max(pane,max(0.045-abs(abs(p.x)-0.18),0.045-abs(p.y)));
      float edge = vC.z<0.5 || abs(vC.z-3.0)<0.5 ? moon : bars;
      float gap = 1.0-smoothstep(-aa,aa,edge);
      float bevel = 1.0-smoothstep(0.0,0.072+aa,edge);
      float wick = 1.0-smoothstep(0.17,0.94,length(p));
      col *= 1.0-0.73*bevel;
      vec3 flame = mix(vec3(0.91,0.305,0.064),vec3(1.0,0.61,0.196),wick);
      emit = gap*flame*(0.16 + 1.71*night)*(0.71+0.29*wick);
    }
  } else if (vMat >= 19.0 && vMat <= 22.0) {
    float seed = fract(vI.y);
    bool end = abs(vQ.x)>3.13 && abs(vQ.z)<2.60;
    float x = end ? vQ.z : vQ.x;
    float y = vQ.y;
    if (vMat == 19.0) {                     // lap siding and plaster
      float row = y*5.2;
      vec2 grain = texture(uVapour,vec2(x*0.16+seed,y*2.7)).rg;
      float lip = batten(row,0.048);
      float edge = smoothstep(0.02,0.22,fract(row)) * (1.0-smoothstep(0.24,0.56,fwidth(row)));
      vec3 wood = mix(vC, vec3(0.161,0.132,0.108),seed);
      col = wood*(0.55+0.68*grain.r+0.25*edge-0.46*lip);
      if (y>2.32 && (seed>0.42 || end)) col = vec3(0.52,0.48,0.39)*(0.91+0.12*grain.g);
      else cedar(col, n, x+seed*3.4, row, floor(row), false);
      float roof = 5.28-0.8*abs(vQ.z);
      col *= mix(0.34,1.0,smoothstep(0.02,0.66,roof-y));
    } else if (vMat == 20.0) {              // window with paper screens
      vec2 room = end ? vec2(x/0.74,(y-1.42)/0.64) : vec2((abs(x)-1.86)/0.88,(y-1.42)/0.72);
      vec2 edge = 1.0 - abs(room);
      vec2 fade = max(fwidth(room),vec2(0.002));
      vec2 inside = smoothstep(vec2(0.055)-fade*0.5,vec2(0.055)+fade*0.5,edge);
      float stile = batten(room.x,0.035);
      float lattice = (1.0-batten(room.x*4.0,0.045))*(1.0-batten(room.y*3.0,0.038));
      float open = inside.x*inside.y*lattice*(1.0-stile);
      float which = fract(seed+(end ? 0.21 : 0.0)+step(0.0,vQ.x)*0.46);
      float shade = mix(0.42,1.0,which) * (1.0-0.25*room.y*room.y) * (0.90+0.10*step(room.x,0.0));
      vec3 light = mix(vec3(1.0,0.38,0.09),vec3(1.0,0.63,0.31),which);
      col = mix(vec3(0.038,0.023,0.016),vec3(0.34,0.325,0.28)*shade,open);
      emit = light*open*shade*(0.018+1.75*night);
      gloss = 0.18*open;
    } else if (vMat == 21.0) {              // a pair of sliding doors
      float grooves = batten(x*13.0,0.095);
      float frame = max(batten(x/0.73,0.042),batten((y-0.25)/0.61,0.05));
      float strip = (1.0-smoothstep(0.006,0.032,abs(abs(x)-0.105)))*(1.0-smoothstep(0.10,0.13,abs(y-1.17)));
      col = vC*(1.48-0.84*grooves-0.34*frame);
      float paper = smoothstep(0.84,0.90,y)*(1.0-frame)*(1.0-grooves);
      emit = vec3(1.0,0.46,0.16)*night*0.085*paper;
      col = mix(col,vec3(0.39,0.28,0.12),strip);
    } else {                               // stone below the sill
      x = vQ.x + vQ.z;
      float row = (y-0.06)*3.1;
      float joint = max(batten(row,0.031),batten(1.48*x+0.5*floor(row),0.014));
      float rough = texture(uVapour,vec2(x*0.64,y*0.84)).b;
      col = vC*(0.72 + 0.43*rough - 0.4*joint);
    }
  } else if (vMat == 23.0) {              // weathered rock
    vec3 w = onFace(n);
    vec3 p = vP*vec3(3.25,4.75,3.25);
    vec4 grit = texture(uVapour,p.yz)*w.x + texture(uVapour,p.xz)*w.y + texture(uVapour,p.xy)*w.z;
    vec3 grain = grit.rgb;
    float shelf = 1.0-batten((vQ.y+0.12*vQ.x-0.084*vQ.z)*8.0+grain.b*0.48,0.036)*0.46;
    col *= shelf*(0.59+0.77*grain.r+0.68*grit.a);
    col *= mix(1.0,0.51,smoothstep(0.10,0.29,vQ.y));
    n = normalize(n+(grain-0.5)*vec3(0.31,0.33,0.31));
    gloss = 0.045;
  } else if (vMat == 24.0) {              // orange sleeve with two bands
    float y = vQ.y;
    float joint = batten(y*3.1,0.018);
    col *= 0.76+0.32*texture(uVapour,vec2(vQ.x*19.0,y*0.54)).a-0.42*joint;
    float sleeve = smoothstep(1.33,1.35,y);
    float ring = min(abs(y-1.79),abs(y-1.88));
    float pixel = max(fwidth(y),0.0001);
    float tape = clamp((0.022-ring)/pixel+0.5,0.0,1.0)*min(1.0,0.044/pixel);
    vec3 paint = mix(vec3(0.91,0.115,0.006),vec3(0.76,0.80,0.86),tape);
    col = mix(col,paint,sleeve);
    gloss = 0.035+0.14*tape;
  } else if (vMat == 26.0) {              // steady white floodlights
    float x = vQ.x - 0.72*(floor(vQ.x/0.72)+0.5);
    float y = (vQ.y-8.62)/0.833;
    vec2 grid = vec2(x,y)*vec2(12.5,10.26);
    float split = max(batten(grid.x,0.07),batten(grid.y,0.068));
    vec2 q = fract(grid)-0.5;
    float cell = 1.0-smoothstep(0.0,0.25,dot(q,q));
    cell = mix(cell,0.39,smoothstep(0.05,0.6,fwidth(grid.x)+fwidth(grid.y)));
    float face = max(0.0,dot(n,v));
    col = vec3(0.20,0.23,0.26)*(1.0 - 0.84*split + 0.86*cell);
    emit = vec3(1.0,0.956,0.873)*(1.08 + 2.02*cell - 0.40*split)*(0.12+1.21*face*face)*night;
    gloss = 0.28;
  } else if (vMat == 27.0) {              // padded wrap and two straps
    float y = vQ.y;
    float strap = min(abs(y-1.42),abs(y-0.44));
    float pixel = max(fwidth(y),0.0001);
    float belt = clamp((0.037-strap)/pixel+0.5,0.0,1.0)*min(1.0,0.074/pixel);
    float seam = batten((y-1.656)*1.2195,0.009);
    float grain = texture(uVapour,vec2(vQ.x+vQ.z,y*0.91)).b;
    col *= 0.89+grain*0.17-0.52*seam;
    col = mix(col, vec3(0.028,0.030,0.039), belt);
    n = normalize(n + vec3(0.0,0.083*sin(y*61.0+grain*6.4) * belt,0.0));
    gloss = 0.055;
    sheen = 13.0;
  } else if (vMat == 28.0) {              // cooling fins
    float fin = batten(vQ.x*38.89,0.18);
    col *= 0.64+0.75*fin;
    gloss = 0.16;
  } else if (vMat == 29.0) {              // galvanised steel
    float collar = batten((vQ.y+0.378)*0.324,0.014);
    col *= 1.0-0.52*collar;
    metal = 1.0;
  } else if (vMat == 31.0) {              // rubber belts under steel grousers
    vec2 p = vec2(abs(vQ.z)-1.68,vQ.y-0.392);
    float arc = p.x>0.0 ? 1.68+0.448*atan(p.x,p.y) : (p.y>0.0 ? abs(vQ.z) : 4.76743-abs(vQ.z));
    float tooth = batten(arc*(28.0/4.76743),0.17);
    float belt = batten((abs(vQ.x)-0.804)*5.5,0.368);
    float frost = texture(uSnow,vQ.xz*1.35).b;
    col = mix(vec3(0.012,0.014,0.018),vec3(0.045,0.047,0.052),belt);
    col = mix(col,vec3(0.19,0.211,0.232)*(0.80+0.43*frost),tooth);
    float slush = texture(uVapour,vec2(vQ.x,vQ.z+vQ.y)*2.65).b;
    float ice = smoothstep(0.53,0.91,slush)*smoothstep(0.49,0.82,vQ.y);
    col = mix(col,vec3(0.69,0.74,0.79),ice);
    col *= 0.42+0.58*smoothstep(0.697,1.224,abs(vQ.x));
    gloss = 0.054+tooth*0.25;
  } else if (vMat == 32.0) {              // six road wheels
    vec2 p = vec2(vQ.z,vQ.y-0.392);
    float pitch = 0.672;
    p.x -= pitch * (clamp(floor(p.x/pitch),-3.0,2.0)+0.5);
    float rad = length(p);
    float tap = max(fwidth(rad)*0.63,0.0025);
    float rim = 1.0-smoothstep(0.258-tap,0.258+tap,rad);
    float hub = 1.0-smoothstep(0.091-tap,0.091+tap,rad);
    float tyre = 1.0-smoothstep(0.329-tap,0.329+tap,rad);
    float ring = 1.0-smoothstep(0.012,0.021+tap,abs(rad-0.217));
    float steel = smoothstep(0.364-tap,0.395+tap,length(vec2(max(0.0,abs(vQ.z)-1.68),p.y)));
    float teeth = batten((vQ.z+0.056)*5.88,0.175);
    float bowl = clamp(0.48-1.42*p.y,0.19,0.91);
    col = mix(vec3(0.007,0.008,0.011),vec3(0.033,0.036,0.041),tyre);
    col = mix(col,vec3(0.136,0.144,0.157)*bowl,rim);
    col += vec3(0.15,0.16,0.17)*(ring+teeth*steel);
    col = mix(col,vec3(0.25,0.24,0.223),hub);
    float spoke = (1.0-smoothstep(0.087-tap,0.106+tap,abs(abs(p.x)-abs(p.y))));
    float bolt = length(vec2(abs(p.x),abs(p.y))-0.106);
    float pins = 1.0-smoothstep(0.020-tap,0.025+tap,bolt);
    float core = smoothstep(0.066-tap,0.075+tap,rad);
    col *= 0.4+0.6*core;
    col *= 1.0-0.43*spoke*(1.0-hub)*rim;
    col += vec3(0.23,0.225,0.235)*pins;
    float rimIce = texture(uVapour,vQ.zy*2.7).a;
    col += vec3(0.52,0.60,0.71)*smoothstep(0.5,0.93,rimIce)*steel;
    gloss = 0.024+0.133*ring+0.21*hub+0.14*pins;
  } else if (vMat == 33.0) {              // painted panels and vents
    float y = vQ.y;
    float seam = batten((y-1.21)*3.64,0.027);
    float intake = smoothstep(0.035,0.051,vQ.z)*(1.0-smoothstep(0.29,0.31,abs(vQ.z-0.63)));
    intake *= smoothstep(0.934,1.02,y)*(1.0-smoothstep(1.195,1.236,y));
    float grille = batten((vQ.z-y*0.36)*12.0,0.32)*intake;
    col *= 1.0-0.42*seam-0.90*grille;
    if (vQ.z>2.065) {
      float stop = smoothstep(0.54,0.63,abs(vQ.x))*(1.0-smoothstep(0.78,0.86,abs(vQ.x)));
      stop *= 1.0-smoothstep(0.047,0.062,abs(y-1.116));
      emit = vec3(0.53,0.037,0.012)*night*stop;
    }
    float strap = smoothstep(0.891,0.922,y)*(1.0-smoothstep(0.967,1.007,y));
    col *= (1.0-0.58*strap)*(1.0-0.41*smoothstep(1.21,1.34,y));
    if (vQ.z < -1.942) {
      float wash = 1.0-smoothstep(0.067,0.084,abs(y-1.13));
      float side = abs(abs(vQ.x)-0.58);
      float surround = wash*(1.0-smoothstep(0.134,0.159,side));
      float marker = wash*(1.0-smoothstep(0.062,0.097,side));
      col *= 1.0-0.79*surround;
      col += vec3(0.59,0.60,0.61)*marker;
      emit += vec3(0.46,0.39,0.28)*marker*night;
    }
    gloss = 0.15;
    sheen = 36.0;
  } else if (vMat == 34.0) {              // glass and corner pillars
    vec2 uv = vC.xy;
    float x = min(uv.x,1.0-uv.x), y = min(uv.y,1.0-uv.y);
    float face = round(vC.z);
    float pane = 1.0-step(0.5,mod(face,2.0));
    float rim = min(x,y*0.68);
    float width = max(0.002,fwidth(rim)*0.78);
    pane *= smoothstep(0.026-width,0.026+width,rim);
    float post = face==0.0 || face==4.0 ? abs(vQ.x) : abs(vQ.z+1.031);
    float split = 1.0-smoothstep(0.022-width,0.022+width,post);
    pane *= 1.0-0.94*split;
    float rubber = 1.0-smoothstep(0.032-width,0.038+width,rim);
    float seal = smoothstep(0.014-width,0.023+width,rim) * rubber;
    vec3 screen = reflect(-v,n);
    float horizonLine = screen.y+(uv.y-0.58)*0.21;
    vec2 ray = screen.xz*0.63+vec2(horizonLine*0.11,0.0);
    float ridge = texture(uVapour,ray).b;
    float copse = texture(uVapour,ray*vec2(4.0,1.08)).b;
    float sky = smoothstep(-0.02,0.02,horizonLine+0.09-0.16*ridge-0.06*copse);
    float woods = smoothstep(-0.235,-0.072,horizonLine+0.04*copse);
    vec3 slope = (skyLight(vec3(0,1,0))+sunCol.rgb*max(sunDir.y,0.0))*vec3(0.53,0.61,0.67);
    vec3 trees = (zenith.rgb+horizon.rgb)*vec3(0.05,0.069,0.085)*(0.4+copse*1.41);
    vec3 reflected = mix(mix(slope,trees,woods),airCol(screen),sky);
    float seat = (1.0-smoothstep(0.096,0.146,abs(uv.x-0.685)))*(1.0-smoothstep(0.48,0.59,uv.y));
    float low = smoothstep(0.08,0.17,uv.y)*(1.0-smoothstep(0.78,1.0,uv.y));
    col = mix(vec3(0.014,0.015,0.018),vec3(0.027,0.049,0.070)*(0.42+uv.y+0.21*low-0.44*seat),pane);
    emit = reflected*vec3(0.143,0.184,0.207)*pane*(0.39+low*0.54);
    col += vec3(0.070,0.082,0.088)*seal;
    if (face==0.0) {
      // Wipers rest low on the windscreen.
      float across = abs(vQ.x);
      float blade = abs(vQ.y-1.530-0.077*across);
      float arm = abs(vQ.y-1.370-0.35*across);
      float wiper = min(blade,max(arm,across-0.58));
      float fw = max(0.001,fwidth(wiper));
      float ink = (1.0-smoothstep(0.012-fw,0.012+fw,wiper))*min(1.0,0.023/fw);
      ink *= smoothstep(0.05,0.094,across)*(1.0-smoothstep(0.63,0.68,across));
      col *= 1.0-0.85*ink;
      emit *= 1.0-0.98*ink;
    }
    gloss = 0.039+pane*0.117;
    sheen = 96.0;
  } else if (vMat == 35.0) {              // paint, reinforcement and cutting steel
    float x = abs(vQ.x), y = vQ.y;
    float cut = 1.0-smoothstep(0.094,0.104,y);
    float bolt = batten(x*5.2,0.155)*(1.0-smoothstep(0.014,0.023,abs(y-0.047)));
    float wing = 1.0-smoothstep(0.010,0.03,abs(x-1.55));
    float rub = texture(uVapour,vec2(vQ.x*0.89,y*1.45)).b;
    float slot = batten(x*12.3,0.24)*smoothstep(0.901,0.928,y)*(1.0-smoothstep(1.009,1.033,y));
    col *= (0.63+0.33*smoothstep(0.11,0.72,y)+0.32* rub)*(1.0-0.71*wing)*(1.0-0.95*slot);
    col = mix(col,vec3(0.147,0.159,0.171)*(0.60+0.56*rub+0.51*bolt),cut);
    float rail = max(1.0-smoothstep(0.017,0.031,abs(y-0.899)),wing);
    float scrape = texture(uVapour,vec2(vQ.x*0.25,y*7.0)).b;
    float load = 1.0-smoothstep(0.11,0.35,y+rub*0.14);
    col *= vec3(0.81,0.69,0.43)*(0.81+0.27*scrape)*(1.0-0.41*rail);
    col = mix(col,vec3(0.68,0.78,0.86),load*(1.0-cut)*0.84);
    metal = cut;
    gloss = 0.049*(1.0-cut);
  } else if (vMat == 36.0) {              // the comb behind the tiller
    float tooth = batten(vQ.x/0.055,0.21);
    float apron = smoothstep(3.128,3.187,vQ.z);
    col = mix(col,vec3(0.064,0.069,0.079)*(1.0-0.75*tooth),apron);
    col *= 1.0-0.81*batten((vQ.x+0.18)*1.71,0.046);
    gloss = 0.12;
  } else if (vMat == 37.0) {              // frame, mirrors and lights
    if (vQ.z < -1.777 && vQ.y > 2.536) {
      float lens = 1.0-smoothstep(0.031,0.049,abs(vQ.y-2.61));
      lens *= 1.0-smoothstep(0.103,0.159,abs(abs(vQ.x)-0.608));
      col += lens*vec3(0.32,0.38,0.46);
      emit = lens*vec3(0.63,0.54,0.38)*night;
    }
    if (abs(vQ.x)>0.96 && vQ.z > -1.266 && vQ.y>2.082) {
      float pane = max(abs(abs(vQ.x)-1.07),abs(vQ.y-2.27));
      col += vec3(0.15,0.191,0.203)*(1.0-smoothstep(0.08,0.094,pane));
    }
    gloss = 0.245;
  } else if (vMat == 38.0) {              // amber lens
    col *= 0.72+0.28*batten(vQ.y*49.0,0.26);
    gloss = 0.36;
    emit = col*0.24*night;
  }
  // Trees on a real mountain carry a mark. Frozen fog makes every twig of the high ones white, and the others are the
  // brown that a birch wood is in winter.
  if (vI.x < -8.0) { col = mix(col, vec3(0.80, 0.85, 0.92), 0.82); wrap = 0.4; }
  else if (vI.x < -4.0 && vMat != 1.0 && vMat != 4.0) col *= vec3(0.42, 0.37, 0.35);
  vec3 q = toShadow(vP + n * 0.09);
  float s;
  if (vI.y >= 3.0 && vMat == 1.0) {
    // At grazing incidence the roof is nearly parallel to a row of
    // shadow texels. Keep the sky fill, taper direct light on the lee.
    wrap = 0.045;
    float end = shadowEdge(q);
    s = end < 0.98 ? mix(shadow4(q),1.0,smoothstep(0.82,0.98,end)) : 1.0;
  } else s = shadowEdge(q) < 0.98 ? shadow1(q) : 1.0;
  float nl = dot(n, sunDir.xyz);
  float lit = clamp((nl + wrap) / (1.0 + wrap), 0.0, 1.0);
  float ground = smoothstep(-0.2, 1.6, vI.w);
  vec3 bounce = (sunCol.rgb * 0.26 + horizon.rgb * 0.35) * clamp(0.55 - n.y * 0.55, 0.0, 1.0);
  vec3 c = col * (sunCol.rgb * lit * s + (skyLight(n) * 0.9 + bounce) * mix(0.62, 1.0, ground));
  float edge = 1.0 - clamp(dot(n, v), 0.0, 1.0);
  float into = max(dot(-v, sunDir.xyz), 0.0);
  c += (sunCol.rgb * s * (0.12 + 0.75 * into) + horizon.rgb * 0.16) * edge * edge * edge * (0.25 + 0.25 * fur) * (col * 0.7 + 0.12);
  if ((vMat == 4.0 || vMat == 25.0) && vI.x >= -8.0 && dist < 38.0)
    c += transmitted(snow,nl,into,edge,dist);
  if (metal > 0.0) {
    // The blade scrapes clean with use. The floodlight post has
    // weathered zinc that spreads a reflection across the metal.
    float polish = vMat == 35.0 ? 0.64 : -1.0;
    c = mix(c,steelLight(c,col,vQ,n,v,dist,s,polish),metal);
  }
  if (gloss > 0.0) {
    vec3 h = normalize(v + sunDir.xyz);
    c += sunCol.rgb * s * pow(max(dot(n, h), 0.0), sheen) * gloss;
    c += airCol(reflect(-v, n)) * gloss * (0.05 + 0.5 * edge * edge * edge);
  }
  if (uFlap > 0.0) {
    // The white face catches skylight. Keep the dark edge of the
    // wings and the eyes clear, even under a lamp.
    vec3 fill = dome(n) * (0.79 + 0.22 * n.y);
    vec3 fluff = fill + sunCol.rgb * (s * max(0.0, nl + 0.04) + 0.075 * max(-n.y, 0.0));
    c = mix(c, col * fluff, 0.54);
    if (vMat == 3.0) {
      // Light passes through the thin vanes. The dark leading edge
      // and the line of the shaft stay visible from below.
      float back = max(0.0, -dot(n, sunDir.xyz));
      float vane = smoothstep(-0.066, 0.056, vQ.z + 0.048 * smoothstep(0.20, 0.42, abs(vQ.x)));
      float down = smoothstep(-0.08, 0.32, -n.y);
      c += (fill * (0.18 + down * 0.42) + sunCol.rgb * (s * back * 0.26)) * vane;
    } else if (vMat == 5.0) {
      vec3 sky = normalize(v + camU.xyz - camR.xyz * 0.62);
      c += horizon.rgb * pow(max(dot(n, sky), 0.0), 16.0) * 0.95;
    } else if (vMat == 7.0) {
      float face = 1.0 - smoothstep(-0.10, 0.02, vQ.z);
      c += night * vec3(0.057, 0.065, 0.089) * col * (1.0 + 0.14 * face);
    }
  } else if (vI.x > -4.0) {
    float power = vI.x;
    if (vMat >= 26.0 && vMat <= 30.0) {
      // The shades cut off the beam above and behind each head.
      // Let the snow at the foot of the mast throw light back up.
      float base = 1.0-smoothstep(1.35,7.94,vQ.y);
      float rim = smoothstep(8.22,8.48,vQ.y)*(1.0-smoothstep(8.69,8.86,vQ.y));
      float side = 1.0-smoothstep(-0.2,0.03,vQ.z);
      power *= 0.023+base*0.26+rim*side*0.41;
    } else if (power > 0.0 && vMat >= 16.0 && vMat <= 18.0) {
      // The rim above the window cuts the beam off below its own cap.
      float sill = 1.0-smoothstep(1.0,1.08,vQ.y);
      float roof = smoothstep(1.39,1.426,vQ.y);
      float bounce = (0.05+0.09*sill) * (1.0-0.69*smoothstep(0.1,0.59,vQ.y));
      power *= (bounce + 0.36*roof*max(-n.y,0.0)) * (1.0-smoothstep(1.421,1.46,vQ.y));
    } else if (vI.y >= 3.0) {
      power *= 1.0-smoothstep(1.42,2.60,vQ.y);
    } else if (vI.y >= 2.0 && power > 0.0) {
      // The ground holds the pool below the gate. On the gate itself,
      // light falls away from the nearer of the two paper lanterns.
      vec3 bulb = vec3(sign(vQ.x)*1.987,3.424,0.106)-vQ;
      float rr = dot(bulb,bulb);
      float face = max(0.0,dot(n,bulb)*inversesqrt(max(rr,0.001)));
      power *= (0.073 + 0.095*face) / (0.15+rr);
    }
    c += col * (power > 0.0 ? vec3(1.0, 0.50, 0.18) * power * (0.08 + 0.75 * night) : vec3(1.0, 0.93, 0.82) * -1.6 * power * night) + emit;
  }
  c = withFog(c, -v, dist);
  o = vec4(finish(sunShafts(c, -v, dist, into)), 1.0);
}
