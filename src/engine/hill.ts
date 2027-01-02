// Draws a real mountain: the country around it, the ground in squares that are finer close to the camera, and the
// trees beyond the few that the module looks after.

import { bogies, sheave } from './tower'
import { bullwheel, wheels } from './wheel'
import { lane } from './platform'
import { town } from './houses'
import { seats, still, travel } from './lift'
import { type Game, INST, RIDER_BONES, U } from './module'
import { HANGER } from './layout.gen'
import { Scenery } from './scenery'
import { footings, WALL_SIZE, WALL_SPAN } from './survey'
import { resortModule, Workspace } from './resort-module'
import { Shape } from './shape'
import { country, square, summit, textures } from './land'
import type { Resort } from './resort'
import type { Renderer } from './render'
import * as S from './shaders'

import carrierVert from './shaders/carrier.vert.glsl?raw'
import carrierFrag from './shaders/carrier.frag.glsl?raw'
import sills from './shaders/sills.glsl?raw'
import mapSource from './shaders/map.glsl?raw'
import road from './shaders/road.glsl?raw'
import groundVert from './shaders/ground.vert.glsl?raw'
import groundFrag from './shaders/ground.frag.glsl?raw'
import farVert from './shaders/far.vert.glsl?raw'
import farFrag from './shaders/far.frag.glsl?raw'

const terrain = mapSource + road + sills
const GROUND_VS = S.HEAD + mapSource + groundVert
const GROUND_FS = S.groundFs(terrain + groundFrag)
const FAR_VS = S.HEAD + farVert
const FAR_FS = S.HEAD + S.LIGHT + farFrag
const PATCH_VS = S.patchVs(true)
const PATCH_FS = S.patchFs(terrain)
const SKY_FS = S.skyFs(true)

interface Part {
  vao: WebGLVertexArrayObject
  count: number
  first: number
  copies: number
  offset: number
}

// Each batch has its own part. Both passes can read its position
// in the instance buffer without making a new list of tuples.
function copies(part: Part, first: number, n: number) {
  part.first = first
  part.copies = n
  return part
}

export class Hill {
  private readonly gl: WebGL2RenderingContext
  private readonly ground: WebGLVertexArrayObject
  private readonly corners: WebGLBuffer
  private readonly count: number
  readonly scenery: Scenery
  readonly passenger = new Float32Array(RIDER_BONES * 12)
  readonly gear: ReturnType<typeof travel>
  kit = 0
  private readonly far: WebGLVertexArrayObject
  private readonly peak: { vao: WebGLVertexArrayObject; count: number; x: number; z: number } | null
  private readonly houses: Part[]
  private readonly shells: Part[]
  private readonly buffer: WebGLBuffer
  private readonly lifts: { seat: number; stands: Part; entry: Part; exit: Part }[]
  private readonly opaque: Part[] = []
  private readonly fittings: Part[] = []
  private readonly moving: Part[] = []
  private readonly panes: Part[] = []
  private readonly pulley: Part
  private readonly rotor: Part
  private readonly seats: { near: Part; far: Part; panes?: Part }[]
  private readonly hooks: WebGLBuffer
  private readonly corner: [number, number]
  private readonly walls: number[] = []
  private wallX = Infinity
  private wallZ = Infinity
  private shaded = false

