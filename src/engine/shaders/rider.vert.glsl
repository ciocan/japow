layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aHow;    // piece, open sky, looseness or distance from the edge, side or face
layout(location = 3) in vec3 aBone;
layout(location = 4) in vec2 aWeight;
#ifdef OTHER
// One instance has 66 bone rows followed by the two jacket colours, opacity and wind speed.
uniform vec4 uBones[68 * OTHER];
#ifndef DEPTH
out vec3 vJacket[2];
flat out float vOpacity;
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
  vOpacity = uBones[start + 66].w;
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
  if (aHow.x > 0.5 && aHow.x < 1.5) p.xyz -= aNorm * 0.015 * smoothstep(0.72, 0.835, aPos.y);
  // And the skirt of the jacket stands off them.
  if (aHow.x < 0.5) p.xyz += aNorm * 0.012 * (1.0 - smoothstep(0.76, 0.90, aPos.y));
  vec3 p0 = carry(b.x, p), p1 = carry(b.y, p);
  vec3 n0 = carry(b.x, n), n1 = carry(b.y, n);
  vP = p0 * w.x + p1 * w.y + carry(b.z, p) * w.z;
  vN = n0 * w.x + n1 * w.y + carry(b.z, n) * w.z;
#ifndef OTHER
  // Only the two elbows need the extra volume. Use the same two-bone
  // dual quaternion blend on the close rider and on the shadow.
  if ((aBone.x == 3.0 || aBone.x == 5.0) && w.x * w.y > 0.0) {
    // Bone rows become columns here. Turn the upper arm onto the forearm.
    mat3 upper = mat3(uBones[b.x].xyz, uBones[b.x + 1].xyz, uBones[b.x + 2].xyz);
    mat3 fore = mat3(uBones[b.y].xyz, uBones[b.y + 1].xyz, uBones[b.y + 2].xyz);
    mat3 r = transpose(fore) * upper;
    float c = 0.5 * sqrt(max(0.0, 1.0 + r[0].x + r[1].y + r[2].z));
    if (c > 0.001) {
      vec3 axis = vec3(r[1].z - r[2].y, r[2].x - r[0].z, r[0].y - r[1].x) / (4.0 * c);
      // Let the inside fold against the middle of the thigh during a grab.
      vec3 thigh = carry(b.x + 12, vec4(sign(aPos.x) * 0.166, 0.664, 0.079, 1.0));
      float room = smoothstep(0.10, 0.15, distance(vP, thigh));
      float scale = room * w.x * w.y / (1.0 - 2.0 * w.x * w.y * (1.0 - c));
      float along = (w.x - w.y) * (1.0 - c);
      vP += scale * (cross(p1 - p0, axis) - (p1 - p0) * along);
      vN += scale * (cross(n1 - n0, axis) - (n1 - n0) * along);
    }
  }
#endif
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
