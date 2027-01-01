// The header gives the count. Pairs hold a point and power, then
// the direction of the beam and the height above the snow.
uniform vec4 uSource[25];
out vec2 vLamp;

vec2 inBeam(vec3 p) {
  vec2 power = vec2(0.0);
  int end = int(uSource[0].x)*2;
  if (end == 0) return power;
  vec3 ray = p-eye.xyz;
  ray *= inversesqrt(max(dot(ray,ray),0.0001));
  for (int i=1;i<25;i+=2) {
    if (i > end) break;
    vec4 bulb = uSource[i], axis = uSource[i+1];
    vec3 toLamp = bulb.xyz-p;
    float rr = dot(toLamp,toLamp);
    vec3 dir = toLamp * inversesqrt(max(rr,0.001));
    float face = -dot(dir,axis.xyz);
    float into = max(0.0,dot(dir,ray));
    float phase = 0.62+1.17*into*into*into;
    float hh = axis.w*axis.w;
    float energy = min(1.45,hh/(0.18*hh+0.82*rr));
    if (bulb.w < 0.0) {
      // The top edge of the hood cuts the beam off above the lamp.
      float across = dot(toLamp.xz*toLamp.xz,vec2(0.36,1.0));
      float cone = smoothstep(0.08,0.91,face)*smoothstep(-0.15,0.25,dir.y);
      power.y -= phase*bulb.w*energy*cone*(1.0-smoothstep(230.0,570.0,across));
    } else {
      // A window faces outwards. Paper lanterns face every way.
      float pane = dot(axis.xyz,axis.xyz) > 0.0 ? smoothstep(0.0,0.55,face) : 1.0;
      power.x += phase*bulb.w*energy*pane*(1.0-smoothstep(81.0,210.0,rr));
    }
  }
  return min(power,vec2(1.66))*sunDir.w;
}
