layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;    // colour, material
layout(location = 3) in vec4 iAt;     // position, scale
layout(location = 4) in vec4 iHow;    // yaw, glow, shake, seed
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
    } else {
      p.z += sin(t * 5.0 + p.y * 4.0 + p.x * 3.0 + iHow.w * 20.0) * 0.07;
    }
  }
  p.y += p.z * iHow.z * uTilt;
  float sway = (1.0 - uTilt) * iHow.z * sin(t * 30.0 + iHow.w * 9.0) * 0.045 + (1.0 - uTilt) * sin(t * 1.3 + iHow.w * 30.0) * 0.004;
  p.x += sway * max(p.y - 0.6, 0.0) * (1.0 - uFlap);
  float c = cos(iHow.x), s = sin(iHow.x);
  float grow = iAt.w * (1.0 - smoothstep(uFar * 0.86, uFar, length(iAt.xyz - eye.xyz)));
  vQ = uFlap > 0.0 ? aPos : p;
  p *= grow;
  vP = iAt.xyz + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  vN = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
  vC = aCol.rgb; vMat = aCol.w;
  vI = vec4(iHow.y, iHow.w, iHow.z, aPos.y + uFlap * 2.0);
  gl_Position = PROJECTION * vec4(vP, 1.0);
}
