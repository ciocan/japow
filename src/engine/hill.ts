// Draws a real mountain: the country around it, the ground in squares that are finer close to the camera, and the
// trees beyond the few that the module looks after.

import { town } from './houses'
import { Chairs, seats, still } from './lift'
import type { Game } from './module'
import { BIRCH, type Country, FIR, heightAt, pointAt, RIMED, type Resort } from './resort'
import type { Renderer } from './render'
import * as S from './shaders'

const QUADS = 32, // along each side of a square of ground
  SMALL = 16, // metres along the smallest square
  LARGE = 512,
  NEAR = 90, // metres around the rider in which the module looks after the trees
  BUCKET = 50, // metres along the squares that trees are kept in
  MOST = 14_000, // trees in one picture
  RAYS = 1440, // directions the country around is measured in
  RINGS = 132,
  SECTORS = 24,
  CLOSE = 700, // metres from the middle of the map to the nearest ring, and to the furthest
  AWAY = 33_000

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

/** A value of a square of country between its points. */
function between({ cols, step, x0, z0 }: Country, v: ArrayLike<number>, x: number, z: number) {
  const fx = Math.min(Math.max((x - x0) / step, 0), cols - 1.001),
    fz = Math.min(Math.max((z - z0) / step, 0), cols - 1.001),
    i = Math.floor(fx),
    j = Math.floor(fz),
    o = j * cols + i
  const top = v[o] + (v[o + 1] - v[o]) * (fx - i),
    low = v[o + cols] + (v[o + cols + 1] - v[o + cols]) * (fx - i)
  return top + (low - top) * (fz - j)
}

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

/** A square of trees: its middle, and which of them stand in it. */
interface Grove {
  x: number
  y: number
  z: number
  from: number
  to: number
}
const PLANT = 8 // numbers a tree takes: x, y, z, scale, yaw, glow, kind and a number of its own

const HIGH = [9.05, 9.55, 9.55] // metres the models are tall, for a fir and for birches

export class Hill {
  private readonly gl: WebGL2RenderingContext
  private readonly ground: WebGLVertexArrayObject
  private readonly corners: WebGLBuffer
  private readonly count: number
  private readonly tiles = new Float32Array(600 * 3)
  private readonly far: WebGLVertexArrayObject
  private readonly peak: { vao: WebGLVertexArrayObject; count: number; x: number; z: number } | null
  private readonly sector: number
  private wood = new Float32Array(0)
  private readonly groves: Grove[] = []
  private readonly houses: Part[]
  private readonly bounds: { x: number; z: number; low: number; high: number }[][] = []
  private readonly list = new Float32Array(MOST * 8)
  private readonly kinds: number[][] = [[], [], [], []] // where each kind of tree in the picture starts in `wood`
  private readonly buffer: WebGLBuffer
  private kept = { x: Infinity, z: Infinity }
  private readonly lifts: { chairs: Chairs; seat: number; stands: Part; ball: [number, number, number, number] }[]
  private readonly seats: (Part | null)[][]
  private readonly hooks: WebGLBuffer
  private readonly corner: [number, number]

