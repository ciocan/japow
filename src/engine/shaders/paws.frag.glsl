in vec3 vP;
uniform vec4 uRider;
uniform float uLips[5];
in vec3 vPrint; // across, metres along the line, strength (negative for the finish)
out vec4 o;

// One pad and two pairs of toes. Leave a small ridge on the uphill side.
float paw(vec2 d) {
  d.x = abs(d.x);
  float heel = length((d - vec2(0.034, -0.084)) * vec2(0.9, 1.12)) - 0.088;
  float fore = length((d - vec2(0.052, 0.116)) * vec2(1.13, 0.86)) - 0.054;
  float side = length((d - vec2(0.147, 0.038)) * vec2(1.1, 0.92)) - 0.053;
  return min(heel, min(fore, side));
}

void main() {
  float edge = abs(vPrint.x);
  float s = vPrint.y;
  vec3 ink;
  float a;
  if (vPrint.z < 0.0) {
    float alternating = mod(floor(s) + step(0.0, vPrint.x), 2.0);
    ink = mix(vec3(0.027,0.063,0.145), vec3(2.2,2.1,1.95), alternating);
    ink = mix(ink, vec3(2.4,0.77,0.045), smoothstep(0.68,0.75,edge));
    a = 0.83 * (1.0 - smoothstep(0.89,1.0,edge));
  } else {
    float stepNo = s / 1.45;
    float left = mod(floor(stepNo), 2.0) - 0.5;
    vec2 d = vec2(vPrint.x * 0.55 - left * 0.18, (fract(stepNo) - 0.5) * 1.45);
    float aa = clamp(fwidth(s) * 0.36, 0.007, 0.075);
    float shape = paw(d * 1.07);
    float inside = 1.0 - smoothstep(-aa,aa,shape);
    float rim = 1.0 - smoothstep(0.017-aa,0.017+aa,shape);
    float groove = 1.0 - smoothstep(0.08,0.97,edge);
    float core = 1.0 - smoothstep(0.09,0.46,edge);
    ink = mix(vec3(0.046,0.12,0.37),vec3(2.30,0.75,0.055),core);
    ink = mix(ink,vec3(2.4,2.1,1.6),rim);
    float lip = smoothstep(-0.049,0.0,shape);
    ink = mix(ink, mix(vec3(0.99,0.205,0.015), vec3(0.59,0.116,0.014),lip),inside);
    a = mix(0.49 * groove,0.97,rim);
    // Two gold arrows at the point where the paws leave the snow.
    float ahead = uLips[0] - s;
    for (int i = 1; i < 5; i++) {
      float d = uLips[i] - s;
      if (abs(d) < abs(ahead)) ahead = d;
    }
    a *= smoothstep(1.95, 2.45, abs(ahead));
    float line = ahead - edge * 0.64;
    float arrow = min(abs(line - 0.28), abs(line - 1.18));
    float band = max(arrow - 0.25, edge - 0.86);
    float mark = 1.0 - smoothstep(0.06 - aa, 0.06 + aa, band);
    vec3 paint = mix(vec3(2.35,1.04,0.014), vec3(0.027,0.063,0.145), smoothstep(-0.06-aa, -0.06+aa, band));
    ink = mix(ink,paint,mark);
    a = mix(a,0.96,mark);
    // Let the tracks disappear under the board, clear of the thumb rings.
    float start = mix(0.24,0.10,smoothstep(0.6,1.9,camU.w));
    a *= smoothstep(start,start + 0.19,gl_FragCoord.y / uSize.y);
    a *= smoothstep(0.50,0.98,length(vP.xz - uRider.xz));
  }
  a *= abs(vPrint.z);
  o = vec4(finish(withFog(ink, vP)) * a, a);
}
