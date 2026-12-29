// Draws a real mountain: the country around it, the ground in squares that are finer close to the camera, and the
// trees beyond the few that the module looks after.

import { town } from './houses'
import { seats, still } from './lift'
import { type Game, INST, U } from './module'
import { Scenery } from './scenery'
import { resortModule, Workspace } from './resort-module'
import type { Shape } from './shape'
import { country, square, summit, textures } from './land'
import { survey } from './survey'
import { SECTORS } from './layout.gen'
import type { Resort } from './resort'
import type { Renderer } from './render'
import * as S from './shaders'

const MAP = `
uniform highp usampler2D uHeight;  // centimetres
uniform highp isampler2D uAcross;  // centimetres from the middle of the nearest piste
uniform sampler2D uSlope;    // the normal's x and z
uniform sampler2D uCover;    // how pressed, sun, sky, road
uniform vec4 uMap;           // the corner of the map, its step, how far trees are drawn
uniform vec2 uCount;
uniform vec3 uLean;          // the plane under the heights: at the first point, and its rise for each point east and south
float curve(float a, float b, float c, float d, float t) {
  return b + 0.5 * t * (c - a + t * (2.0 * a - 5.0 * b + 4.0 * c - d + t * (3.0 * (b - c) + d - a)));
}
float high(ivec2 c) { return float(texelFetch(uHeight, c, 0).r) * 0.01 + uLean.x + dot(uLean.yz, vec2(c)); }
float aside(ivec2 c) { return float(texelFetch(uAcross, c, 0).r) * 0.01; }
float row(ivec2 c, float t) {
  return curve(high(c + ivec2(-1, 0)), high(c), high(c + ivec2(1, 0)), high(c + ivec2(2, 0)), t);
}
// The same curve that the rider stands on.
float tall(vec2 w) {
  vec2 f = clamp((w - uMap.xy) / uMap.z, vec2(1.0), uCount - 2.001);
  ivec2 c = ivec2(f);
  f -= vec2(c);
  return curve(row(c + ivec2(0, -1), f.x), row(c, f.x), row(c + ivec2(0, 1), f.x), row(c + ivec2(0, 2), f.x), f.y);
}
`

/** Ploughed asphalt, grey with salt and with snow left between the wheels. */
const ROAD = `
vec3 paved(vec3 col, vec3 p, vec3 n, float sun, float road) {
  if (road <= 0.0) return col;
  float grain = texture(uVapour, (p.xz + org.xz) * 0.09).r;
  float bare = smoothstep(0.25, 0.60, road + (grain - 0.5) * 0.5) * min(road * 1.3, 1.0);
  float lit = max(dot(n, sunDir.xyz), 0.0);
  return mix(col, withFog(vec3(0.085, 0.088, 0.096) * (0.75 + 0.5 * grain) * (sunCol.rgb * lit * sun + skyLight(n)), p), bare);
}
`

const GROUND_VS =
  S.HEAD +
  MAP +
  `
layout(location = 0) in vec3 aGrid;  // 0..1 across and down, 1 on the skirt that hides the seams
layout(location = 1) in vec3 iTile;  // corner and size
out vec3 vP;
void main() {
  // The last squares reach past the map, so they are folded back to its edge.
  vec2 w = min(iTile.xy + aGrid.xy * iTile.z, uMap.xy + (uCount - 1.0) * uMap.z);
  vP = vec3(w.x - org.x, tall(w) - org.y - aGrid.z * iTile.z * 0.05, w.y - org.z);
  gl_Position = view * vec4(vP, 1.0);
}`