  constructor(
    private readonly r: Renderer,
    private readonly map: Resort,
    private readonly game: Game,
  ) {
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
    const grid: number[] = [],
      ix: number[] = [],
      n = QUADS + 3
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = Math.min(Math.max(i - 1, 0), QUADS),
          b = Math.min(Math.max(j - 1, 0), QUADS)
        grid.push(a / QUADS, b / QUADS, i === 0 || j === 0 || i === n - 1 || j === n - 1 ? 1 : 0)
        const k = j * n + i
        if (i < n - 1 && j < n - 1) ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1)
      }
    }
    this.count = ix.length
    this.ground = this.object(new Float32Array(grid), new Uint16Array(ix), [[0, 3, 3, 0]])
    this.corners = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
    gl.bufferData(gl.ARRAY_BUFFER, this.tiles.byteLength, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 12, 0)
    gl.vertexAttribDivisor(1, 1)
    gl.bindVertexArray(null)
    ;({ vao: this.far, sector: this.sector } = this.country())
    this.peak = this.summit()
    this.buffer = gl.createBuffer()
    this.hooks = gl.createBuffer()
    const part = ({ v, ix }: { v: number[]; ix: number[] }) => {
      const vao = this.object(new Float32Array(v), new Uint16Array(ix), [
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
    const { kinds, of } = seats(map.lifts)
    this.seats = kinds.map((kind) => kind.map((shape) => shape && part(shape)))
    this.lifts = map.lifts.map((l, i) => {
      const n = l.line.length,
        middle = [0, 1, 2].map((a) => (l.line[a] + l.line[n - 3 + a]) / 2),
        far = Math.hypot(l.line[0] - middle[0], l.line[1] - middle[1], l.line[2] - middle[2]) + 40
      return {
        chairs: new Chairs(l),
        seat: of[i],
        stands: part(still(l)),
        ball: [middle[0], middle[1], middle[2], far],
      }
    })
    this.houses = town(map.houses).map(part)
    gl.bindVertexArray(null)
    this.plant()
    this.heights()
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
      { cols, rows, step, heights, across, groom, sun, sky } = this.map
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
    const [, east, south] = this.map.lean ?? [0, 0, 0]
    const FEW = 128,
      road = this.roads(),
      slope = new Float32Array(cols * FEW * 2),
      cover = new Uint8Array(cols * FEW * 4)
    for (let top = 0; top < rows; top += FEW) {
      const n = Math.min(FEW, rows - top)
      for (let j = 0; j < n; j++) {
        const row = (top + j) * cols,
          above = Math.max(top + j - 1, 0) * cols,
          below = Math.min(top + j + 1, rows - 1) * cols
        for (let i = 0; i < cols; i++) {
          const dx =
              (heights[row + Math.min(i + 1, cols - 1)] - heights[row + Math.max(i - 1, 0)]) / (200 * step) + east,
            dz = (heights[below + i] - heights[above + i]) / (200 * step) + south,
            l = Math.sqrt(dx * dx + 1 + dz * dz),
            o = j * cols + i
          slope[o * 2] = -dx / l
          slope[o * 2 + 1] = -dz / l
          cover[o * 4] = groom[row + i]
          cover[o * 4 + 1] = sun[row + i]
          cover[o * 4 + 2] = sky[row + i]
          cover[o * 4 + 3] = road[row + i]
        }
      }
      gl.activeTexture(gl.TEXTURE8)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, cols, n, gl.RG, gl.FLOAT, slope)
      gl.activeTexture(gl.TEXTURE9)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, cols, n, gl.RGBA, gl.UNSIGNED_BYTE, cover)
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  }

  /** How much asphalt shows at each point of the map. */
  private roads() {
    const { cols, rows, step, x0, z0, roads } = this.map,
      out = new Uint8Array(cols * rows)
    for (const { p, wide, clear } of roads) {
      const reach = wide / 2 + 1
      for (let n = 2; n < p.length; n += 2) {
        const [ax, az, bx, bz] = p.slice(n - 2, n + 2),
          [dx, dz] = [bx - ax, bz - az],
          l2 = dx * dx + dz * dz || 1
        const from = (a: number, b: number, c: number) => Math.max(Math.ceil((Math.min(a, b) - reach - c) / step), 0),
          to = (a: number, b: number, c: number, most: number) =>
            Math.min(Math.floor((Math.max(a, b) + reach - c) / step), most - 1)
        for (let j = from(az, bz, z0); j <= to(az, bz, z0, rows); j++) {
          for (let i = from(ax, bx, x0); i <= to(ax, bx, x0, cols); i++) {
            const x = x0 + i * step - ax,
              z = z0 + j * step - az,
              t = Math.min(Math.max((x * dx + z * dz) / l2, 0), 1),
              k = Math.min((reach - Math.hypot(x - dx * t, z - dz * t)) / 2, 1),
              o = j * cols + i
            if (k > 0) out[o] = Math.max(out[o], k * clear * 255)
          }
        }
      }
    }
    return out
  }

  /** The country out to 33 km, as rings around the middle of the map that are closer together near it. */
  private country() {
    const { far, peak, x0, z0, cols, rows, step, base } = this.map,
      mx = x0 + ((cols - 1) * step) / 2,
      mz = z0 + ((rows - 1) * step) / 2
    const read = (x: number, z: number) => between(far, far.heights, x, z)
    // The country is measured more coarsely than the map, so close to the map it is bent to meet it.
    const meet = (x: number, z: number) => {
      const qx = Math.min(Math.max(x, x0), x0 + (cols - 1) * step),
        qz = Math.min(Math.max(z, z0), z0 + (rows - 1) * step),
        near = 1 - Math.hypot(x - qx, z - qz) / 400
      return near > 0 ? (heightAt(this.map, qx, qz) + base - read(qx, qz)) * near : 0
    }
    const v = new Float32Array((RAYS + SECTORS) * RINGS * 7),
      ix: number[] = [],
      each = RAYS / SECTORS
    let o = 0
    for (let s = 0; s < SECTORS; s++) {
      const first = o / 7
      for (let a = 0; a <= each; a++) {
        const t = ((s * each + a) / RAYS) * Math.PI * 2
        for (let k = 0; k < RINGS; k++) {
          const d = CLOSE * (AWAY / CLOSE) ** (k / (RINGS - 1)),
            x = mx + Math.sin(t) * d,
            z = mz - Math.cos(t) * d
          const y = read(x, z),
            e = Math.max(far.step, d * 0.02),
            gx = (read(x + e, z) - read(x - e, z)) / (2 * e),
            gz = (read(x, z + e) - read(x, z - e)) / (2 * e),
            l = Math.hypot(gx, 1, gz)
          // The map covers its own ground, so whatever lies under it is sunk out of sight.
          const over = Math.min(x - x0, x0 + (cols - 1) * step - x, z - z0, z0 + (rows - 1) * step - z)
          // Lake Toya lies at 84 m and the sea at 0, and both are level.
          const water = (y < 0.5 || Math.abs(y - 84) < 0.6) && gx === 0 && gz === 0
          // Farmland is level and bare. Forest covers the slopes up to about 1,200 m, where Yotei and its like go white.
          const steep = (Math.atan(Math.hypot(gx, gz)) * 180) / Math.PI,
            wood = far.wood
              ? 2 + between(far, far.wood, x, z) / 255
              : Math.min(Math.max((steep - 1.5) / 7, 0), 1) * (1 - Math.min(Math.max((y - 1000) / 450, 0), 1))
          // The peak has a model of its own, a little way in from its edge.
          const under = peak
            ? Math.min(
                x - peak.x0,
                peak.x0 + (peak.cols - 1) * peak.step - x,
                z - peak.z0,
                peak.z0 + (peak.cols - 1) * peak.step - z,
              ) - 300
            : 0
          v.set(
            [
              x,
              y +
                meet(x, z) -
                base -
                (over > 0 ? Math.min(over * 0.15, 60) : 0) -
                (under > 0 ? Math.min(under * 0.3, 150) : 0),
              z,
              -gx / l,
              -gz / l,
              wood,
              water ? 1 : 0,
            ],
            o,
          )
          o += 7
          if (a < each && k < RINGS - 1) {
            const p = first + a * RINGS + k
            ix.push(p, p + RINGS, p + 1, p + 1, p + RINGS, p + RINGS + 1)
          }
        }
      }
    }
    const vao = this.object(v, new Uint32Array(ix), [
      [0, 3, 7, 0],
      [1, 4, 7, 3],
    ])
    this.gl.bindVertexArray(null)
    return { vao, sector: ix.length / SECTORS }
  }

  /** The mountain across the valley, as a grid. */
  private summit() {
    const { peak, base } = this.map
    if (!peak) return null
    const { cols, step, x0, z0, heights, wood } = peak,
      v = new Float32Array(cols * cols * 7),
      ix: number[] = []
    for (let j = 0; j < cols; j++) {
      for (let i = 0; i < cols; i++) {
        const o = j * cols + i,
          at = (a: number, b: number) =>
            heights[Math.min(Math.max(j + b, 0), cols - 1) * cols + Math.min(Math.max(i + a, 0), cols - 1)],
          gx = (at(1, 0) - at(-1, 0)) / (2 * step),
          gz = (at(0, 1) - at(0, -1)) / (2 * step),
          l = Math.hypot(gx, 1, gz)
        v.set([x0 + i * step, heights[o] - base, z0 + j * step, -gx / l, -gz / l, 2 + (wood?.[o] ?? 0) / 255, 0], o * 7)
        if (i < cols - 1 && j < cols - 1) ix.push(o, o + cols, o + 1, o + 1, o + cols, o + cols + 1)
      }
    }
    const vao = this.object(v, new Uint32Array(ix), [
      [0, 3, 7, 0],
      [1, 4, 7, 3],
    ])
    this.gl.bindVertexArray(null)
    return { vao, count: ix.length, x: x0 + ((cols - 1) * step) / 2, z: z0 + ((cols - 1) * step) / 2 }
  }

  /** The lowest and highest ground in every square of every size, to leave out the ones that are out of sight. */
  private heights() {
    const { cols, rows, step } = this.map
    for (let size = LARGE; size >= SMALL; size /= 2) {
      const nx = Math.ceil(((cols - 1) * step) / size),
        nz = Math.ceil(((rows - 1) * step) / size),
        w = size / step
      this.bounds.push(
        Array.from({ length: nx * nz }, (_, q) => {
          let low = Infinity,
            high = 0
          for (let j = 0; j <= w; j += 2) {
            for (let i = 0; i <= w; i += 2) {
              const h = pointAt(
                this.map,
                Math.min(Math.floor(q / nx) * w + j, rows - 1) * cols + Math.min((q % nx) * w + i, cols - 1),
              )
              low = Math.min(low, h)
              high = Math.max(high, h)
            }
          }
          return { x: this.map.x0 + (q % nx) * size, z: this.map.z0 + Math.floor(q / nx) * size, low, high }
        }),
      )
    }
  }

  private plant() {
    const { trees, x0, z0, cols, rows, step } = this.map,
      n = trees.x.length,
      wide = Math.floor(((cols - 1) * step) / BUCKET) + 1,
      deep = Math.floor(((rows - 1) * step) / BUCKET) + 1
    const square = (i: number) => Math.floor((trees.z[i] - z0) / BUCKET) * wide + Math.floor((trees.x[i] - x0) / BUCKET)
    // How many each square has, and from that where its trees begin.
    const next = new Uint32Array(wide * deep + 1)
    for (let i = 0; i < n; i++) next[square(i) + 1]++
    for (let q = 1; q < next.length; q++) next[q] += next[q - 1]
    for (let q = 0; q < wide * deep; q++) {
      if (next[q] === next[q + 1]) continue
      const x = x0 + ((q % wide) + 0.5) * BUCKET,
        z = z0 + (Math.floor(q / wide) + 0.5) * BUCKET
      this.groves.push({ x, y: heightAt(this.map, x, z), z, from: next[q], to: next[q + 1] })
    }
    this.wood = new Float32Array(n * PLANT)
    for (let i = 0; i < n; i++) {
      const mess = Math.sin(i * 12.9898) * 43758.5453,
        seed = mess - Math.floor(mess),
        kind = trees.kind[i],
        o = next[square(i)]++ * PLANT
      this.wood[o] = trees.x[i]
      this.wood[o + 1] = heightAt(this.map, trees.x[i], trees.z[i])
      this.wood[o + 2] = trees.z[i]
      this.wood[o + 3] = trees.tall[i] / HIGH[kind]
      this.wood[o + 4] = seed * 6.28
      this.wood[o + 5] = kind === RIMED ? -9 : kind === BIRCH ? -5 : 0
      this.wood[o + 6] = kind === FIR ? FIR : BIRCH
      this.wood[o + 7] = seed
    }
  }

  /** Hand the module the trees around the rider, which it draws, shakes and runs into. Call it before a frame. */
  tend(x: number, z: number) {
    if (Math.hypot(x - this.kept.x, z - this.kept.z) < 12) return
    this.kept = { x, z }
    const near: number[] = [],
      { wood } = this
    for (const g of this.groves) {
      if (Math.hypot(g.x - x, g.z - z) > NEAR + BUCKET * 0.75) continue
      for (let o = g.from * PLANT; o < g.to * PLANT; o += PLANT)
        if (Math.hypot(wood[o] - x, wood[o + 2] - z) < NEAR) near.push(...wood.subarray(o, o + 7))
    }
    this.game.plantHill(near)
  }

  /** Forget where the trees were, because the module has. */
  reset() {
    this.kept = { x: Infinity, z: Infinity }
  }

  /** Whether a ball is in the picture. */
  private seen(f: Float32Array, x: number, y: number, z: number, radius: number) {
    for (const [row, way] of [
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
    ]) {
      const a = f[3] + way * f[row],
        b = f[7] + way * f[row + 4],
        c = f[11] + way * f[row + 8],
        d = f[15] + way * f[row + 12]
      if (a * x + b * y + c * z + d < -radius * Math.hypot(a, b, c)) return false
    }
    return true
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
    // Which way the camera looks, and how much of the circle it sees.
    const look = Math.atan2(f[60], -f[62]),
      // Looking down, the picture takes in the ground on every side.
      half = f[61] < -0.45 ? Math.PI : Math.atan(f[55] * f[59] * 1.1) + 0.25
    for (let s = 0; s < SECTORS; s++) {
      const off = ((s + 0.5) / SECTORS) * Math.PI * 2 - look
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > half + Math.PI / SECTORS + 0.6) continue
      gl.drawElements(gl.TRIANGLES, this.sector, gl.UNSIGNED_INT, s * this.sector * 4)
      this.r.calls++
      this.r.tris += this.sector / 3
    }
    const { peak } = this
    if (peak) {
      const off = Math.atan2(peak.x - f[64] - f[32], f[66] + f[34] - peak.z) - look
      // It fills up to a quarter of the circle on each side of its middle.
      if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < half + 0.8) {
        gl.bindVertexArray(peak.vao)
        gl.drawElements(gl.TRIANGLES, peak.count, gl.UNSIGNED_INT, 0)
        this.r.calls++
        this.r.tris += peak.count / 3
      }
    }
    gl.clear(gl.DEPTH_BUFFER_BIT)
  }

  /** The ground, in squares that are half as wide each time they are close enough. */
  draw(use: Renderer['use'], reach: number) {
    const gl = this.gl,
      f = this.game.uni,
      org = [f[64], f[65], f[66]],
      eye = [f[32] + org[0], f[33] + org[1], f[34] + org[2]]
    let n = 0
    const { x0, z0, cols, step } = this.map
    const visit = (level: number, q: number) => {
      const b = this.bounds[level][q]
      if (!b) return
      const size = LARGE / 2 ** level,
        high = (b.high + b.low) / 2
      if (
        !this.seen(
          f,
          b.x + size / 2 - org[0],
          high - org[1],
          b.z + size / 2 - org[2],
          Math.hypot(size * 0.71, (b.high - b.low) / 2 + 2),
        )
      )
        return
      const away = Math.hypot(
        Math.max(b.x - eye[0], eye[0] - b.x - size, 0),
        Math.max(b.low - eye[1], eye[1] - b.high, 0),
        Math.max(b.z - eye[2], eye[2] - b.z - size, 0),
      )
      if (size > SMALL && away < size * 1.15) {
        const half = size / 2,
          nx = Math.ceil(((cols - 1) * step) / half),
          i = Math.round((b.x - x0) / half),
          j = Math.round((b.z - z0) / half)
        for (const [a, c] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ])
          if (i + a < nx) visit(level + 1, (j + c) * nx + i + a)
        return
      }
      if (n < 600) this.tiles.set([b.x, b.z, size], n++ * 3)
    }
    for (let q = 0; q < this.bounds[0].length; q++) visit(0, q)
    this.set(use('ground'), reach)
    gl.bindVertexArray(this.ground)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.tiles, 0, n * 3)
    gl.drawElementsInstanced(gl.TRIANGLES, this.count, gl.UNSIGNED_SHORT, 0, n)
    this.r.calls++
    this.r.tris += (this.count / 3) * n
  }

  /** The trees that the module does not look after, in their simpler models, or `all` of them. */
  trees(use: Renderer['use'], reach: number, detail: number, all = false) {
    const gl = this.gl,
      f = this.game.uni,
      org = [f[64], f[65], f[66]],
      ex = f[32] + org[0],
      ey = f[33] + org[1],
      ez = f[34] + org[2],
      middle = 90 * detail
    const { wood, list, kinds } = this
    for (const k of kinds) k.length = 0
    let sum = 0
    for (const g of this.groves) {
      if (sum >= MOST) break
      if (Math.hypot(g.x - ex, g.y - ey, g.z - ez) > reach + BUCKET) continue
      // Half the way across a square, and then the steepest ground in it with a tree on top.
      if (!this.seen(f, g.x - org[0], g.y + 6 - org[1], g.z - org[2], BUCKET + 10)) continue
      for (let o = g.from * PLANT; o < g.to * PLANT && sum < MOST; o += PLANT) {
        const d = Math.hypot(wood[o] - ex, wood[o + 1] - ey, wood[o + 2] - ez)
        if (d > reach) continue
        if (!all && Math.hypot(wood[o] - this.kept.x, wood[o + 2] - this.kept.z) < NEAR) continue
        kinds[wood[o + 6] * 2 + (d < middle ? 0 : 1)].push(o)
        sum++
      }
    }
    let o = 0
    for (const kind of kinds) {
      for (const p of kind) {
        for (let a = 0; a < 3; a++) list[o + a] = wood[p + a] - org[a]
        for (let a = 3; a < 6; a++) list[o + a] = wood[p + a]
        list[o + 6] = 0
        list[o + 7] = wood[p + 7]
        o += 8
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.list.byteLength, gl.DYNAMIC_DRAW)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.list, 0, o)
    const u = use('prop')
    gl.uniform1f(u.uFar, reach)
    gl.uniform1f(u.uFlap, 0)
    gl.uniform1f(u.uTilt, 0)
    let first = 0
    kinds.forEach((list, k) => {
      if (list.length) this.r.standing(this.buffer, Math.floor(k / 2) * 3 + 1 + (k % 2), first, list.length)
      first += list.length
    })
  }

  /** The lifts, and their chairs where the module has them. */
  lift(use: Renderer['use']) {
    const gl = this.gl,
      f = this.game.uni,
      org = [f[64], f[65], f[66]],
      eye = [f[32] + org[0], f[33] + org[1], f[34] + org[2]],
      { chair, lift } = this.game.hud
    // First one place for everything that stands still, and then a list for each model.
    const list: number[] = [-org[0], -org[1], -org[2], 1, 0, 0, 0, 0],
      draws: [Part, number, number][] = this.houses.map((h) => [h, 0, 1]),
      open: number[][] = this.seats.map(() => []),
      closed: number[][] = this.seats.map(() => [])
    this.lifts.forEach(({ chairs, seat, stands, ball }, i) => {
      if (!this.seen(f, ball[0] - org[0], ball[1] - org[1], ball[2] - org[2], ball[3])) return
      if (stands.count) draws.push([stands, 0, 1])
      for (const c of chairs.at(f[79], i === lift ? chair : -1)) {
        const x = c.x - org[0],
          y = c.y - org[1],
          z = c.z - org[2]
        // The next chair comes through where the camera is when somebody gets off, so one that is that close is left out.
        if (!c.own && Math.hypot(c.x - eye[0], c.y - 2.7 - eye[1], c.z - eye[2]) < 4) continue
        if (!this.seen(f, x, y - 2, z, 4)) continue
        open[seat].push(x, y, z, 1, -c.dir, 0, 0, 0)
        // The rider's own stays open, or there would be nothing to see.
        if (!c.own) closed[seat].push(x, y, z, 1, -c.dir, 0, 0, 0)
      }
    })
    this.seats.forEach((kind, k) =>
      [open[k], closed[k]].forEach((places, which) => {
        const shape = kind[which]
        if (!shape || !places.length) return
        draws.push([shape, list.length / 8, places.length / 8])
        list.push(...places)
      }),
    )
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hooks)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW)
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
