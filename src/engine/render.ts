// WebGL2 renderer. It owns GPU resources only; Blood decides what is drawn and where.

import type { Crowd } from './crowd'
import type { Hill } from './hill'
import { drawMarks, riderFs, riderVs } from './rider'
import { JACKETS } from './jackets'
import * as S from './shaders'
import {
  STRIP_FLOATS,
  INST,
  INST_MAX,
  STRIPS,
  COLS,
  TRAIL_N,
  U,
  D,
  KINDS,
  BINS,
  PUFFS,
  RIDER_BONES,
  RIDER_FLOATS,
  type Game,
  type Model,
} from './module'

const FAR_LOD = 2
const INSTANCE_BYTES = INST * 4,
  FRAME_FLOATS = U.misc + 4 // the part of the uniform block the shaders read
const BIRD = 7,
  LAID = new Set([9, 10, 11]) // rails, boxes and lips
const TILTED = new Set([...LAID, 13, 15]) // these, the piste basher and fences lie along the slope
const STRIDE = 10
const SHADOW = 1024
const BODY = 1024, // the rider's own shadow map, and half the metres it covers
  BODY_M = 1.6
const PX = 121,
  PZ = 131

/** Steps the governor moves through when a phone cannot hold 60 frames a second. `riders` is how many others to draw on a
 *  resort, with each of the models in crowd.ts, and `spray` how many of them throw snow. */
export const LEVELS = [
  { dpr: 2, pixels: 2.1e6, far: 330, detail: 1, flakes: 1, riders: [3, 7, 26], spray: 10 },
  { dpr: 1.7, pixels: 1.5e6, far: 330, detail: 0.9, flakes: 1, riders: [2, 6, 28], spray: 7 },
  { dpr: 1.45, pixels: 1.1e6, far: 280, detail: 0.75, flakes: 0.8, riders: [1, 5, 24], spray: 3 },
  { dpr: 1.2, pixels: 0.8e6, far: 240, detail: 0.6, flakes: 0.6, riders: [0, 5, 17], spray: 0 },
  { dpr: 1, pixels: 0.55e6, far: 190, detail: 0.5, flakes: 0.4, riders: [0, 3, 13], spray: 0 },
]

type Uniforms = Record<string, WebGLUniformLocation | null>
interface Pass {
  p: WebGLProgram
  u: Uniforms
}
interface Mesh {
  vao: WebGLVertexArrayObject
  count: number
}
type Triple = [number, number, number]

export class Renderer {
  readonly gl: WebGL2RenderingContext
  readonly p: Record<string, Pass> = {}
  level = 0
  aspect = 1
  calls = 0
  tris = 0
  /** Set these after a cut, so that nothing carries over from the last run. */
  freshTrail = true
  lastEye: Triple | null = null
  private cam: Triple = [0, 0, 0]
  private rush: Triple = [0, 0, 0]
  private blow: Triple = [0, 0, 0]
  private rider: [number, number, number, number] = [0, 0, 0, 0]
  private shade = new Float32Array(24)
  private glow = 0
  private far = 0
  private frameBuffer!: WebGLBuffer
  private shadow!: WebGLFramebuffer
  private shadowTexture!: WebGLTexture
  private bodyShadow!: WebGLFramebuffer
  private bodyTexture!: WebGLTexture
  private self = new Float32Array(12)
  private blur = 0.008
  private stripLods!: { first: number; count: number }[]
  private stripV!: WebGLBuffer
  private strips!: WebGLVertexArrayObject[]
  private patchVao!: WebGLVertexArrayObject
  private patchCount = 0
  private instV!: WebGLBuffer
  private puffV!: WebGLBuffer
  private props!: Mesh[]
  private bodies!: Mesh[]
  /** The player's model, for the ones that the others get. */
  body!: Model
  private puffVao!: WebGLVertexArrayObject
  bare!: WebGLVertexArrayObject
  /** A real mountain to draw instead of the strips. */
  hill: Hill | null = null
  /** The others on it. */
  crowd: Crowd | null = null
  /** What the player wears: two colours, one after the other. */
  jacket: number[] = JACKETS[0].flat()