const GROUND_FS =
  S.HEAD +
  `#define SHADOW shadow1\n#define BODY if (dot(p.xz - uRider.xz, p.xz - uRider.xz) < 900.0) s = min(s, pastBody(p + n * 0.01, uBlur));\n` +
  S.LIGHT +
  S.BODY_SHADOW +
  'uniform float uBlur;\n' +
  S.SNOW_SHADE +
  MAP +
  ROAD +
  `
in vec3 vP;
out vec4 o;
void main() {
  if (vP.x > hole.x && vP.x < hole.y && vP.z > hole.z && vP.z < hole.w) discard;
  vec2 f = clamp((vP.xz + org.xz - uMap.xy) / uMap.z, vec2(0.0), uCount - 1.001);
  vec2 uv = (f + 0.5) / uCount;
  vec2 lean = texture(uSlope, uv).xy;
  vec4 cover = texture(uCover, uv);
  vec3 n = vec3(lean.x, sqrt(max(1.0 - dot(lean, lean), 0.0)), lean.y);
  ivec2 c = ivec2(f);
  vec2 t = f - vec2(c);
  float a = aside(c), right = aside(c + ivec2(1, 0)), below = aside(c + ivec2(0, 1)), last = aside(c + ivec2(1, 1));
  float u = mix(mix(a, right, t.x), mix(below, last, t.x), t.y);
  // Where two pistes meet they count from different sides. The machines leave plain pressed snow there.
  if (max(max(a, right), max(below, last)) - min(min(a, right), min(below, last)) > 6.0) u = 0.0;
  float ao = cover.b, churn = 0.0;
  vec2 off = abs(vP.xz - uRider.xz);
  float near = 1.0 - smoothstep(13.0, 15.5, max(off.x, off.y));
  if (near > 0.0) {
    const float e = 0.125;
    vec2 k = texture(uTrail, vP.xz / 32.0).rg;
    float tx = texture(uTrail, (vP.xz + vec2(e, 0.0)) / 32.0).r;
    float tz = texture(uTrail, (vP.xz + vec2(0.0, e)) / 32.0).r;
    n = normalize(n + vec3(k.r - tx, 0.0, k.r - tz) / e * near);
    ao *= 1.0 - clamp(-k.r * 1.3, 0.0, 0.5) * near;
    churn = k.g * near;
  }
  vec3 col = paved(shadeSnow(vP, n, cover.g, ao, 0.0, churn, cover.r, u), vP, n, cover.g, cover.a);
  // Past the last tree the forest is a brown haze of twigs over the snow.
  float dist = length(vP - eye.xyz);
  // From above, twigs darken the snow between the nearer trees too. Only that view has a hole turned inside out.
  float under = hole.x > hole.y ? 0.55 * smoothstep(90.0, 320.0, dist) : 0.0;
  float wood = clamp((1.0 - cover.b) * 2.1, 0.0, 1.0) * max(smoothstep(uMap.w * 0.78, uMap.w, dist), under);
  if (wood > 0.0) {
    float grain = texture(uVapour, (vP.xz + org.xz) * 0.021).r;
    vec3 twigs = vec3(0.17, 0.145, 0.14) * (0.7 + 0.6 * grain) * (sunCol.rgb * 0.42 * cover.g + skyLight(n) * 0.9);
    col = mix(col, withFog(twigs, vP), wood * 0.80);
  }
  o = vec4(finish(col), 1.0);
}`

const FAR_VS =
  S.HEAD +
  `
layout(location = 0) in vec3 aAt;
layout(location = 1) in vec4 aHow;   // the normal's x and z, forest, and 2 more where it was measured, water
uniform vec2 uRange;
out vec3 vP; out vec4 vHow;
void main() {
  vP = aAt - org.xyz;
  // The earth falls away, and the air bends the light part of the way back.
  float d = length(vP.xz - eye.xz);
  vP.y -= d * d / 14640000.0;
  vHow = aHow;
  vec4 q = view * vec4(vP, 1.0);
  // The same lens with a range of its own.
  q.z = (q.w * (uRange.y + uRange.x) - 2.0 * uRange.x * uRange.y) / (uRange.y - uRange.x);
  gl_Position = q;
}`