  constructor(
    private readonly r: Renderer,
    private readonly map: Resort,
    private readonly game: Game,
    saved?: Scenery,
  ) {
    this.gear = travel(r.body)
    const { kinds, of } = seats(map.lifts)
    // The full circuit has a fixed number of carriers.
    const capacities = kinds.map(() => 0)
    of.forEach((seat, i) => {
      const n = game.chairs(i, 0, -1).length / HANGER
      capacities[seat] += n
    })
    // Keep the exact set of solid trees across a graphics reset. The judge plants them at the same steps.
    this.scenery = saved ?? new Scenery(new WebAssembly.Instance(resortModule), map, capacities)
    const gl = (this.gl = r.gl)
    r.add({
      carrier: [S.HEAD + carrierVert, S.HEAD + S.LIGHT + S.BODY_SHADOW + sills + S.CEDAR + carrierFrag],
      carrierD: [S.HEAD + '#define SHADOW_PASS\n' + carrierVert, S.DEPTH_FS],
      ground: [GROUND_VS, GROUND_FS],
      far: [FAR_VS, FAR_FS],
      hillPatch: [PATCH_VS, PATCH_FS],
      hillSky: [S.SKY_VS, SKY_FS],
    })
    this.corner = [map.x0, map.z0]
    this.set(r.use('hillPatch'), 0)
    const horizon = country(map)
    this.textures(horizon)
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
      landscape = (v: Float32Array<ArrayBuffer>, ix: Uint32Array<ArrayBuffer>) =>
        this.object(v, ix, [
          [0, 3, 7, 0],
          [1, 4, 7, 3],
        ])
    this.far = landscape(horizon.v, horizon.ix)
    this.scenery.sky.set(horizon.bounds)
    if (map.peak) {
      const peak = summit(map.peak, map.base, workshop)
      this.scenery.sky.set(peak.bounds, horizon.bounds.length)
      this.peak = { vao: landscape(peak.v, peak.ix), count: peak.ix.length, x: peak.x, z: peak.z }
    } else this.peak = null
    gl.bindVertexArray(null)
    this.buffer = gl.createBuffer()
    this.hooks = gl.createBuffer()
    const part = (
      shape: Shape,
      id = 0,
      cuts?: number[],
      { towers, street }: { towers?: number[]; street?: boolean } = {},
    ) => {
      for (const p of shape.walls) this.walls.push(p)
      const { v, ix, parts } = shape.build(workshop, cuts, id)
      if (parts && !saved) this.scenery.addParts(parts, street)
      const vao = this.object(v, ix, [
        [0, 3, 10, 0],
        [1, 3, 10, 3],
        [2, 4, 10, 6],
      ])
      for (const at of [3, 4]) {
        gl.enableVertexAttribArray(at)
        gl.vertexAttribDivisor(at, 1)
      }
      // Keep one set of buffers per line. A visible ladder needs
      // only its own slice of the index buffer.
      if (towers) {
        let first = 0
        for (let i = 0; i < towers.length; i++) {
          const end = towers[i + 1] ?? shape.vertices
          let after = first
          while (after < ix.length && ix[after] < end) after++
          this.fittings.push({ vao, count: after - first, first: 0, copies: 1, offset: first })
          first = after
        }
      }
      return { vao, count: ix.length, first: 0, copies: 1, offset: 0 }
    }
    this.rotor = part(bullwheel())
    this.pulley = part(sheave())
    this.seats = kinds.map((model) => ({
      near: part(model.near),
      far: part(model.far),
      panes: model.panes && part(model.panes),
    }))
    let at = 0
    this.lifts = map.lifts.map((l, i) => {
      const cuts: number[] = []
      const n = l.line.length,
        middle = [0, 1, 2].map((a) => (l.line[a] + l.line[n - 3 + a]) / 2),
        far = Math.hypot(l.line[0] - middle[0], l.line[1] - middle[1], l.line[2] - middle[2]) + 40
      const ends = l.sheds.flatMap((s) => [s.x, s.floor + 1, s.z, Math.hypot(s.wide / 2, s.long / 2) + 17])
      const heads = bogies(l)
      this.scenery.heads.set(heads, at)
      at += heads.length
      this.scenery.hubs.set(wheels(l), i * 8)
      this.scenery.lifts.set([...middle, far, ...ends], 12 * i)
      const fine = { mesh: new Shape(), cuts: [] as number[] }
      const stands = part(still(l, map.lifts[i + 1], map.lifts, cuts, heads, fine), i, cuts)
      if (fine.cuts.length) part(fine.mesh, i, undefined, { towers: fine.cuts })
      return {
        seat: of[i],
        stands,
        entry: part(lane(map, l, 0)),
        exit: part(lane(map, l, 1)),
      }
    })
    this.shells = town(map.houses, true).map((shape, i) => part(shape, this.lifts.length + i, shape.cuts))
    this.houses = town(map.houses).map((shape, i) => part(shape, i, shape.cuts, { street: true }))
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

  private textures({ side, relief }: ReturnType<typeof country>) {
    const gl = this.gl,
      { cols, rows, heights, across } = this.map
    const make = (unit: number, inside: number, soft: boolean, w = cols, h = rows) => {
      gl.activeTexture(gl.TEXTURE0 + unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      const filter = soft ? gl.LINEAR : gl.NEAREST
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texStorage2D(gl.TEXTURE_2D, 1, inside, w, h)
    }
    // The survey will reuse these bytes for the strips below.
    make(13, gl.RGBA8, true, side, side)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, relief)
    const { far } = this.map,
      skip = Math.floor((far.cols - side) / 2) * far.step,
      u = this.r.use('far')
    gl.uniform1i(u.uCountry, 13)
    gl.uniform4f(u.uLand, far.x0 + skip, far.z0 + skip, 1 / (side * far.step), 0.5 / side)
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
    make(14, gl.RG16F, true, WALL_SIZE, WALL_SIZE)
    for (const name of ['ground', 'hillPatch', 'carrier']) gl.uniform1i(this.r.use(name).uSill, 14)
  }

  /** Keep the square on the same grid as it moves. Refresh only
   * after the camera has travelled at least six metres. */
  private foot(f: Float32Array) {
    const x = f[U.org] + f[U.eye],
      z = f[U.org + 2] + f[U.eye + 2]
    if (Math.max(Math.abs(x - this.wallX), Math.abs(z - this.wallZ)) < WALL_SPAN / 6) return
    const unit = WALL_SPAN / 12
    this.wallX = Math.round(x / unit) * unit
    this.wallZ = Math.round(z / unit) * unit
    const y = Math.round(f[U.org + 1] + f[U.eye + 1])
    const patch = footings(this.map, this.walls, this.wallX, y, this.wallZ)
    if (!patch && !this.shaded) return
    const gl = this.gl
    this.shaded = !!patch
    if (patch) {
      gl.activeTexture(gl.TEXTURE14)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WALL_SIZE, WALL_SIZE, gl.RG, gl.FLOAT, patch)
    }
    for (const name of ['ground', 'hillPatch', 'carrier']) {
      const u = this.r.use(name)
      gl.uniform4f(u.uFoot, this.wallX, y, this.wallZ, patch ? 1 / WALL_SPAN : 0)
    }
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
    this.r.calls++
    this.r.tris++
    gl.depthMask(true)
    const u = use('far')
    gl.uniform2f(u.uRange, 20, 60_000)
    gl.bindVertexArray(this.far)
    const { peak, scenery } = this,
      { spans } = scenery,
      end = scenery.horizon(f, peak?.x ?? 0, peak?.z ?? 0)
    for (let i = 1; i < end; i += 2) {
      const count = spans[i + 1]
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, spans[i] * 4)
      this.r.calls++
      this.r.tris += count / 3
    }
    if (peak && spans[0]) {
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

  /** Both the rider and the shadow get the same boots. */
  seat() {
    this.kit = 0
    const g = this.game
    if (!g.onFoot) return
    this.passenger.set(g.uni.subarray(U.rider, U.rider + this.passenger.length))
    this.kit = g.onBench(this.passenger)
  }

  /** The clear panes share their car's instances. Draw these only
   * after the mountain, the passengers and both seats. */
  glass(use: Renderer['use']) {
    if (!this.panes.length) return
    const gl = this.gl
    use('carrier')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hooks)
    for (const part of this.panes) this.group(part)
  }

