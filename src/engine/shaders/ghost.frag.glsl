// The same board and clothes, in ice blue. Let the prints and the fox
// show through the middle and catch light along the edge.
in vec3 vP;
in vec3 vN;
in vec4 vH;
uniform float uFade;
out vec4 colour;

void main() {
  vec3 n = normalize(vN);
  float edge = 1.0 - abs(dot(n, normalize(eye.xyz - vP)));
  float rim = edge * edge;
  float sky = clamp(n.y * 0.4 + 0.5, 0.0, 1.0);
  vec3 tint = mix(vec3(0.015, 0.11, 0.38), vec3(0.055, 0.57, 0.81), sky);
  if (vH.x >= 0.5 && vH.x < 1.5) tint *= 0.76;
  if (vH.x >= 3.0) tint *= 0.52;
  tint = mix(tint, vec3(0.85, 0.99, 1.0), rim);
  float alpha = uFade * (0.35 + 0.39 * rim);
  colour = vec4(tint * alpha, alpha);
}
