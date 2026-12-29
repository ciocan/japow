layout(location = 0) in vec3 aGrid;  // 0..1 across and down, 1 on the skirt that hides the seams
layout(location = 1) in vec3 iTile;  // corner and size
out vec3 vP;
void main() {
  // The last squares reach past the map, so they are folded back to its edge.
  vec2 w = min(iTile.xy + aGrid.xy * iTile.z, uMap.xy + (uCount - 1.0) * uMap.z);
  vP = vec3(w.x - org.x, tall(w) - org.y - aGrid.z * iTile.z * 0.05, w.y - org.z);
  gl_Position = view * vec4(vP, 1.0);
}
