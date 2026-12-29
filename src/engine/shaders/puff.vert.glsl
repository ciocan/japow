layout(location = 0) in vec4 iAt;     // position, radius
layout(location = 1) in vec4 iHow;    // age 0..1, seed, kind, unused
layout(location = 2) in vec3 iPast;   // how it moves past the lens, metres a second
out vec2 vQ; out vec3 vP; out vec2 vUv; flat out vec4 vI;
const float SHUTTER = 0.011;          // seconds, a ninetieth of a second
void main() {
  vec2 q = corner();
  float kind = iHow.z;
  bool grain = kind > 0.5 && kind < 1.5, spark = kind > 1.5 && kind < 2.5, fan = kind > 2.5;
  // Everything but a spark is drawn out along its path while the shutter is open.
  vec2 way = vec2(dot(iPast, camR.xyz), dot(iPast, camU.xyz)) * SHUTTER;
  float run = spark ? 0.0 : length(way);
  float a = iHow.y * 6.283 + iHow.x * (iHow.y - 0.5) * 2.0;
  vec2 x = run > iAt.w * 0.25 ? way / run : vec2(cos(a), sin(a));
  if (spark) x = vec2(1.0, 0.0);
  vec2 y = vec2(-x.y, x.x);
  float size = iAt.w * (grain || spark ? 1.0 : 1.35), big = size + run * (fan ? 1.6 : 0.5);
  vec2 r = x * q.x * big + y * q.y * size;
  vP = iAt.xyz + camR.xyz * r.x + camU.xyz * r.y;
  vQ = q; vUv = vec2(q.x * big, q.y * size) / max(size, 0.001);
  // A grain that blurs over ten times its size is a tenth as bright.
  vI = vec4(iHow.xyz, grain ? clamp(2.2 * size / big, 0.12, 1.0) : 1.0);
  gl_Position = view * vec4(vP, 1.0);
}