  private group(part: Part, offset = part.offset, count = part.count) {
    const gl = this.gl,
      { first, copies: n } = part
    gl.bindVertexArray(part.vao)
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, first * 32)
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, first * 32 + 16)
    gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, offset * 2, n)
    this.r.calls++
    this.r.tris += (count / 3) * n
  }

  /** One list and one upload for both the sun and the camera. */
  gather() {
    const gl = this.gl,
      f = this.game.uni,
      position = this.game.liftPosition,
      lift = Math.floor(position),
      chair = position < 0 ? -1 : position % 1,
      scene = this.scenery
    this.foot(f)
    scene.buildings(f)
    const draws = this.opaque
    draws.length = 0
    this.moving.length = 0
    this.lifts.forEach(({ seat, stands, entry, exit }, i) => {
      const visible = scene.visible[i]
      if (!visible) return
      if (visible & 2 && entry.count) draws.push(entry)
      if (visible & 4 && exit.count) draws.push(exit)
      if (stands.count) draws.push(stands)
      scene.hang(seat, this.game.chairs(i, f[U.misc + 3], i === lift ? chair : -1))
    })
    // Close and distant models share one upload. Both ranges
    // are in ascending order, so we can close each gap in place.
    this.panes.length = 0
    if (scene.wheelCount) this.moving.push(copies(this.rotor, 1, scene.wheelCount))
    let used = 1 + scene.wheelCount
    if (scene.sheaveCount) {
      this.moving.push(copies(this.pulley, used, scene.sheaveCount))
      used += scene.sheaveCount
    }
    const { nearTowers } = scene
    for (let i = 1; i <= nearTowers[0]; i++) this.moving.push(this.fittings[nearTowers[i]])
    this.seats.forEach((shape, i) => {
      const n = scene.hanging[2 * i],
        far = scene.hanging[2 * i + 1]
      if (n) {
        scene.hooks.copyWithin(used * INST, scene.starts[i] * INST, (scene.starts[i] + n) * INST)
        if (shape.panes) this.panes.push(copies(shape.panes, used, n))
        this.moving.push(copies(shape.near, used, n))
        used += n
      }
      if (far) {
        const end = scene.starts[i + 1]
        scene.hooks.copyWithin(used * INST, (end - far) * INST, end * INST)
        draws.push(copies(shape.far, used, far))
        used += far
      }
    })
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hooks)
    gl.bufferData(gl.ARRAY_BUFFER, scene.hooks, gl.DYNAMIC_DRAW, 0, used * INST)
  }

  /** The roofs and towers in the light's box can be behind us. */
  shadow(use: Renderer['use']) {
    const scene = this.scenery
    const n = scene.cast(this.game.uni)
    if (!n && !this.moving.length) return
    const gl = this.gl
    use('carrierD')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hooks)
    for (let i = 0; i < n * 3; i += 3) {
      const index = scene.shadows[i]
      const part = index < this.lifts.length ? this.lifts[index].stands : this.shells[index - this.lifts.length]
      this.group(part, scene.shadows[i + 1], scene.shadows[i + 2])
    }
    for (const part of this.moving) this.group(part)
  }

  lift(use: Renderer['use']) {
    const gl = this.gl
    use('carrier')
    gl.bindBuffer(gl.ARRAY_BUFFER, this.hooks)
    const { street, streetCount } = this.scenery
    for (let i = 0; i < streetCount * 3; i += 3) this.group(this.houses[street[i]], street[i + 1], street[i + 2])
    for (const part of this.opaque) this.group(part)
    for (const part of this.moving) this.group(part)
  }
}