  constructor(
    readonly canvas: HTMLCanvasElement,
    game: Game,
  ) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
    })
    if (!gl) throw new Error('This browser has no WebGL2.')
    this.gl = gl
    this.textures(game)
    this.programs()
    this.terrain()
    this.models(game)
    this.resize()
  }

  // ── Resources ──────────────────────────────────────────────────────────────

  private program(vs: string, fs: string) {
    const gl = this.gl,
      p = gl.createProgram()
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ] as const) {
      const s = gl.createShader(type)
      if (!s) throw new Error('The graphics were lost while the page was loading.')
      gl.shaderSource(s, src)
      gl.compileShader(s)
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    return p
  }

  private programs() {
    const gl = this.gl
    this.add({
      strip: [S.STRIP_VS, S.stripFs(false)],
      near: [S.STRIP_VS, S.stripFs(true)],
      patch: [S.PATCH_VS, S.PATCH_FS],
      prop: [S.propVs(false), S.solidFs(false)],
      close: [S.propVs(false), S.solidFs(false, true)],
      propD: [S.propVs(true), S.solidFs(true)],
      skin: [S.skinVs(false), S.solidFs(false)],
      skinD: [S.skinVs(true), S.solidFs(true)],
      rider: [riderVs(false), riderFs(false)],
      riderD: [riderVs(true), riderFs(true)],
      sky: [S.SKY_VS, S.SKY_FS],
      puff: [S.PUFF_VS, S.PUFF_FS],
      flake: [S.FLAKE_VS, S.FLAKE_FS],
      lens: [S.SKY_VS, S.LENS_FS],
    })
    this.frameBuffer = gl.createBuffer()
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer)
    gl.bufferData(gl.UNIFORM_BUFFER, FRAME_FLOATS * 4, gl.DYNAMIC_DRAW)
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.frameBuffer)
  }

  /** Compile programs, by name. */
  add(src: Record<string, [string, string]>) {
    const gl = this.gl
    // Link all of them before asking about any, so drivers can compile in parallel.
    const linked = Object.entries(src).map(([name, [vs, fs]]) => [name, this.program(vs, fs)] as const)
    const units = {
      uSnow: 0,
      uVapour: 1,
      uShadow: 2,
      uTrail: 3,
      uLattice: 4,
      uBody: 5,
      uMarks: 6,
      uHeight: 7,
      uSlope: 8,
      uCover: 9,
      uAcross: 10,
    }
    for (const [name, p] of linked) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        const logs = (gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)).join('\n')
        throw new Error(`Shader ${name} did not compile.\n${gl.getProgramInfoLog(p)}\n${logs}`)
      }
      const u: Uniforms = {}
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number
      for (let i = 0; i < n; i++) {
        const id = gl.getActiveUniform(p, i)?.name.replace('[0]', '')
        if (id) u[id] = gl.getUniformLocation(p, id)
      }
      gl.uniformBlockBinding(p, gl.getUniformBlockIndex(p, 'Frame'), 0)
      gl.useProgram(p)
      for (const [id, unit] of Object.entries(units)) if (u[id]) gl.uniform1i(u[id], unit)
      this.p[name] = { p, u }
    }
  }

  private textures(game: Game) {
    const gl = this.gl
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    const make = (unit: number, min: number, mag: number, wrap: number) => {
      const t = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
      return t
    }
    for (const kind of [0, 1]) {
      make(kind, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, game.texture(kind))
      gl.generateMipmap(gl.TEXTURE_2D)
      if (aniso && kind === 0) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    }
    const depth = (unit: number, size: number) => {
      const t = make(unit, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL)
      const f = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, f)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0)
      gl.drawBuffers([gl.NONE])
      gl.readBuffer(gl.NONE)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return [t, f] as const
    }
    ;[this.shadowTexture, this.shadow] = depth(2, SHADOW)
    ;[this.bodyTexture, this.bodyShadow] = depth(5, BODY)
    make(6, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, drawMarks())
    gl.generateMipmap(gl.TEXTURE_2D)
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    make(3, gl.LINEAR, gl.LINEAR, gl.REPEAT)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG16F, TRAIL_N, TRAIL_N)
    make(4, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 32, 64)
  }

  /** A new buffer, either filled with `data` or that many bytes long and rewritten every frame. */
  private buffer(target: number, data: AllowSharedBufferSource | number) {
    const gl = this.gl,
      b = gl.createBuffer()
    gl.bindBuffer(target, b)
    if (typeof data === 'number') gl.bufferData(target, data, gl.DYNAMIC_DRAW)
    else gl.bufferData(target, data, gl.STATIC_DRAW)
    return b
  }

  private attrib(at: number, size: number, stride: number, offset: number, divisor = 0) {
    const gl = this.gl
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4)
    if (divisor) gl.vertexAttribDivisor(at, divisor)
  }

  private terrain() {
    const gl = this.gl
    // One index buffer holds three densities of the same strip, each closed by skirts at both ends.
    const ix: number[] = [],
      lods: { first: number; count: number }[] = []
    const quad = (a: number, b: number, c: number, d: number) => ix.push(a, b, d, b, c, d)
    for (const step of [1, 2, 4]) {
      const first = ix.length
      for (let r = 0; r < 32; r += step) {
        for (let c = 0; c < COLS - 1; c += step)
          quad(r * COLS + c, r * COLS + c + step, (r + step) * COLS + c + step, (r + step) * COLS + c)
      }
      for (let c = 0; c < COLS - 1; c += step) {
        quad(33 * COLS + c, 33 * COLS + c + step, c + step, c)
        quad(32 * COLS + c, 32 * COLS + c + step, 34 * COLS + c + step, 34 * COLS + c)
      }
      lods.push({ first: first * 2, count: ix.length - first })
    }
    this.stripLods = lods
    this.stripV = this.buffer(gl.ARRAY_BUFFER, STRIPS * STRIP_FLOATS * 4)
    const indices = this.buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix))
    this.strips = Array.from({ length: STRIPS }, (_, i) => {
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, this.stripV)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
      this.attrib(0, 4, STRIDE, i * STRIP_FLOATS)
      this.attrib(1, 2, STRIDE, i * STRIP_FLOATS + 4)
      this.attrib(2, 4, STRIDE, i * STRIP_FLOATS + 6)
      return vao
    })
    const at = new Float32Array(PX * PZ * 2),
      pix: number[] = []
    for (let j = 0; j < PZ; j++) {
      for (let i = 0; i < PX; i++) {
        const k = j * PX + i
        at[k * 2] = i * 0.1
        at[k * 2 + 1] = j * 0.1
        if (i < PX - 1 && j < PZ - 1) pix.push(k, k + 1, k + PX, k + 1, k + PX + 1, k + PX)
      }
    }
    this.patchVao = gl.createVertexArray()
    gl.bindVertexArray(this.patchVao)
    this.buffer(gl.ARRAY_BUFFER, at)
    this.attrib(0, 2, 2, 0)
    this.buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(pix))
    this.patchCount = pix.length
    gl.bindVertexArray(null)
  }

  private models(game: Game) {
    const gl = this.gl
    this.instV = this.buffer(gl.ARRAY_BUFFER, INST_MAX * INSTANCE_BYTES)
    this.puffV = this.buffer(gl.ARRAY_BUFFER, PUFFS * 48)
    const lodded = new Set([0, 1, 3, 8, 15])
    this.props = []
    for (let kind = 0; kind < KINDS; kind++) {
      for (let lod = 0; lod < 3; lod++) {
        if (lod && !lodded.has(kind)) {
          this.props.push(this.props[kind * 3])
          continue
        }
        const m = game.prop(kind, lod)
        const vao = gl.createVertexArray()
        gl.bindVertexArray(vao)
        this.buffer(gl.ARRAY_BUFFER, m.v)
        this.attrib(0, 3, 10, 0)
        this.attrib(1, 3, 10, 3)
        this.attrib(2, 4, 10, 6)
        this.buffer(gl.ELEMENT_ARRAY_BUFFER, m.ix)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instV)
        this.attrib(3, 4, INST, 0, 1)
        this.attrib(4, 4, INST, 4, 1)
        this.props.push({ vao, count: m.indices })
      }
    }
    this.bodies = ([0, 1] as const).map((who) => {
      const m = game.body(who),
        floats = who === 0 ? RIDER_FLOATS : 13
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      this.buffer(gl.ARRAY_BUFFER, m.v)
      this.attrib(0, 3, floats, 0)
      this.attrib(1, 3, floats, 3)
      this.attrib(2, 4, floats, 6)
      this.attrib(3, 3, floats, 10)
      if (who === 0) this.attrib(4, 2, floats, 13)
      this.buffer(gl.ELEMENT_ARRAY_BUFFER, m.ix)
      if (who === 0) this.body = m
      return { vao, count: m.indices }
    })
    this.puffVao = gl.createVertexArray()
    gl.bindVertexArray(this.puffVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.puffV)
    this.attrib(0, 4, 12, 0, 1)
    this.attrib(1, 4, 12, 4, 1)
    this.attrib(2, 3, 12, 8, 1)
    this.bare = gl.createVertexArray()
    gl.bindVertexArray(null)
  }

  resize() {
    const l = LEVELS[this.level]
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight
    const k = Math.min(devicePixelRatio || 1, l.dpr, Math.sqrt(l.pixels / (w * h)))
    const cw = Math.max(Math.round(w * k), 1),
      ch = Math.max(Math.round(h * k), 1)
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw
      this.canvas.height = ch
    }
    this.aspect = cw / ch
  }

  /** Send a finished strip of mountain to its slot in the ring. */
  strip(k: number, stage: Float32Array) {
    const gl = this.gl,
      slot = ((k % STRIPS) + STRIPS) % STRIPS
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stripV)
    gl.bufferSubData(gl.ARRAY_BUFFER, slot * STRIP_FLOATS * 4, stage, (((k % 2) + 2) % 2) * STRIP_FLOATS, STRIP_FLOATS)
  }

  private trail(game: Game) {
    const gl = this.gl,
      d = game.draws
    gl.activeTexture(gl.TEXTURE3)
    if (this.freshTrail) {
      this.freshTrail = false
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TRAIL_N, TRAIL_N, gl.RG, gl.FLOAT, game.trail)
      return
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, TRAIL_N)
    for (let i = 0; i < d[D.rects]; i++) {
      const o = D.rects + 1 + i * 4
      const [x, y, w, h] = [d[o], d[o + 1], d[o + 2], d[o + 3]]
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RG, gl.FLOAT, game.trail, (y * TRAIL_N + x) * 2)
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0)
  }

  // ── Drawing ────────────────────────────────────────────────────────────────

  readonly use = (name: string) => {
    const { p, u } = this.p[name],
      gl = this.gl
    gl.useProgram(p)
    if (u.uSize) gl.uniform2f(u.uSize, this.canvas.width, this.canvas.height)
    if (u.uRider) gl.uniform4f(u.uRider, ...this.rider)
    if (u.uShade) gl.uniform4fv(u.uShade, this.shade)
    if (u.uFar) gl.uniform1f(u.uFar, this.far)
    if (u.uSelf) gl.uniform4fv(u.uSelf, this.self)
    if (u.uBlur) gl.uniform1f(u.uBlur, this.blur)
    if (u.uJacket) gl.uniform3fv(u.uJacket, this.jacket)
    if (u.uGlow) gl.uniform1f(u.uGlow, this.glow)
    return u
  }

  /** Draw some of the trees in a buffer. `model` counts three levels of detail for each kind. */
  standing(from: WebGLBuffer, model: number, first: number, n: number) {
    const gl = this.gl
    gl.bindVertexArray(this.props[model].vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, from)
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, INSTANCE_BYTES, first * INSTANCE_BYTES)
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, INSTANCE_BYTES, first * INSTANCE_BYTES + 16)
    this.elements(this.props[model].count, 0, n)
  }

  private elements(count: number, first = 0, instances = 0) {
    const gl = this.gl
    this.calls++
    this.tris += (count / 3) * (instances || 1)
    if (instances) gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, first, instances)
    else gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, first)
  }

  private instances(u: Uniforms, model: Mesh, first: number, n: number, kind: number) {
    if (!n) return
    const gl = this.gl
    gl.bindVertexArray(model.vao)
    // Attribute pointers read from whatever buffer is bound, so bind this one every time.
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instV)
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, INSTANCE_BYTES, first * INSTANCE_BYTES)
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, INSTANCE_BYTES, first * INSTANCE_BYTES + 16)
    gl.uniform1f(u.uFlap, kind === BIRD ? 1 : 0)
    gl.uniform1f(u.uTilt, TILTED.has(kind) ? 1 : 0)
    this.elements(model.count, 0, n)
  }

  private drawRider(name: string, game: Game) {
    const gl = this.gl,
      u = this.use(name)
    gl.uniform4fv(u.uBones, game.uni, U.rider, RIDER_BONES * 12)
    gl.bindVertexArray(this.bodies[0].vao)
    this.elements(this.bodies[0].count)
  }

  private drawFox(name: string, game: Game) {
    if (!game.draws[D.fox]) return
    const gl = this.gl,
      u = this.use(name)
    gl.uniform4fv(u.uBones, game.uni, U.fox, 156)
    gl.bindVertexArray(this.bodies[1].vao)
    this.elements(this.bodies[1].count)
  }

  /** Aim the rider's shadow map from the sun at the rider's belly, in whole texels so its edges stay still. */
  private aimSelf(f: Float32Array) {
    const [x, y, z] = f.subarray(U.sky, U.sky + 3),
      l = Math.hypot(x, z) || 1
    // Across, up and toward the sun.
    const across = [z / l, 0, -x / l],
      up = [y * across[2] - z * across[1], z * across[0] - x * across[2], x * across[1] - y * across[0]]
    const b = U.rider + 12 // the chest bone, which holds a point 1 m up the model
    const at = [0, 4, 8].map((r) => f[b + r + 3] + f[b + r + 1] * 0.95)
    const step = (2 * BODY_M) / BODY
    ;[across, up].forEach((axis, i) => {
      const mid = Math.round((axis[0] * at[0] + axis[1] * at[1] + axis[2] * at[2]) / step) * step
      this.self.set(
        axis.map((v) => v / (2 * BODY_M)),
        i * 4,
      )
      this.self[i * 4 + 3] = 0.5 - mid / (2 * BODY_M)
    })
    // Depth grows away from the sun, and takes in the ground far below a jump.
    const deep = 60,
      mid = x * at[0] + y * at[1] + z * at[2]
    this.self.set([-x / deep, -y / deep, -z / deep, (mid + 2.5) / deep], 8)
  }

  draw(game: Game, dt: number) {
    const gl = this.gl,
      f = game.uni,
      d = game.draws,
      level = LEVELS[this.level]
    this.calls = this.tris = 0
    this.far = level.far
    const air = game.hud.air
    const board = U.rider + 192
    this.rider = [f[board + 3], f[board + 7], f[board + 11], air]
    this.shade = f.subarray(U.shade, U.shade + 24)
    this.glow = f[U.sky + 3] * 0.1
    this.motion(f, dt)
    this.aimSelf(f)
    this.hill?.scenery.look(f)
    this.crowd?.gather(game)
    // The sun is not a point, so the shadow of a rider in the air is soft.
    this.blur = 0.007 + 0.014 * Math.min(air, 2)

    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f, 0, FRAME_FLOATS)
    let count = 0
    for (let i = 0; i < BINS + KINDS; i++) count += d[D.counts + i]
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instV)
    gl.bufferData(gl.ARRAY_BUFFER, INST_MAX * INSTANCE_BYTES, gl.DYNAMIC_DRAW)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, game.inst, 0, count * INST)
    const puffs = d[D.puffs]
    if (puffs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.puffV)
      gl.bufferData(gl.ARRAY_BUFFER, PUFFS * 48, gl.DYNAMIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, game.puffs, 0, puffs * 12)
    }
    this.trail(game)
    gl.activeTexture(gl.TEXTURE4)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, 64, gl.RGBA, gl.FLOAT, game.patch)

    // Shadows.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
    gl.viewport(0, 0, SHADOW, SHADOW)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.depthFunc(gl.LEQUAL)
    gl.disable(gl.BLEND)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.5, 2)
    // The shadow texture must not be bound for reading while it is being written.
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, null)
    let u = this.use('propD')
    let first = 0
    for (let i = 0; i < BINS; i++) first += d[D.counts + i]
    for (let kind = 0; kind < KINDS; kind++) {
      const n = d[D.shadow + kind]
      this.instances(u, this.props[kind * 3 + 1], first, n, kind)
      first += n
    }
    this.drawFox('skinD', game)
    this.crowd?.shadow(this.use)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bodyShadow)
    gl.viewport(0, 0, BODY, BODY)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    this.drawRider('riderD', game)
    gl.disable(gl.POLYGON_OFFSET_FILL)
    gl.bindTexture(gl.TEXTURE_2D, this.bodyTexture)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    // Solid things, near ones first.
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    this.hill?.behind(this.use)
    this.drawRider('rider', game)
    this.drawFox('skin', game)
    this.crowd?.draw(this.use)
    // Close props first, with the program that can dissolve them, then the rest.
    for (const close of [true, false]) {
      u = this.use(close ? 'close' : 'prop')
      first = 0
      for (let i = 0; i < BINS; i++) {
        const n = d[D.counts + i],
          kind = Math.floor(i / 3)
        if ((i % 3 === 0 && kind !== BIRD && !LAID.has(kind)) === close)
          this.instances(u, this.props[i], first, n, kind)
        first += n
      }
    }
    if (this.hill) {
      this.hill.lift(this.use)
      this.hill.trees(this.use, level.far * 2, level.detail)
      this.hill.draw(this.use, level.far * 2)
    }
    this.use(this.hill ? 'hillPatch' : 'patch')
    gl.bindVertexArray(this.patchVao)
    this.elements(this.patchCount)
    let near: boolean | null = null
    for (let i = 0; i < d[0]; i++) {
      const o = D.strips + i * 4,
        wants = d[o + 2] === 1
      if (wants !== near) {
        u = this.use(wants ? 'near' : 'strip')
        near = wants
      }
      const lod = this.stripLods[Math.min(d[o + 1], FAR_LOD)]
      gl.uniform2f(u.uAt, f[U.strips + i * 2], f[U.strips + i * 2 + 1])
      gl.bindVertexArray(this.strips[d[o]])
      this.elements(lod.count, lod.first)
    }
    gl.bindVertexArray(this.bare)
    gl.depthMask(false)
    if (!this.hill) {
      this.use('sky')
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    // Snow in the air.
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    if (puffs) {
      this.use('puff')
      gl.bindVertexArray(this.puffVao)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, puffs)
    }
    this.crowd?.mist(this.use)
    gl.bindVertexArray(this.bare)
    u = this.use('flake')
    gl.uniform3f(u.uCam, ...this.cam)
    gl.uniform3f(u.uRush, ...this.rush)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round((160 + 1500 * f[U.sky + 11]) * level.flakes))
    if (f[U.misc] > 0.02) {
      gl.disable(gl.DEPTH_TEST)
      this.use('lens')
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.depthMask(true)
    this.calls += 4
  }

  /** Draw a real mountain from wherever the camera has been put, while the ride stands still. */
  above(game: Game) {
    const gl = this.gl,
      { hill } = this
    if (!hill) return
    this.calls = this.tris = 0
    const level = LEVELS[this.level]
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, game.uni, 0, FRAME_FLOATS)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    hill.scenery.look(game.uni)
    hill.behind(this.use)
    this.drawRider('rider', game)
    this.crowd?.gather(game)
    this.crowd?.draw(this.use)
    hill.lift(this.use)
    hill.trees(this.use, level.far * 2, level.detail, true)
    hill.draw(this.use, level.far * 2)
  }

  /** The camera's motion through falling snow, in double precision. */
  private motion(f: Float32Array, dt: number) {
    const box = [18, 12, 18],
      wind = [1.1, -1.5, 0.6]
    const at = [0, 1, 2].map((i) => f[U.org + i] + f[U.eye + i]) as Triple
    const last = this.lastEye ?? at
    this.lastEye = at
    this.blow = this.blow.map((b, i) => b + wind[i] * dt) as Triple
    for (let i = 0; i < 3; i++) {
      const v = Math.max(-45, Math.min(45, (at[i] - last[i]) / Math.max(dt, 0.004)))
      this.rush[i] += ((wind[i] - v) * 0.011 - this.rush[i]) * 0.3
      const c = (at[i] - this.blow[i]) / box[i]
      this.cam[i] = c - Math.floor(c)
    }
  }
}
