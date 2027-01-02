// WebGL2 renderer. It owns GPU resources only; Blood decides what is drawn and where.

import { Exposure } from './exposure'
import type { Crowd } from './crowd'
import type { Hill } from './hill'
import { drawMarks, riderFs, riderVs } from './rider'
import { JACKETS } from './jackets'
import * as S from './shaders'
import {
  FORWARD_STANCE,
  RIGHT_FOOT,
  POWDER_NOSE,
  TAPERED_TAIL,
  SET_BACK,
  STRIP_FLOATS,
  INST,
  INST_MAX,
  STRIPS,
  TRAIL_N,
  U,
  D,
  KINDS,
  PICTURE,
  PIC,
  BODY_TEXELS as BODY,
  PUFFS,
  RIDER_BONES,
  RIDER_FLOATS,
  type Game,
  type Model,
} from './module'

const FAR_LOD = 2
const INSTANCE_BYTES = INST * 4,
  FRAME_FLOATS = U.lamp + 8 // the part of the uniform block the shaders read
const STRIDE = 10
const SHADOW = 1024

type Uniforms = Record<string, WebGLUniformLocation | null>
interface Pass {
  p: WebGLProgram
  u: Uniforms
}
interface Mesh {
  vao: WebGLVertexArrayObject
  count: number
}

