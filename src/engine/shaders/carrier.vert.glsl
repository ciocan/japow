layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aCol;
layout(location = 3) in vec4 iAt;
layout(location = 4) in vec4 iHow;
out vec3 vP;
out vec3 vN;
out vec3 vQ;
uniform vec4 uShade[6];
out float vSide;
flat out float vInside;
flat out float vAisle;
flat out float vOccupied;
flat out float vNear;
flat out vec4 vPaint;

void main() {
  vec3 p = aPos, n = aNorm;
  float pane = step(70.0,aCol.a);
  float mat = aCol.a-32.0*pane;
  if (mat == 35.0 || mat == 36.0) {
    float c = cos(iHow.w), s = sin(iHow.w);
    mat2 spin = mat2(c,s,-s,c);
    p.yz = spin*p.yz;
    n.yz = spin*n.yz;
    mat = mat == 35.0 ? 42.0 : 29.0;
  }
  if (mat == 37.0) {
    // Follow the rope with the jaws, leave the hanger vertical.
    float s = iAt.w, c = sqrt(max(1.0-s*s,0.0));
    mat2 incline = mat2(c,s,-s,c);
    p.yz = incline*p.yz;
    n.yz = incline*n.yz;
  }
  if (mat == 44.0 || mat == 45.0) {
    // The visor clears a larger arc than the safety bar.
    vec2 pivot = vec2(-2.84,0.184);
    float angle = (1.565/1.22)*iHow.w;
    float c = cos(angle), s = sin(angle);
    mat2 swing = mat2(c,s,-s,c);
    p.yz = pivot+swing*(p.yz-pivot);
    n.yz = swing*n.yz;
  }
  if (mat == 46.0 || mat == 47.0) {
    // The same swing as the hand in Game.sit.
    vec2 axle = vec2(-2.9,0.55);
    float ca = cos(iHow.w), sa = sin(iHow.w);
    mat2 swing = mat2(ca,sa,-sa,ca);
    p.yz = axle + swing*(p.yz-axle);
    n.yz = swing*n.yz;
  }
  float c = cos(iHow.x), s = sin(iHow.x);
  mat2 yaw = mat2(c,-s,s,c);
  if (mat >= 58.0) {
    // The pair of doors on the platform side comes off its seals
    // before sliding clear. The other pair stays closed.
    mat -= 10.0;
    float open = max(sign(aPos.x)*iHow.w,0.0);
    p.x += sign(p.x)*0.111*smoothstep(0.0,0.19,open);
    p.z += sign(p.z)*0.568*smoothstep(0.16,1.0,open);
  }
  vInside = 0.0;
  vAisle = 0.0;
  vSide = 0.0;
  if (mat >= 48.0) {
    vec3 hips = uShade[0].xyz - iAt.xyz;
    float gap = length(hips+vec3(0,2.38,0));
    vInside = max(iHow.y,1.0-smoothstep(1.7,2.7,gap));
    // The paint returns as we sit. Leave it clear of the board
    // while standing in the aisle or stepping off the platform.
    vAisle = vInside * smoothstep(0.66,1.0,gap);
    // Only the wall between the lens and the aisle can come away.
    vec2 side = p.xz * abs(p.xz);
    vec2 toward = eye.xz-iAt.xz;
    vSide = dot(yaw*side,toward)*inversesqrt(max(dot(side,side)*dot(toward,toward),0.0001));
  }
  // The drive wheel uses the measured radius. Chairs store the sine of the slope instead.
  p.xz = yaw * (p.xz*max(iAt.w,1.0));
  n.xz = yaw * n.xz;
  vP = iAt.xyz + p;
  vN = n;
  vPaint = vec4(aCol.rgb,mat+32.0*pane);
  vQ = aPos;
  if (mat == 44.0) vQ.y = p.y; // Height of the visor after it swings up.
  if (mat == 22.0) {
    // All the faces in a village mesh have four consecutive corners.
    int i = gl_VertexID & 3;
    vQ.xy = aCol.xy * vec2(i == 1 || i == 2 ? 1.0 : -1.0, i < 2 ? -1.0 : 1.0);
  }
  vOccupied = iHow.y;
  vNear = smoothstep(0.0,1.0,iHow.z);
#ifdef SHADOW_PASS
  gl_Position = light * vec4(vP, 1.0);
#else
  gl_Position = view * vec4(vP, 1.0);
#endif
}