const FAR_FS =
  S.HEAD +
  S.LIGHT +
  `
in vec3 vP; in vec4 vHow;
out vec4 o;
void main() {
  vec3 n = vec3(vHow.x, sqrt(max(1.0 - dot(vHow.xy, vHow.xy), 0.0)), vHow.y);
  vec2 w = vP.xz + org.xz;
  float lit = clamp((dot(n, sunDir.xyz) + 0.1) / 1.1, 0.0, 1.0);
  float grain = texture(uVapour, w * 0.0021).r * 0.6 + texture(uVapour, w * 0.0083).g * 0.4;
  // Close by, the forest has clearings and the crowns have a grain. Far away both even out.
  float dist = length(vP - eye.xyz), fine = 1.0 - smoothstep(1800.0, 4500.0, dist);
  // Two sizes at different angles, so that the pattern does not show where it repeats.
  vec2 a = mat2(0.80, 0.60, -0.60, 0.80) * w, b = mat2(0.28, -0.96, 0.96, 0.28) * w;
  float gaps = texture(uVapour, a * 0.00137 + 0.37).r * 0.45 + texture(uVapour, b * 0.0061).g * 0.35 + texture(uVapour, a * 0.0173).r * 0.20;
  float twigs = texture(uVapour, w * 0.021).r;
  // A guess at where the forest ends needs a ragged edge. Where it was measured, the edge is ragged enough.
  bool known = vHow.z > 1.5;
  float wood = known ? smoothstep(0.15, 0.80, vHow.z - 2.0 + (grain - 0.5) * 0.25) : smoothstep(0.30, 0.62, vHow.z + (grain - 0.5) * 0.9);
  if (!known) wood *= mix(1.0, smoothstep(0.36, 0.50, gaps), fine);
  vec3 col = mix(vec3(0.88, 0.91, 0.95), (known ? vec3(0.135, 0.12, 0.12) : vec3(0.17, 0.158, 0.16)) * mix(1.0, 0.7 + 0.6 * twigs, fine), wood * (known ? 0.88 : 0.82));
  vec3 c = col * (sunCol.rgb * lit + skyLight(n));
  vec3 v = normalize(eye.xyz - vP);
  c = mix(c, vec3(0.02, 0.05, 0.09) + airCol(reflect(-v, vec3(0.0, 1.0, 0.0))) * (0.10 + 0.75 * pow(1.0 - max(v.y, 0.0), 6.0)), vHow.w);
  o = vec4(finish(withFog(c, vP)), 1.0);
}`

// The patch of fine snow finds its place across the piste where the old mountain has its lantern light.
const PATCH_VS = S.PATCH_VS.replace('vec2(b.w, hole.x - 0.35 + aAt.x)', 'vec2(b.w, b.x)').replace(
  'vec4(b.y, a.w, b.x, keep)',
  'vec4(b.y, a.w, 0.0, keep)',
)
const PATCH_FS = S.PATCH_FS.replace('in vec3 vP;', `${MAP}${ROAD}in vec3 vP;`).replace(
  'o = vec4(finish(shadeSnow(vP, n, vL.x, ao, vL.z, t.g, vG.x, vG.y)), 1.0);',
  `float road = texture(uCover, ((vP.xz + org.xz - uMap.xy) / uMap.z + 0.5) / uCount).a;
  o = vec4(finish(paved(shadeSnow(vP, n, vL.x, ao, vL.z, t.g, vG.x, vG.y), vP, n, vL.x, road)), 1.0);`,
)
// The mountains on the skyline are real ones here.
const SKY_FS = S.SKY_FS.replace('if (d.z < -0.15 && haze > 0.02)', 'if (false)')

interface Part {
  vao: WebGLVertexArrayObject
  count: number
}

export class Hill {
  private readonly gl: WebGL2RenderingContext
  private readonly ground: WebGLVertexArrayObject
  private readonly corners: WebGLBuffer
  private readonly count: number
  readonly scenery: Scenery
  private readonly far: WebGLVertexArrayObject
  private readonly peak: { vao: WebGLVertexArrayObject; count: number; x: number; z: number } | null
  private readonly sector: number
  private readonly houses: Part[]
  private readonly buffer: WebGLBuffer
  private readonly lifts: { seat: number; stands: Part }[]
  private readonly seats: (Part | null)[][]
  private readonly hooks: WebGLBuffer
  private readonly corner: [number, number]

