layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aHow;    // piece, open sky, looseness or distance from the edge, side or face
layout(location = 3) in vec3 aBone;
layout(location = 4) in vec2 aWeight;
#ifdef OTHER
// One instance has 66 bone rows followed by the two jacket colours and wind speed.
uniform vec4 uBones[68 * OTHER];
#ifndef DEPTH
out vec3 vJacket[2];
#endif
#else
uniform vec4 uBones[66];
uniform vec4 uSelf[3];
#endif
out vec3 vP; out vec3 vN; out vec3 vQ; out vec3 vM; out vec4 vH; out float vBend;

vec3 carry(int b, vec4 p) { return vec3(dot(uBones[b], p), dot(uBones[b + 1], p), dot(uBones[b + 2], p)); }

void main() {
  ivec3 b = ivec3(aBone + 0.5) * 3;
  vec3 w = vec3(aWeight, 1.0 - aWeight.x - aWeight.y);
  vec4 p = vec4(aPos, 1.0), n = vec4(aNorm, 0.0);
  // Loose cloth ripples in the wind of riding, in waves that run back along it.
#ifdef OTHER
  int start = gl_InstanceID * 68;
  b += ivec3(start);
  float wind = uBones[start + 67].w;
#ifndef DEPTH
  vJacket[0] = uBones[start + 66].xyz;
  vJacket[1] = uBones[start + 67].xyz;
#endif
#else
  float wind = misc.y;
#endif
  float gust = aHow.z * smoothstep(3.0, 26.0, wind);
  if (gust > 0.0 && aHow.x < 1.5) {
    float t = eye.w;
    float wave = sin(aPos.y * 34.0 + aPos.x * 21.0 + t * 31.0) * 0.6 + sin(aPos.y * 19.0 - aPos.z * 27.0 + t * 47.0 + 1.3) * 0.4;
    p.xyz += aNorm * gust * wave * 0.0075;
    n.xyz += vec3(cos(aPos.x * 21.0 + aPos.y * 34.0 + t * 31.0), cos(aPos.y * 34.0 + aPos.x * 21.0 + t * 31.0), 0.0) * gust * 0.14;
  }
  // The pants narrow where they go up under the jacket, so a raised thigh does not push through it.
  if (aHow.x > 0.5 && aHow.x < 1.5) p.xyz -= aNorm * 0.050 * smoothstep(0.64, 0.80, aPos.y);
  // And the skirt of the jacket stands off them.
  if (aHow.x < 0.5 && abs(aPos.x) < 0.24) p.xyz += aNorm * 0.012 * (1.0 - smoothstep(0.76, 0.90, aPos.y));
  vec3 n0 = carry(b.x, n), n1 = carry(b.y, n);
  vP = carry(b.x, p) * w.x + carry(b.y, p) * w.y + carry(b.z, p) * w.z;
  vN = n0 * w.x + n1 * w.y + carry(b.z, n) * w.z;
  // Where a joint is bent, the cloth between its two bones bunches up.
  vBend = min(4.0 * w.x * w.y, 1.0) * clamp(length(uBones[b.x].xyz - uBones[b.y].xyz) + length(uBones[b.x + 1].xyz - uBones[b.y + 1].xyz) - 0.3, 0.0, 1.6);
  vQ = aPos; vM = aNorm; vH = aHow;
#if !defined(DEPTH)
  // Paint the boot from its centre, including when both feet sit aft.
  if (aHow.x == 4.0) vQ.x -= aHow.w - step(0.5, aHow.w);
  // Paint, wear and snow belong to the same face whichever boot leads.
  if (aHow.x == 5.0 && aHow.w >= 4.0) {
    vQ.xz = -vQ.xz;
    vM.xz = -vM.xz;
    vH.w -= 4.0;
  }
  gl_Position = view * vec4(vP, 1.0);
#elif defined(OTHER)
  gl_Position = light * vec4(vP, 1.0);
#else
  vec4 q = vec4(vP, 1.0);
  gl_Position = vec4(vec3(dot(uSelf[0], q), dot(uSelf[1], q), dot(uSelf[2], q)) * 2.0 - 1.0, 1.0);
#endif
}
