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
    float d = length(ap-ab*t);
    if (vOccupied < 0.5) {
      vec3 knees = uShade[4].xyz-eye.xyz;
      d = min(d, length(ap-knees*clamp(dot(ap,knees)/max(dot(knees,knees),0.001),0.0,1.0)));
    }
    float cover = vOccupied > 0.5 ? (1.0-smoothstep(0.17,0.42,d)) * (1.0-smoothstep(0.91,0.99,t))
                                 : (1.0-smoothstep(0.46,0.67,d)) * (1.0-smoothstep(0.85,0.98,t));
    if (max(vNear,0.86*cover) > fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715))))) discard;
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
  if (mat == 40.0 || mat == 46.0 || mat == 51.0) {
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
  float s = shadowEdge(q) < 0.98 ? shadow1(q) : 1.0;
  float light = max(0.0,dot(n,sunDir.xyz));
  vec3 fill = fillLight(n);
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