  constructor(
    private readonly r: Renderer,
    private readonly map: Resort,
    private readonly game: Game,
  ) {
    const { kinds, of } = seats(map.lifts)
    // At the start of a beat every lift has the most chairs it can have.
    const capacities = kinds.flatMap(() => [0, 0])
    of.forEach((seat, i) => {
      const n = game.chairs(i, 0, -1).length / 6
      capacities[2 * seat] += n
      if (kinds[seat][1]) capacities[2 * seat + 1] += n
    })
    this.scenery = new Scenery(new WebAssembly.Instance(resortModule), map, capacities)
    const gl = (this.gl = r.gl)
    if (
      !S.PATCH_VS.includes('vec2(b.w, hole.x - 0.35 + aAt.x)') ||
      !S.SKY_FS.includes('if (d.z < -0.15 && haze > 0.02)') ||
      !PATCH_FS.includes('float road =') ||
      !PATCH_FS.includes('vec3 paved(')
    )
      throw new Error('the shaders of the old mountain have changed under the new one')
    r.add({
      ground: [GROUND_VS, GROUND_FS],
      far: [FAR_VS, FAR_FS],
      hillPatch: [PATCH_VS, PATCH_FS],
      hillSky: [S.SKY_VS, SKY_FS],
    })
    this.corner = [map.x0, map.z0]
    this.set(r.use('hillPatch'), 0)
    this.textures()
    // One square of ground, with a skirt around it.
    const { v, ix } = square(map)
    this.count = ix.length
    this.ground = this.object(v, ix, [[0, 3, 3, 0]])
    this.corners = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
    gl.bufferData(gl.ARRAY_BUFFER, this.scenery.tiles.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 12, 0)
    gl.vertexAttribDivisor(1, 1)
    gl.bindVertexArray(null)
    const workshop = new Workspace(),
      horizon = country(map),
      landscape = (v: Float32Array<ArrayBuffer>, ix: Uint32Array<ArrayBuffer>) =>
        this.object(v, ix, [
          [0, 3, 7, 0],
          [1, 4, 7, 3],
        ])
    this.far = landscape(horizon.v, horizon.ix)
    this.sector = horizon.sector
    if (map.peak) {
      const peak = summit(map.peak, map.base, workshop)
      this.peak = { vao: landscape(peak.v, peak.ix), count: peak.ix.length, x: peak.x, z: peak.z }
    } else this.peak = null
    gl.bindVertexArray(null)
    this.buffer = gl.createBuffer()
    this.hooks = gl.createBuffer()
    const part = (shape: Shape) => {
      const { v, ix } = shape.build(workshop)
      const vao = this.object(v, ix, [
        [0, 3, 10, 0],
        [1, 3, 10, 3],
        [2, 4, 10, 6],
      ])
      for (const at of [3, 4]) {
        gl.enableVertexAttribArray(at)
        gl.vertexAttribDivisor(at, 1)
      }
      return { vao, count: ix.length }
    }
    this.seats = kinds.map((kind) => kind.map((shape) => shape && part(shape)))
    this.lifts = map.lifts.map((l, i) => {
      const n = l.line.length,
        middle = [0, 1, 2].map((a) => (l.line[a] + l.line[n - 3 + a]) / 2),
        far = Math.hypot(l.line[0] - middle[0], l.line[1] - middle[1], l.line[2] - middle[2]) + 40
      this.scenery.lifts.set([...middle, far], 4 * i)
      return {
        seat: of[i],
        stands: part(still(l)),
      }
    })
    this.houses = town(map.houses).map(part)
    gl.bindVertexArray(null)
  }

