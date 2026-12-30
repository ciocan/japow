in vec3 vP;
in vec3 vN;
in vec3 vQ;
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
void main() {
  vec3 v = normalize(eye.xyz-vP);
  vec3 n = normalize(vN);
  if (dot(n,v) < 0.0) n = -n;
  float facing = max(0.0,dot(n,v));
  float rim = pow(max(1.0-facing,0.0),4.0);
  float mat = vPaint.a;
  vec3 col = vPaint.rgb;
  vec3 ray = reflect(-v,n);
  float shine = mat == 5.0 ? 0.45 : 0.035;
  float power = 35.0;
  vec3 spec = vec3(0.0);
  if (mat == 40.0) {
    vec3 sky = outside(ray,0.135);
    spec = sky * (0.33 + 0.43 * rim) * col;
    col *= 0.53;
    shine = 0.68;
    power = 72.0;
  } else if (mat == 41.0) {
    // Foam darkens where the passenger meets the bench.
    float fold = 1.0 - smoothstep(0.0,0.10,abs(vQ.z-0.412));
    col *= 1.0 - 0.25*fold;
    shine = 0.055;
    power = 16.0;
  } else if (mat == 42.0) {
    shine = 0.025;
    power = 14.0;
  } else if (mat == 43.0) {
    shine = 0.29;
    power = 81.0;
  }
  vec3 q = toShadow(vP + n*0.058);
  float s = shadowEdge(q) < 0.98 ? shadow1(q) : 1.0;
  float light = max(0.0,dot(n,sunDir.xyz));
  vec3 fill = fillLight(n);
  vec3 h = normalize(v+sunDir.xyz);
  float glint = pow(max(0.0,dot(n,h)),power);
  vec3 c = col * (fill + sunCol.rgb * light*s) + spec;
  c += shine * (sunCol.rgb * s * glint + airCol(ray) * (0.04+0.36*rim));
  o = vec4(finish(withFog(c,vP)),1.0);
}
