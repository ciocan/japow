layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;    // colour, material
layout(location = 3) in vec4 iAt;     // position, scale
layout(location = 4) in vec4 iHow;    // yaw, glow, shake, seed
uniform float uFar;
uniform float uFlap;
uniform float uTilt;     // 1 when iHow.z is a slope to lie along instead of a shake
out vec3 vP; out vec3 vN; out vec3 vC; out vec3 vQ; flat out float vMat; out vec4 vI;
void main() {
  vec3 p = aPos;
  float t = eye.w;
  if (aCol.w == 3.0) {
    if (uFlap > 0.0) {
      // A few beats, then a glide. The tips follow the arms, so the wing bends.
      float go = smoothstep(-0.3, 0.3, sin(t * 3.0 + iHow.w * 30.0) + iHow.z), out1 = max(abs(p.x) - 0.10, 0.0);
      float beat = sin(t * 34.0 + iHow.w * 60.0 - out1 * 5.0) * go;
      p.y += out1 * (0.22 + beat * 1.15);
      p.x *= 1.0 - 0.18 * abs(beat) * smoothstep(0.1, 0.4, abs(p.x));
    } else {
      p.z += sin(t * 5.0 + p.y * 4.0 + p.x * 3.0 + iHow.w * 20.0) * 0.07;
    }
  }
  p.y += p.z * iHow.z * uTilt;
  float sway = (1.0 - uTilt) * iHow.z * sin(t * 30.0 + iHow.w * 9.0) * 0.045 + (1.0 - uTilt) * sin(t * 1.3 + iHow.w * 30.0) * 0.004;
  p.x += sway * max(p.y - 0.6, 0.0) * (1.0 - uFlap);
  float c = cos(iHow.x), s = sin(iHow.x);
  float grow = iAt.w * smoothstep(uFar, uFar * 0.86, length(iAt.xyz - eye.xyz));
  vQ = p;
  p *= grow;
  vP = iAt.xyz + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
  vN = vec3(aNorm.x * c + aNorm.z * s, aNorm.y, aNorm.z * c - aNorm.x * s);
  vC = aCol.rgb; vMat = aCol.w;
  vI = vec4(iHow.y, iHow.w, iHow.z, aPos.y + uFlap * 2.0);
  gl_Position = PROJECTION * vec4(vP, 1.0);
}