  private object(
    v: Float32Array<ArrayBuffer>,
    ix: Uint16Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    layout: number[][],
  ) {
    const gl = this.gl,
      vao = gl.createVertexArray()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW)
    for (const [at, size, stride, offset] of layout) {
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4)
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW)
    return vao
  }

  private textures() {
    const gl = this.gl,
      { cols, rows, heights, across } = this.map
    const make = (unit: number, inside: number, soft: boolean) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      const filter = soft ? gl.LINEAR : gl.NEAREST
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texStorage2D(gl.TEXTURE_2D, 1, inside, cols, rows)
    }
    // Rows of two-byte numbers do not all end on four bytes.
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    make(7, gl.R16UI, false)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED_INTEGER, gl.UNSIGNED_SHORT, heights)
    make(10, gl.R16I, false)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED_INTEGER, gl.SHORT, across)
    make(8, gl.RG16F, true)
    make(9, gl.RGBA8, true)
    // A few rows at a time, so that a phone never holds all of it twice.
    textures(this.map, (top, n, slope, cover) => {
      gl.activeTexture(gl.TEXTURE8)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, cols, n, gl.RG, gl.FLOAT, slope)
      gl.activeTexture(gl.TEXTURE9)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, cols, n, gl.RGBA, gl.UNSIGNED_BYTE, cover)
    })
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  }

  private set(u: Record<string, WebGLUniformLocation | null>, reach: number) {
    const gl = this.gl
    gl.uniform4f(u.uMap, ...this.corner, this.map.step, reach)
    gl.uniform2f(u.uCount, this.map.cols, this.map.rows)
    const [up, east, south] = this.map.lean ?? [0, 0, 0]
    gl.uniform3f(u.uLean, up, east * this.map.step, south * this.map.step)
  }

  /** The sky and the country, which lie behind everything else. */
  behind(use: Renderer['use']) {
    const gl = this.gl,
      f = this.game.uni
    gl.depthMask(false)
    use('hillSky')
    gl.bindVertexArray(this.r.bare)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.depthMask(true)
    const u = use('far')
    gl.uniform2f(u.uRange, 20, 60_000)
    gl.bindVertexArray(this.far)
    const { peak } = this,
      mask = survey(this.map).work.e.jp_horizon(
        f[U.basis + 8],
        f[U.basis + 9],
        f[U.basis + 10],
        f[U.basis + 3] * f[U.basis + 7],
        (peak?.x ?? 0) - f[U.org] - f[U.eye],
        (peak?.z ?? 0) - (f[U.org + 2] + f[U.eye + 2]),
      )
    for (let s = 0; s < SECTORS; s++) {
      if (!(mask & (1 << s))) continue
      gl.drawElements(gl.TRIANGLES, this.sector, gl.UNSIGNED_INT, s * this.sector * 4)
      this.r.calls++
      this.r.tris += this.sector / 3
    }
    if (peak && mask & (1 << SECTORS)) {
      gl.bindVertexArray(peak.vao)
      gl.drawElements(gl.TRIANGLES, peak.count, gl.UNSIGNED_INT, 0)
      this.r.calls++
      this.r.tris += peak.count / 3
    }
    gl.clear(gl.DEPTH_BUFFER_BIT)
  }

  /** The ground, in squares that are half as wide each time they are close enough. */
  draw(use: Renderer['use'], reach: number) {
    const gl = this.gl,
      n = this.scenery.groundTiles()
    if (!n) return
    this.set(use('ground'), reach)
    gl.bindVertexArray(this.ground)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.scenery.tiles, 0, n * 3)
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, n)
    this.r.calls++
    this.r.tris += (this.count / 3) * n
  }

  /** The trees that the module does not look after, in their simpler models, or `all` of them. */
  trees(use: Renderer['use'], reach: number, detail: number, all = false) {
    const gl = this.gl,
      { list, counts } = this.scenery,
      n = this.scenery.trees(reach, detail, all)
    if (!n) return
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, list.byteLength, gl.DYNAMIC_DRAW)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, list, 0, n * INST)
    const u = use('prop')
    gl.uniform1f(u.uFar, reach)
    gl.uniform1f(u.uFlap, 0)
    gl.uniform1f(u.uTilt, 0)
    let first = 0
    for (let k = 0; k < counts.length; k++) {
      if (counts[k]) this.r.standing(this.buffer, Math.floor(k / 2) * 3 + 1 + (k % 2), first, counts[k])
      first += counts[k]
    }
  }

  /** The lifts, and their chairs where the module has them. */
  lift(use: Renderer['use']) {
    const gl = this.gl,
      f = this.game.uni,
      position = this.game.liftPosition,
      lift = Math.floor(position),
      chair = position < 0 ? -1 : position % 1,
      scene = this.scenery
    scene.buildings(f)
    const draws: [Part, number, number][] = this.houses.map((h) => [h, 0, 1])
    this.lifts.forEach(({ seat, stands }, i) => {
      if (!scene.visible[i]) return
      if (stands.count) draws.push([stands, 0, 1])
      scene.hang(seat, this.game.chairs(i, f[U.misc + 3], i === lift ? chair : -1))
    })
    // Seat and hood ranges are in ascending order. Closing each gap cannot overwrite a later range.
    let used = 1
    this.seats.forEach((kind, k) =>
      kind.forEach((shape, which) => {
        const i = k * 2 + which
        const n = scene.hanging[i]
        if (!shape || !n) return
        scene.hooks.copyWithin(used * INST, scene.starts[i] * INST, (scene.starts[i] + n) * INST)
        draws.push([shape, used, n])
        used += n
      }),
    )
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hooks)
    gl.bufferData(gl.ARRAY_BUFFER, scene.hooks, gl.DYNAMIC_DRAW, 0, used * INST)
    const u = use('prop')
    gl.uniform1f(u.uFar, 1e6)
    gl.uniform1f(u.uFlap, 0)
    gl.uniform1f(u.uTilt, 1)
    for (const [{ vao, count }, first, n] of draws) {
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.hooks)
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, first * 32)
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, first * 32 + 16)
      gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, n)
      this.r.calls++
      this.r.tris += (count / 3) * n
    }
  }
}
