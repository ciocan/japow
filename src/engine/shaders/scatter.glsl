in vec2 vLamp;
vec3 scattered() {
  return vLamp.x*vec3(0.58,0.235,0.061)+vLamp.y*vec3(1.55,1.48,1.32);
}
