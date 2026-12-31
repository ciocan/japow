#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
layout(std140) uniform Frame {
  mat4 view;
  mat4 light;
  vec4 eye;       // xyz, time
  vec4 sunDir;    // xyz, night
  vec4 sunCol;    // rgb, cloud
  vec4 zenith;    // rgb, snowfall
  vec4 horizon;   // rgb, fog
  vec4 camR;      // xyz, tan of half the vertical field of view
  vec4 camU;      // xyz, aspect
  vec4 camF;      // xyz, detail scale
  vec4 org;       // xyz, distance ridden
  vec4 patchAt;   // lattice offset u, s; z of the first row; first column
  vec4 hole;      // u0, u1, z0, z1
  vec4 misc;      // lens snow, speed, lean, fox trust
  // Inverse plan view and planes of the waist and ends. Last three
  // w values are pressure, softness and which end leads.
  vec4 deck[4];
  vec4 dye;       // start of a rail in xz, then the unit vector across it
  vec4 groundLight;    // light from the snow around the rider, then open sky
  vec4 groundPlane;     // normal of the same patch, then sun visibility
  vec4 poolLight[2];   // light reaching the rider from lanterns and floodlights
};

// Compare four depths before interpolating their visibility. Filtering
// the depths themselves would let light through at the edge of a shadow.
#ifdef MANUAL_DEPTH
#define ShadowMap sampler2D
float visibility(ShadowMap map, vec3 point) {
  ivec2 size = textureSize(map, 0);
  vec2 p = point.xy * vec2(size) - 0.5;
  ivec2 a = ivec2(floor(p)), b = clamp(a + 1, ivec2(0), size - 1);
  a = clamp(a, ivec2(0), size - 1);
  vec2 w = fract(p);
  vec4 d = vec4(texelFetch(map, a, 0).r, texelFetch(map, ivec2(b.x, a.y), 0).r,
                texelFetch(map, ivec2(a.x, b.y), 0).r, texelFetch(map, b, 0).r);
  vec4 lit = step(vec4(point.z), d);
  return mix(mix(lit.x, lit.y, w.x), mix(lit.z, lit.w, w.x), w.y);
}
#else
#define ShadowMap sampler2DShadow
#define visibility texture
#endif
