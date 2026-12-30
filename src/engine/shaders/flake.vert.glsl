uniform vec3 uCam;       // the camera's place within one box, 0..1
uniform vec3 uRush;      // how far air moves past the lens in one exposure
out vec2 vQ; out float vA;
const vec3 BOX = vec3(18.0, 12.0, 18.0);
void main() {
  float id = float(gl_InstanceID);
  vec3 h = fract(vec3(id * 0.61803, id * 0.75488, id * 0.56984) + 0.13);
  float k = fract(id * 0.3719);
  vec3 p = (fract(h - uCam + vec3(sin(eye.w * 0.7 + k * 30.0) * 0.012, 0.0, 0.0)) - 0.5) * BOX;
  vec3 at = eye.xyz + p;
  vec4 a = view * vec4(at - uRush * 0.5, 1.0), b = view * vec4(at + uRush * 0.5, 1.0);
  vec2 q = corner();
  vQ = q;
  float size = 0.007 + 0.010 * k;
  float depth = min(a.w, b.w);
  // The near fade is fully transparent here. Skip the streak and its fragments.
  if (depth <= 0.7) {
    vLamp = vec2(0.0);
    vA = 0.0;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 dir = b.xy / max(b.w, 0.01) - a.xy / max(a.w, 0.01);
  dir.x *= camU.w;
  float l = length(dir);
  dir = l > 0.0001 ? dir / l : vec2(1.0, 0.0);
  vec4 c = q.x > 0.0 ? b : a;
  vec2 off = (dir * q.x + vec2(-dir.y, dir.x) * q.y) * size / camR.w;
  c.xy += vec2(off.x / camU.w, off.y);
  vec3 e = abs(p) / (BOX * 0.5);
  vA = (1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)))) * smoothstep(0.7, 2.0, depth) * mix(1.0, 0.35, clamp(l * 5.0, 0.0, 1.0));
  vLamp = inBeam(at);
  gl_Position = c;
}
