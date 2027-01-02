layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;    // colour, material
layout(location = 3) in vec4 iAt;     // position, scale
layout(location = 4) in vec4 iHow;    // yaw, glow, shake, seed
layout(location = 5) in vec4 aEnd;     // position and range at the change of model
layout(location = 6) in vec3 aEndNorm;
layout(location = 7) in vec3 aEndCol;
uniform vec4 uShade[6];
uniform float uFar;
uniform float uFlap;
uniform float uTilt;     // 1 when iHow.z is a slope to lie along instead of a shake
out vec3 vP; out vec3 vN; out vec3 vC; out vec3 vQ; flat out float vMat; out vec4 vI;
mat2 rotateWing(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, s, -s, c);
}
void main() {
  vec3 p = aPos, n = aNorm;
  vC = aCol.rgb;
  float range = length(iAt.xyz - eye.xyz);
  // Only the two close trees have an end position. Elsewhere
  // WebGL supplies (0, 0, 0, 1) for the disabled attribute.
  float slide = 0.0;
  if (aEnd.w > 1.0) {
    float edge = aEnd.w * (camF.w > 0.0 ? camF.w : 1.0);
    slide = smoothstep(0.54 * edge, 0.997 * edge, range);
    p = mix(p, aEnd.xyz, slide);
    n = mix(n, aEndNorm, slide);
    vC = mix(vC, aEndCol, slide);
  }
  float height = p.y;
  float t = eye.w;
  if (aCol.w == 3.0) {
    if (uFlap > 0.0) {
      // Pitch the leading edge, then fold at the wrist and shoulder.
      // On the upstroke the long feathers trail behind the arm.
      float go = smoothstep(-0.3, 0.3, sin(t * 3.0 + iHow.w * 30.0) + iHow.z);
      float beat = t * 34.0 + iHow.w * 60.0;
      float arm = 0.23 + 0.82 * sin(beat) * go;
      float hand = 0.06 + sin(beat - 0.72) * go;
      float side = sign(p.x);
      mat2 pitch = rotateWing(-0.44 + 0.15 * cos(beat) * go);
      vec2 joint = vec2(0.062, -0.060);
      p.yz = joint + pitch * (p.yz - joint);
      n.yz = pitch * n.yz;
      if (abs(p.x) > 0.195) {
        vec2 wrist = vec2(side * 0.225, 0.072);
        mat2 fold = rotateWing(side * (hand - arm) * smoothstep(0.195, 0.25, abs(p.x)));
        p.xy = wrist + fold * (p.xy - wrist);
        n.xy = fold * n.xy;
      }
      vec2 shoulder = vec2(side * 0.105, 0.062);
      mat2 stroke = rotateWing(side * arm);
      p.xy = shoulder + stroke * (p.xy - shoulder);
      n.xy = stroke * n.xy;
      // Negative shake folds the wings along the tail as a bird lands.
      if (iHow.z < 0.0) {
        float reach = abs(aPos.x) - 0.105;
        vec3 tucked = vec3(side * (0.105 + 0.14 * reach), aPos.y - 0.09 * reach,
                          -0.060 + 0.90 * reach + 0.52 * (aPos.z + 0.060));
        p = mix(p, tucked, -iHow.z);
        n = normalize(mix(n, vec3(-side * aNorm.z, aNorm.y, side * aNorm.x), -iHow.z));
      }
    } else {
      // Fix the hem to the bamboo and let the gust reach the tip.
      float loose = smoothstep(0.01, 0.77, p.x);
      float gust = t*5.0 + p.y*3.1 - p.x*5.2 + iHow.w*20.0;
      p.z += loose * sin(gust) * 0.088;
      n.xy += loose * cos(gust) * vec2(0.46,-0.27);
    }
  } else if (aCol.w == 12.0) {
    // All corners of one fold share the same gust.
    float hang = aCol.x;
    float gust = t*4.3 + iHow.w*20.0 + floor(p.x/0.931)*0.68 - hang*1.1;
    float rise = 0.27*sin(gust);
    p.xz += vec2(0.048*cos(gust), 0.47*rise)*hang;
    p.y += 0.24 * hang * rise*rise;
    n.y += rise;
    vC = vec3(0.86, 0.89, 0.94);
  }
  float c = cos(iHow.x), s = sin(iHow.x);
  if (aCol.w == 4.0 || aCol.w == 6.0) {
    // The survey sets the height. Vary the spread and bow of the
    // crown within that height, keeping the trunk planted.
    float bow = max(p.y - 0.4, 0.0);
    vec2 spread = vec2(1.0) + vec2(c,s)*0.095;
    p.xz = p.xz*spread + vec2(s,c) * (bow*bow*0.0038);
    n.xz /= spread;
    if (aCol.w == 4.0) {
      p.y += dot(p.xz,vec2(c,s))*0.09;
      vC.x += 0.12 * s;
    }
  }
  if (aCol.w == 14.0) {
    // Present the round face of each upright to the eye. Shadow casters
    // use the sun instead. The canes are vertical on a sloping fence.
    vec2 d = eye.xz-iAt.xz;
    vec2 face = iHow.w < 0.0 ? sunDir.xz : d - vec2(s,c)*aPos.z;
    vec2 front = vec2(c*face.x-s*face.y, s*face.x+c*face.y);
    front = dot(front,front) > 0.000001 ? normalize(front) : vec2(1.0,0.0);
    float radius = 0.045 + 0.011*aCol.z;
    // Vary the load on each tip. Round the cap away from an eye
    // above it, including as the rider looks down on it in the air.
    float show = aPos.y > 0.0 ? 1.0 : 0.0;
    float angle = (iAt.x + org.x)*0.85 + (iAt.z+org.z)*0.173 + aPos.z*17.0;
    float load = 0.011*sin(angle);
    float above = iHow.w < 0.0 ? sunDir.y : clamp((eye.y-iAt.y-aPos.y)/max(0.01,length(face)),0.0,1.0);
    float depth = radius*n.z * (1.0-show*smoothstep(0.08,0.65,above)*1.59);
    p.xz = vec2(0.0,aPos.z) + vec2(front.y,-front.x)*p.x + front*depth;
    p.y += load*show;
    vC.z += 0.23*sin(angle*0.63);
    n = vec3(front.x,0.0,front.y);
  }
  bool machine = aCol.w >= 31.0 && aCol.w <= 39.0;
  if (machine) {
    // Roll on the bank, then turn downhill. The windscreen and the
    // tracks stay square to one another on both the draw and shadow passes.
    vec3 right = normalize(vec3(1.0,iHow.w,0.0));
    vec3 up = normalize(vec3(-iHow.w,1.0,-iHow.z));
    mat3 ground = mat3(right,up,cross(right,up));
    p = ground*p;
    n = ground*n;
  } else p.y += aPos.z * iHow.z * uTilt;
  // Use the same wind phase when a survey tree joins the ride.
  float seed = aCol.w == 4.0 || aCol.w == 6.0 ? fract(iHow.x) : iHow.w;
  float sway = (1.0 - uTilt) * iHow.z * sin(t * 30.0 + seed * 9.0) * 0.045;
  if (aCol.w == 4.0 || aCol.w == 6.0) sway += sin(t * 1.3 + seed * 30.0) * 0.004;
  p.x += sway * max(p.y - 0.6, 0.0) * (1.0 - uFlap);
  float grow = iAt.w * (1.0 - smoothstep(uFar * 0.86, uFar, range));
  vQ = uFlap > 0.0 || machine ? aPos : p;
  p *= grow;
  vP = iAt.xyz + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  vN = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
  if (iHow.w < -2.0) {
    // Splay branches along the eaves. Negative codes below -2 only
    // occur on a tree beside a farmhouse. Leave its root planted.
    float code = -iHow.w-2.0;
    float angle = floor(code)*(6.28318530718/512.0);
    float room = fract(code)*8.0-2.0;
    vec2 away = vec2(cos(angle),sin(angle));
    float face = room+dot(vP.xz-iAt.xz,away);
    float amount = smoothstep(0.0,0.84,vP.y-iAt.y);
    vP.xz += away*(max(0.0,0.5*(sqrt(face*face+0.026)-face))*amount);
  }
  // Give at the tips where a low bough brushes the rider's shoulder.
  if (aCol.w == 4.0 && range < 14.0) {
    vec3 reach = vP - uShade[1].xyz;
    vec2 back = iAt.xz - vP.xz;
    float part = (1.0-smoothstep(0.12,1.34,dot(reach,reach))) * smoothstep(0.03,0.65,dot(back,back));
    part *= 1.0 - smoothstep(12.0, 14.0, range);
    vP.xz += back * (part * 0.26);
    vP.y += part * 0.55;
    vN.y += 0.49 * part;
  }
  vMat = aCol.w;
  vI = vec4(iHow.y, seed, slide, height + uFlap * 2.0);
  gl_Position = PROJECTION * vec4(vP, 1.0);
}
