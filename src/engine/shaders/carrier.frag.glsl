in vec3 vP;
in vec3 vN;
in vec3 vQ;
in float vSide;
flat in float vInside;
flat in float vAisle;
flat in float vOccupied;
flat in float vNear;
uniform vec4 uShade[6];
flat in vec4 vPaint;
out vec4 o;

// The upper half of the steel reflects the sky, the lower half the piste.
// Make the line between them broader on brushed metal.
vec3 outside(vec3 ray, float rough) {
  vec3 field = groundLight.rgb + sunCol.rgb * (0.18 + 0.13 * max(0.0, ray.y));
  vec3 dark = mix(field,vec3(0.044,0.07,0.105),0.73);
  vec3 trees = mix(field,dark,smoothstep(-0.3-rough,-0.05+rough,ray.y));
  return mix(trees,airCol(ray),smoothstep(0.01-rough,0.165+rough,ray.y));
}
// The hips, thighs and lower back meet the cushion. Take the
// nearest part of the lap so the same patch of sky counts once.
float pastLap(vec3 p, vec3 n) {
  vec3 along = uShade[4].xyz-uShade[0].xyz;
  float t = clamp(dot(p-uShade[0].xyz,along)/max(0.001,dot(along,along)),0.0,1.0);
  vec4 lap = mix(uShade[0],uShade[4],t);
  float near = blockedSky(p,n,lap);
  float back = blockedSky(p,n,uShade[1]);
  return (1.0-0.85*near)*(1.0-0.64*back);
}
void main() {
  vec3 v = normalize(eye.xyz-vP);
  vec3 n = normalize(vN);
  if (dot(n,v) < 0.0) n = -n;
  float facing = max(0.0,dot(n,v));
  float rim = pow(max(1.0-facing,0.0),4.0);
  bool panel = vPaint.a >= 70.0;
  float mat = panel ? vPaint.a-32.0 : vPaint.a;
  bool screen = mat == 39.0 || mat == 44.0;
  // Look past a post on the way round and past the whole chair
  // as it crosses the lens just after leaving it.
  vec3 ap = vP-eye.xyz;
  bool pole = mat == 40.0 && vQ.y > -2.96 && vQ.y < -1.32;
  if ((vOccupied > 0.5 && pole) || (vOccupied < 0.5 && !panel && dot(ap,ap) < 49.0)) {
    vec3 ab = uShade[1].xyz-eye.xyz;
    float t = dot(ap,ab)/max(dot(ab,ab),0.001);
    // Only the segment between the lens and the helmet can hide it.
    float d = length(ap-ab*clamp(t,0.0,1.0));
    if (vOccupied < 0.5) {
      vec3 knees = uShade[4].xyz-eye.xyz;
      d = min(d, length(ap-knees*clamp(dot(ap,knees)/max(dot(knees,knees),0.001),0.0,1.0)));
    }
    float cover = vOccupied > 0.5 ? (1.0-smoothstep(0.17,0.42,d)) * (1.0-smoothstep(0.91,0.99,t))
                                 : (1.0-smoothstep(0.46,0.67,d)) * (1.0-smoothstep(0.85,0.98,t));
    // A passing chair should leave a trace. A stationary post
    // must clear the view all the way to the helmet.
    if (vOccupied >= 0.0) cover *= 0.86;
    if (max(vNear,cover) > fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))))) discard;
  }
  // Keep the frame of the car against the snow and see through
  // just the wall facing us while inside or about to board.
  float veil = vAisle * smoothstep(0.36,0.67,vSide);
  if (mat >= 49.0 && mat <= 53.0 && !panel && veil > 0.5 && vQ.y < -1.18) {
    vec3 ab = uShade[1].xyz-eye.xyz;
    float t = dot(ap,ab)/max(dot(ab,ab),0.001);
    if (t < 0.995 && length(ap-ab*t) < 0.37) discard;
  }
  vec3 col = vPaint.rgb;
  vec3 ray = reflect(-v,n);
  float shine = mat == 5.0 ? 0.45 : 0.035;
  float power = 35.0;
  vec3 spec = vec3(0.0);
  if (mat == 1.0) {
    // A soft broken lip on the windward edge of the roof.
    if (dot(ap,ap)<1764.0) {
      vec2 grain = texture(uSnow, vQ.xz*0.91).rg-0.5;
      float near=1.0-smoothstep(18.0,42.0,length(ap));
      n=normalize(n+vec3(grain.x,0.0,grain.y)*0.45*near);
    }
    shine = 0.06;
  } else if (mat >= 19.0 && mat <= 21.0) {
    // Lime plaster, cast concrete and the brick wings of the tower.
    float close = 1.0-smoothstep(18.0,60.0,length(ap));
    vec2 wall = vec2(dot(vQ.xz,n.zx*vec2(-1,1)),vQ.y);
    vec3 grain = texture(uVapour,wall*vec2(0.94,0.59)).rgb-0.5;
    vec3 grit = texture(uSnow,wall*1.6).rgb-vec3(0.5,0.5,0.45);
    float rough = 0.156*grain.r+0.52*grit.b;
    vec3 side = vec3(-n.z,0,n.x);
    vec2 slope = grit.rg*0.36;
    if(mat==19.0) {
      // Stagger the joints by half a brick on alternate courses.
      vec2 course = wall/vec2(0.229,0.078);
      vec2 pixel = max(fwidth(course),vec2(0.001));
      course.x += 0.5 * mod(floor(course.y),2.0);
      vec2 face = fract(course)-0.5;
      vec2 margin = (0.5-abs(face))*vec2(0.229,0.078);
      vec2 aa = pixel*vec2(0.1145,0.039);
      vec2 clay = smoothstep(vec2(0.004)-aa,vec2(0.004)+aa,margin);
      float fade=1.0-smoothstep(0.24,0.85,max(pixel.x,pixel.y));
      float seed=fract(dot(floor(course),vec2(0.819,0.171)));
      float fleck=fract((seed+0.4)*seed*13.9)-0.5;
      vec3 brick = col*(0.945+0.175*fleck+rough);
      col = mix(col, mix(vec3(0.194,0.158,0.139),brick,clay.x*clay.y), fade);
      slope += 0.26*sign(face)*(1.0-smoothstep(vec2(0.004),vec2(0.011)+aa,margin))*clay.x*clay.y*fade;
    } else {
      float wash = texture(uVapour,wall*vec2(0.43,0.053)).b-0.5;
      col *= 1.0 + (rough + 0.092*wash) * (mat==21.0?1.0:0.63) * close;
    }
    n=normalize(n + (side*slope.x+vec3(0,slope.y,0))*close);
    shine=0.018;
  } else if (mat == 22.0) {
    // Look past the sill at two sliding panes set back from the wall.
    // The blinds are another hand's breadth behind the glass.
    vec2 halfSize = vPaint.xy;
    vec2 pixel = max(fwidth(vQ.xy),vec2(0.001));
    float aa = max(pixel.x,pixel.y);
    float close = 1.0-smoothstep(0.07,0.29,aa);
    vec2 sight = vec2(dot(v,vec3(vN.z,0,-vN.x)),v.y)/max(0.22,facing);
    vec2 p = vQ.xy-0.085*sight;
    vec2 space = halfSize-abs(p);
    float rimEdge = min(space.x,space.y);
    float bar = min(rimEdge-0.057,abs(p.x)-0.025);
    float inner = smoothstep(-aa*0.52,aa*0.52,bar);
    float pane = mix(0.86,inner,close);
    float overhang = smoothstep(0.0,0.19,rimEdge);
    float sill = 1.0-smoothstep(0.008,0.028+pixel.y,abs(space.y-0.022));
    float latch = 1.0-smoothstep(0.001,0.011+pixel.x,abs(p.x-0.013));
    float line = max(latch,sill*step(p.y,0.0));
    vec3 metal = vec3(0.065,0.077,0.096)*(0.47+2.67*line+0.49*overhang);
    vec3 recess = vec3(0.103,0.114,0.128)*mix(0.36,1.66,step(p.y,-halfSize.y));
    metal = mix(recess,metal,smoothstep(-aa,aa,rimEdge));
    vec2 room = (p-0.16*sight)/halfSize;
    float which = vPaint.b;
    float turn = fract(which*7.31);
    float cover = turn<0.45 ? abs(room.x+0.36*(turn-0.22))-1.4*which : room.y+2.32*which-1.42;
    float shade = smoothstep(-0.02-aa,0.02+aa,cover);
    float folds = 0.86+0.14*cos(46.0*room.x+15.0*which);
    vec3 drape = mix(vec3(0.113,0.131,0.16),vec3(0.24,0.179,0.099),turn);
    vec3 dark = vec3(0.012,0.018,0.027);
    vec3 cloth = mix(dark,drape*folds,shade)*(0.30+0.70*overhang);
    col = mix(metal,mix(vec3(0.026,0.032,0.045),cloth,close),pane);
    spec = outside(ray,0.036)*(0.149+0.54*rim)*pane*(1.0-0.43*(1.0-overhang)*close);
    shine = mix(0.065,0.49,pane);
    power = 124.0;
  } else if (mat == 25.0 || mat == 28.0) {
    // Cut posts and rails along the grain.
    float across = dot(vQ.xz,n.zx*vec2(-1,1));
    if (mat == 28.0) cedar(col, n, vQ.y, across*4.8, 0.0, true);
    else cedar(col, n, across, vQ.y*4.8, 0.0, false);
    shine = 0.033;
  } else if (mat == 27.0) {
    // Stretch marks in the vinyl between the straps of a pad.
    float close = 1.0-smoothstep(7.0,22.0,length(ap));
    float t = dot(vQ.xz,vec2(0.75,0.66));
    float pressure = texture(uVapour,vec2(0.52*t,0.22*vQ.y)).b-0.5;
    float creases = sin(t*31.0+vQ.y*1.83+pressure*5.4);
    n = normalize(n+vec3(-n.z,0,n.x)*(0.065*creases+pressure*0.26)*close);
    col *= 1.0+(0.075*creases+pressure*0.34)*close;
    shine = 0.128;
    power = 33.0;
  } else if (mat == 29.0 || mat == 34.0) {
    bool steel = mat == 29.0;
    spec=outside(ray,steel?0.21:0.14)*(steel?0.076:0.031)*(1.0+1.94*rim);
    shine=steel?0.23:0.27;
    power=steel?44.0:82.0;
  } else if (mat == 30.0) {
    // Dark glass. A cold reflection of the opposite ridge with
    // a line of trees. Fine streaks show where the snow melted.
    vec3 env=outside(ray,0.049);
    float drip=texture(uVapour,vec2(dot(vQ.xz,n.zx*vec2(-1,1))*1.6,vQ.y*0.45)).b;
    spec=env*(0.133+0.52*rim)*(0.94+0.14*drip);
    shine=0.52;
    power=156.0;
  } else if (mat == 31.0 || mat == 33.0) {
    // The seams follow a sheet of folded steel or a board on the hut.
    bool wood=mat==33.0;
    float along=dot(vQ.xz,n.zx*vec2(-1,1));
    float t=wood?vQ.y*5.2:along*3.86;
    float w=max(0.001,fwidth(t));
    float ridge=1.0-smoothstep(0.006,0.079+w,abs(fract(t)-0.5));
    float face=1.0-smoothstep(0.64,0.94,abs(n.y));
    float fade=face*(1.0-smoothstep(0.14,0.78,w));
    float grit=texture(uVapour,vec2(along,vQ.y)*(wood?vec2(0.24,2.1):vec2(0.66,0.16))).b;
    col *= (1.0-0.46*fade*ridge)*(0.91+0.18*grit);
    if (wood) cedar(col, n, along, t+0.5, floor(t+0.5), false);
    else n=normalize(n+vec3(-n.z,0,n.x)*(0.106*sin(6.283185*t))*fade);
    shine=wood?0.034:0.138;
  } else if (mat == 32.0) {
    spec=col*0.80;
    shine=0.03;
  } else if (mat == 37.0 || mat == 40.0 || mat == 46.0 || mat == 51.0) {
    vec3 sky = outside(ray,0.135);
    spec = sky * (0.33 + 0.43 * rim) * col;
    col *= 0.53;
    shine = 0.68;
    power = 72.0;
  } else if (mat == 41.0) {
    // The crease where the cushion meets the back.
    float fold = 1.0 - smoothstep(0.0,0.10,abs(vQ.z-0.412));
    col *= 1.0 - 0.25*fold;
    shine = 0.055;
    power = 16.0;
  } else if (mat == 42.0 || mat == 47.0) {
    shine = 0.025;
    power = 14.0;
  } else if (screen) {
    // At arm's length look through the acrylic. From across
    // the valley the curve mostly reflects the snow and trees.
    vec3 mirror = outside(ray,0.034);
    spec = mirror*(0.26+0.58*rim);
    col *= 0.53;
    shine = 0.45;
    power = 142.0;
  } else if (mat == 48.0 || mat == 57.0) {
    // Cold sky, dark band of trees and the bright snow below it.
    vec3 mirror = outside(ray,0.028);
    float vent = smoothstep(-1.39,-1.34,vQ.y)*smoothstep(0.0,0.08,-1.11-vQ.y);
    float strip = 1.0-smoothstep(0.013,0.034,abs(vQ.y+1.285));
    // A band of sky along the crown and a dark lip above the
    // sliding vent stay on the glass as the sun moves across it.
    float crown = smoothstep(-1.77,-1.12,vQ.y);
    spec = mirror*(0.28+0.64*rim)*(0.94-0.33*vent-0.44*strip);
    spec += airCol(ray)*(0.39*crown+0.17*strip);
    col *= 0.48;
    shine = 0.72;
    power = 166.0;
  } else if (mat == 49.0 || mat == 56.0) {
    spec = outside(ray,0.075)*(0.037+0.17*rim);
    shine = 0.36;
    power = 104.0;
  } else if (mat == 55.0) {
    float weave=sin(vQ.x*364.0)*sin(241.0*(vQ.y+vQ.z));
    col *= 0.81+0.055*weave*(1.0-smoothstep(3.0,8.0,length(ap)));
    shine = 0.043;
    power = 18.0;
  } else if (mat == 54.0) {
    vec2 p = vQ.xz*mat2(16.0,-16.0,16.0,16.0);
    vec2 edge = abs(fract(p)-0.5);
    float tread = 1.0-smoothstep(0.075,0.18,min(edge.x,edge.y));
    col *= 0.71+0.33*tread*(1.0-smoothstep(4.0,10.0,length(ap)));
    shine = 0.10;
    power = 34.0;
  } else if (mat == 43.0) {
    shine = 0.29;
    power = 81.0;
  }
  vec3 q = toShadow(vP + n*0.058);
  float bound = shadowEdge(q);
  float s = 1.0;
  if(bound<0.98) {
    float shade = dot(ap,ap)<1024.0 ? shadow4(q) : shadow1(q);
    s = mix(shade,1.0,smoothstep(0.76,0.98,bound));
  }
  float light = max(0.0,dot(n,sunDir.xyz));
  if(mat==1.0)light=clamp((dot(n,sunDir.xyz)+0.32)/1.32,0.0,1.0);
  vec3 fill = fillLight(n);
  if (vOccupied > 0.5 && (mat == 41.0 || mat == 55.0 || mat == 54.0 || mat == 47.0)) {
    if (s > 0.0) s = min(s, pastBody(vP+n*0.008,0.008));
    if (mat == 54.0) {
      // The rubber floor sees the two boots separately.
      fill *= 1.0-0.84*min(1.0,blockedSky(vP,n,uShade[2])+blockedSky(vP,n,uShade[3]));
    } else if (mat == 47.0) {
      // The glove reaching down to pull the bar.
      fill *= 1.0-0.76*blockedSky(vP,n,uShade[5]);
    } else {
      fill *= pastLap(vP,n);
    }
  }
  if (vOccupied < -0.5 && abs(n.y) < 0.65 && (mat == 0.0 || (mat >= 19.0 && mat <= 21.0) || mat == 25.0 || mat == 28.0 || mat == 31.0 || mat == 33.0)) {
    vec2 foot = atWall(vP);
    float close = smoothstep(0.47, 0.89, foot.x);
    float edge = 1.0 - smoothstep(0.0, 0.24, foot.y);
    float slope = 1.0 - smoothstep(0.0, 1.03, foot.y);
    fill *= 1.0 - close*(0.46*edge + 0.27*slope);
  }
  vec3 h = normalize(v+sunDir.xyz);
  float glint = pow(max(0.0,dot(n,h)),power);
  vec3 c = col * (fill + sunCol.rgb * light*s) + spec;
  c += shine * (sunCol.rgb * s * glint + airCol(ray) * (0.04+0.36*rim));
  // Only the close glass is a transparent pass. Look through
  // both panes towards the interior, then on to the next ridge.
  float alpha = 1.0;
  if (mat == 48.0) {
    float pane = mix(0.56,0.84,rim);
    float within = mix(0.58,0.195,smoothstep(-0.2,0.3,vSide));
    within = min(0.94,within + 0.31*smoothstep(-1.66,-1.15,vQ.y) + 0.17*rim);
    alpha = mix(pane,within,vInside) * (1.0-vNear);
  }
  if (panel && screen) {
    float tint = vPaint.b < 0.12 ? 0.54 : 0.42;
    alpha = (mix(tint,0.16,vOccupied)+0.29*rim)*(1.0-vNear);
  }
  if (panel && mat != 48.0 && !screen) {
    // The rub rail and number stay in front of the tint. Let the
    // board under the bench show through as the car leaves.
    float tint = vInside*smoothstep(0.38,0.58,vSide);
    float plate = mat == 51.0 || mat == 53.0 ? 1.0 : 0.48;
    alpha = mix(1.0,plate,tint);
    alpha *= mix(1.0,0.34,veil)*(1.0-vNear);
  }
  o = vec4(finish(withFog(c,vP))*alpha,alpha);
}