export class Renderer {
  readonly gl: WebGL2RenderingContext
  film!: Exposure
  private manualDepth = false
  readonly p: Record<string, Pass> = {}
  level = 0
  private readonly settings: number
  quality!: { far: number; detail: number; flakes: number; riders: number[]; spray: number }
  aspect = 1
  calls = 0
  tris = 0
  /** Set these after a cut, so that nothing carries over from the last run. */
  freshTrail = true
  freshEye = true
  private readonly drift: number
  private far = 0
  private closeReady = false
  private frameBuffer!: WebGLBuffer
  private shadow!: WebGLFramebuffer
  private shadowTexture!: WebGLTexture
  private bodyShadow!: WebGLFramebuffer
  private bodyTexture!: WebGLTexture
  private stripLods!: { first: number; count: number }[]
  private stripV!: WebGLBuffer
  private strips!: WebGLVertexArrayObject[]
  private patchVao!: WebGLVertexArrayObject
  private patchCount = 0
  private instV!: WebGLBuffer
  private puffV!: WebGLBuffer
  private props!: Mesh[]
  private bodies!: Mesh[]
  private riderV!: WebGLBuffer
  private fitted = 0
  /** The player's model, for the ones that the others get. */
  body!: Model
  private puffVao!: WebGLVertexArrayObject
  bare!: WebGLVertexArrayObject
  /** A real mountain to draw instead of the strips. */
  hill: Hill | null = null
  tracks?: () => void
  ghost?: { opacity: number; body: Float32Array }
  /** The others on it. */
  crowd: Crowd | null = null
  /** What the player wears: two colours, one after the other. */
  jacket: number[] = JACKETS[0].flat()

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly game: Game,
    private readonly lifts = false,
  ) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    })
    if (!gl) throw new Error('This browser has no WebGL2.')
    this.gl = gl
    this.settings = game.reserve(9 * 8)
    this.drift = game.reserve(game.e.jp_drift_size())
    this.prepare()
  }

  /** A restored context keeps the canvas but loses every program and buffer. */
  prepare() {
    this.film = new Exposure(this.gl)
    this.textures(this.game)
    this.manualDepth = this.checkShadow()
    this.programs()
    this.terrain()
    this.models(this.game, this.lifts)
    this.closeReady = false
    this.freshTrail = true
    this.freshEye = true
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
      gl.shaderSource(
        s,
        this.manualDepth ? src.replace('#version 300 es\n', '#version 300 es\n#define MANUAL_DEPTH\n') : src,
      )
      gl.compileShader(s)
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    return p
  }

  // A complete depth map can still return black for every comparison.
  // Read one pixel before loading the scene. The ride has no readback.
  private checkShadow() {
    const gl = this.gl,
      pixel = new Uint8Array(4)
    const p = this.program(
      `#version 300 es
       void main() {
         vec2 p=vec2(gl_VertexID==1 ? 3.0 : -1.0, gl_VertexID==2 ? 3.0 : -1.0);
         gl_Position=vec4(p,0.0,1.0);
       }`,
      `#version 300 es
       precision highp float;
       uniform highp sampler2DShadow depth;
       out vec4 result;
       void main() {
         result=vec4(texture(depth,vec3(0.5,0.5,0.25)),texture(depth,vec3(0.5,0.5,0.75)),1.0,1.0);
       }`,
    )
    if (gl.getProgramParameter(p, gl.LINK_STATUS)) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow)
      gl.clearDepth(0.5)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.clearDepth(1)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.useProgram(p)
      gl.uniform1i(gl.getUniformLocation(p, 'depth'), 2)
      gl.viewport(0, 0, 1, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      gl.useProgram(null)
    }
    for (const s of gl.getAttachedShaders(p) ?? []) gl.deleteShader(s)
    gl.deleteProgram(p)
    if (pixel[0] === 255 && !pixel[1] && pixel[2] === 255) return false
    // Keep the same depth maps. The shader does the four comparisons
    // before averaging, just as a working linear sampler would.
    for (const unit of [2, 5]) {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.NONE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    }
    return true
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
      display: [S.SKY_VS, S.DISPLAY_FS],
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
      uScene: 11,
      uPeak: 12,
      uCedar: 15,
      uSilhouette: 16,
      uOccluder: 17,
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
      if (u.uScale) gl.uniform1f(u.uScale, this.film.scale)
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
    for (const kind of [0, 1, 3]) {
      make(kind === 3 ? 15 : kind, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, game.texture(kind))
      gl.generateMipmap(gl.TEXTURE_2D)
      if (aniso && kind === 0) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4)
    }
    make(12, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, game.texture(2))
    gl.generateMipmap(gl.TEXTURE_2D)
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
    // Read the distance to the blocker through a second sampler.
    // The depth attachment and the comparison sampler stay the same.
    const raw = gl.createSampler()
    if (!raw) throw new Error('The graphics were lost while the page was loading.')
    gl.samplerParameteri(raw, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    gl.samplerParameteri(raw, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.samplerParameteri(raw, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.samplerParameteri(raw, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.samplerParameteri(raw, gl.TEXTURE_COMPARE_MODE, gl.NONE)
    gl.bindSampler(16, raw)
    gl.bindSampler(17, raw)
    gl.activeTexture(gl.TEXTURE17)
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture)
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
    const { ix, lods } = this.game.stripMesh()
    this.stripLods = lods
    this.stripV = this.buffer(gl.ARRAY_BUFFER, STRIPS * STRIP_FLOATS * 4)
    const indices = this.buffer(gl.ELEMENT_ARRAY_BUFFER, ix)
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
    const { v: at, ix: pix } = this.game.patchMesh()
    this.patchVao = gl.createVertexArray()
    gl.bindVertexArray(this.patchVao)
    this.buffer(gl.ARRAY_BUFFER, at)
    this.attrib(0, 2, 2, 0)
    this.buffer(gl.ELEMENT_ARRAY_BUFFER, pix)
    this.patchCount = pix.length
    gl.bindVertexArray(null)
  }

  /** The index buffer and all other clothing are shared between setups. */
  equip(mode: number) {
    const changed = mode & (FORWARD_STANCE | RIGHT_FOOT | POWDER_NOSE | TAPERED_TAIL | SET_BACK)
    if (this.fitted === changed) return
    const v = this.game.fit(this.body.v, mode),
      gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, this.riderV)
    gl.bufferSubData(gl.ARRAY_BUFFER, this.body.v.byteLength - v.byteLength, v)
    this.fitted = changed
  }

  private models(game: Game, lifts: boolean) {
    const gl = this.gl
    this.instV = this.buffer(gl.ARRAY_BUFFER, INST_MAX * INSTANCE_BYTES)
    this.puffV = this.buffer(gl.ARRAY_BUFFER, PUFFS * 48)
    this.props = []
    for (let kind = 0; kind < KINDS; kind++) {
      for (let lod = 0; lod < 3; lod++) {
        if (lod && !game.e.jp_simplifies(kind)) {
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
        const end = m.verts * 10
        if (m.v.length > end) {
          this.attrib(5, 4, 10, end)
          this.attrib(6, 3, 10, end + 4)
          this.attrib(7, 3, 10, end + 7)
        }
        this.buffer(gl.ELEMENT_ARRAY_BUFFER, m.ix)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instV)
        this.attrib(3, 4, INST, 0, 1)
        this.attrib(4, 4, INST, 4, 1)
        this.props.push({ vao, count: m.indices })
      }
    }
    this.bodies = ([0, 1] as const).map((who) => {
      const m = game.body(!who && lifts ? 2 : who),
        floats = who === 0 ? RIDER_FLOATS : 13
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      const vertices = this.buffer(gl.ARRAY_BUFFER, m.v)
      if (who === 0) this.riderV = vertices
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
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight,
      { e } = this.game
    e.jp_quality(this.level, w, h, devicePixelRatio || 1, this.settings, 9)
    const [cw, ch, far, detail, flakes, high, middle, low, spray] = new Float64Array(e.memory.buffer, this.settings, 9)
    this.quality = { far, detail, flakes, riders: [high, middle, low], spray }
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw
      this.canvas.height = ch
    }
    this.film.resize(cw, ch)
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
    if (u.uRider) gl.uniform4fv(u.uRider, this.game.picture, PIC.rider, 4)
    if (u.uPlates) gl.uniform4fv(u.uPlates, this.game.uni, U.plates, 8)
    if (u.uShade) gl.uniform4fv(u.uShade, this.game.uni, U.shade, 24)
    if (u.uFar) gl.uniform1f(u.uFar, this.far)
    if (u.uSelf) gl.uniform4fv(u.uSelf, this.game.picture, PIC.self, 12)
    if (u.uBlur) gl.uniform1f(u.uBlur, this.game.picture[PIC.blur])
    if (u.uJacket) gl.uniform3fv(u.uJacket, this.jacket)
    if (u.uSource) {
      const f = this.game.uni
      gl.uniform4fv(u.uSource, f, U.sources, 4 + 8 * f[U.sources])
    }
    if (u.uGlow) gl.uniform1f(u.uGlow, this.game.picture[PIC.glow])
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

  private batches(name: string, start: number, end: number) {
    if (start === end) return
    const u = this.use(name),
      gl = this.gl,
      p = this.game.picture
    for (let i = start; i < end; i += 4) {
      const model = this.props[p[i]],
        first = p[i + 1],
        n = p[i + 2],
        motion = p[i + 3]
      gl.bindVertexArray(model.vao)
      // Attribute pointers read from whatever buffer is bound, so bind this one every time.
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instV)
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, INSTANCE_BYTES, first * INSTANCE_BYTES)
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, INSTANCE_BYTES, first * INSTANCE_BYTES + 16)
      gl.uniform1f(u.uFlap, motion === 1 ? 1 : 0)
      gl.uniform1f(u.uTilt, motion === 2 ? 1 : 0)
      this.elements(model.count, 0, n)
    }
  }

  private drawRider(name: string, game: Game) {
    const gl = this.gl,
      u = this.use(name)
    const hill = this.hill
    if (hill?.kit) gl.uniform4fv(u.uBones, hill.passenger)
    else gl.uniform4fv(u.uBones, game.uni, U.rider, RIDER_BONES * 12)
    this.riderBody(hill?.kit ?? 0)
  }

  private riderBody(kit: number) {
    this.gl.bindVertexArray(this.bodies[0].vao)
    if (this.hill) {
      const { count, first } = this.hill.gear[kit]
      this.elements(count, first)
    } else this.elements(this.bodies[0].count)
  }

  private drawFox(name: string, game: Game) {
    if (!game.draws[D.fox]) return
    const gl = this.gl,
      u = this.use(name)
    gl.uniform4fv(u.uBones, game.uni, U.fox, 156)
    gl.bindVertexArray(this.bodies[1].vao)
    this.elements(this.bodies[1].count)
  }

  /** The view from above needs these shadows, but none of the picture behind the map. */
  shade(game: Game, dt: number) {
    const gl = this.gl,
      f = game.uni,
      d = game.draws,
      level = this.quality
    this.calls = this.tris = 0
    this.far = level.far
    const p = game.picture
    game.e.jp_picture(
      this.drift,
      f.byteOffset,
      f.length,
      d.byteOffset,
      d.length,
      dt,
      Number(this.freshEye),
      level.flakes,
      p.byteOffset,
      PICTURE,
      game.patch.byteOffset,
      game.patch.byteLength / 8,
    )
    this.freshEye = false
    this.hill?.seat()
    this.hill?.scenery.look(f)
    this.hill?.gather()
    this.crowd?.gather(game)

    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, f, 0, FRAME_FLOATS)
    const count = p[PIC.count]
    // A length of zero sends the whole array.
    if (count) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instV)
      gl.bufferData(gl.ARRAY_BUFFER, INST_MAX * INSTANCE_BYTES, gl.DYNAMIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, game.inst, 0, count * INST)
    }
    const puffs = d[D.puffs]
    if (puffs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.puffV)
      gl.bufferData(gl.ARRAY_BUFFER, PUFFS * 48, gl.DYNAMIC_DRAW)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, game.puffs, 0, puffs * 12)
    }
    this.trail(game)
    if (p[PIC.column] < 0) {
      gl.activeTexture(gl.TEXTURE4)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 32, 64, gl.RGBA, gl.FLOAT, game.patch)
    }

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
    gl.activeTexture(gl.TEXTURE17)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.activeTexture(gl.TEXTURE16)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, null)
    this.batches('propD', PIC.batches, p[PIC.shadow])
    this.drawFox('skinD', game)
    this.crowd?.shadow(this.use)
    this.hill?.shadow(this.use)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bodyShadow)
    gl.viewport(0, 0, BODY, BODY)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    this.drawRider('riderD', game)
    gl.disable(gl.POLYGON_OFFSET_FILL)
    gl.bindTexture(gl.TEXTURE_2D, this.bodyTexture)
    gl.activeTexture(gl.TEXTURE16)
    gl.bindTexture(gl.TEXTURE_2D, this.bodyTexture)
    gl.activeTexture(gl.TEXTURE17)
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTexture)
  }

  draw(game: Game, dt: number) {
    this.shade(game, dt)
    const gl = this.gl,
      f = game.uni,
      d = game.draws,
      p = game.picture,
      puffs = d[D.puffs],
      level = this.quality
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.film.target)

    // Solid things, near ones first.
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    this.hill?.behind(this.use)
    this.drawRider('rider', game)
    this.drawFox('skin', game)
    this.crowd?.draw(this.use)
    // Close props first, with the program that can dissolve them, then the rest.
    this.batches('close', p[PIC.shadow], p[PIC.close])
    this.batches('prop', p[PIC.close], p[PIC.solid])
    // WebKit can pause at the first course flag as it compiles the close shader.
    // Use one hidden triangle of the last mesh if nothing is close yet.
    if (!this.closeReady && p[PIC.shadow] < p[PIC.solid]) {
      this.closeReady = true
      if (p[PIC.shadow] === p[PIC.close]) {
        this.use('close')
        gl.depthFunc(gl.NEVER)
        this.elements(3, 0, 1)
        gl.depthFunc(gl.LEQUAL)
      }
    }
    if (this.hill) {
      this.hill.lift(this.use)
      this.hill.trees(this.use, level.far * 2, level.detail)
      this.hill.draw(this.use, level.far * 2)
    }
    let u = this.use(this.hill ? 'hillPatch' : 'patch')
    gl.uniform2i(u.uOffset, Math.max(p[PIC.column], 0), p[PIC.row])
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
      this.calls++
      this.tris++
    }

    // Snow in the air.
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    this.tracks?.()
    this.crowd?.crossing(this.use)
    if (this.ghost?.opacity) {
      const ghost = this.use('ghost')
      gl.uniform4fv(ghost.uBones, this.ghost.body)
      gl.uniform1f(ghost.uFade, this.ghost.opacity)
      this.riderBody(0)
    }
    this.hill?.glass(this.use)
    if (puffs) {
      this.use('puff')
      gl.bindVertexArray(this.puffVao)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, puffs)
      this.calls++
      this.tris += puffs * 2
    }
    this.crowd?.mist(this.use)
    gl.bindVertexArray(this.bare)
    u = this.use('flake')
    gl.uniform3fv(u.uCam, p, PIC.cam, 3)
    gl.uniform3fv(u.uRush, p, PIC.rush, 3)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, p[PIC.flakes])
    this.calls++
    this.tris += p[PIC.flakes] * 2
    if (p[PIC.lens]) {
      gl.disable(gl.DEPTH_TEST)
      this.use('lens')
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      this.calls++
      this.tris++
    }
    gl.depthMask(true)
    this.present()
  }

  private present() {
    const { gl, film } = this
    film.resolve()
    film.release()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(this.bare)
    this.use('display')
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.calls++
    this.tris++
  }

  /** Draw a real mountain from wherever the camera has been put, while the ride stands still. */
  above(game: Game) {
    const gl = this.gl,
      { hill } = this
    if (!hill) return
    this.calls = this.tris = 0
    const level = this.quality
    game.uni[U.basis + 11] = level.detail
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, game.uni, 0, FRAME_FLOATS)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.film.target)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    hill.seat()
    hill.scenery.look(game.uni)
    hill.gather()
    hill.behind(this.use)
    this.drawRider('rider', game)
    this.crowd?.gather(game)
    this.crowd?.draw(this.use)
    hill.lift(this.use)
    hill.trees(this.use, level.far * 2, level.detail, true)
    // The survey fades into the country along its rim. Keep writing
    // depth until the glass, which is the only transparent lift part.
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    hill.draw(this.use, level.far * 2)
    gl.depthMask(false)
    hill.glass(this.use)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    this.present()
  }
}
