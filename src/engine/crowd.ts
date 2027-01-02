// Draws the other riders on a resort. The near ones get better models, and the nearest few a shadow. others.ts says where
// they are.

import type { Hill } from './hill'
import { travel } from './lift'
import { NEIGHBOURS } from './layout.gen'
import { JACKETS } from './jackets'
import { OTHER_PUFFS, RIDER_FLOATS, U, type Game } from './module'
import type { Other, Others } from './others'
import { BONES } from './pose'
import type { Renderer } from './render'
import { riderFs, riderVs } from './rider'
import { Workspace } from './resort-module'
import { simplify } from './simple'

// After the bones, the two colours each have a spare lane for opacity and wind.
const STRIDE = BONES + 8
const coats = JACKETS.map(([body, shoulders]) => Float32Array.of(...body, 0, ...shoulders, 0))
const CELLS = [0.02, 0.04, 0.06] // metres to a cell of each model

interface Drawn {
  r: Other
  shadow: boolean
  seen: boolean
  model: number
  bones: Float32Array
}

export class Crowd {
  /** Those in the picture and those with a shadow, nearest first. */
  private readonly drawn: Drawn[] = []
  private blend = false
  private readonly batch: Float32Array
  private readonly limit: number
  private readonly available: Other[] = []
  private readonly models: { vao: WebGLVertexArrayObject; count: number; gear: ReturnType<typeof travel> }[]
  /** The snow that they throw, as the module writes it. */
  puffs: Float32Array<ArrayBuffer> = new Float32Array(0)
  private readonly snow: { vao: WebGLVertexArrayObject; buffer: WebGLBuffer }

  constructor(
    private readonly r: Renderer,
    private readonly others: Others,
    private readonly hill: Hill,
  ) {
    const { gl } = r,
      { v, ix } = r.body
    // Leave room for the frame uniforms. Smaller devices can draw the same list in shorter groups.
    const vectors = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) as number
    this.limit = Math.max(1, Math.min(12, Math.floor((vectors - 32) / (STRIDE / 4))))
    this.batch = new Float32Array(STRIDE * this.limit)
    r.add({
      other: [riderVs(false, this.limit), riderFs(false, true)],
      otherD: [riderVs(true, this.limit), riderFs(true, true)],
    })
    // Each upload finishes before the next model fills the same two arrays.
    const work = new Workspace()
    this.models = CELLS.map((cell) => {
      const m = simplify(v, ix, cell, work),
        vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW)
      ;[3, 3, 4, 3, 2].reduce((from, size, at) => {
        gl.enableVertexAttribArray(at)
        gl.vertexAttribPointer(at, size, gl.FLOAT, false, RIDER_FLOATS * 4, from * 4)
        return from + size
      }, 0)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ix, gl.STATIC_DRAW)
      const gear = travel(m)
      return { vao, count: gear[0].count, gear }
    })
    this.snow = { vao: gl.createVertexArray(), buffer: gl.createBuffer() }
    gl.bindVertexArray(this.snow.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.snow.buffer)
    ;[4, 4, 3].forEach((size, at) => {
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 48, at * 16)
      gl.vertexAttribDivisor(at, 1)
    })
    gl.bindVertexArray(null)
  }

  /** Choose who is drawn in this picture, and how. */
  gather(game: Game) {
    const f = game.uni,
      ox = f[U.org],
      oy = f[U.org + 1],
      oz = f[U.org + 2],
      scene = this.hill.scenery,
      { people, riders } = scene,
      { available } = this
    this.blend = false
    available.length = 0
    for (const r of this.others.all.values()) {
      if (!r.here || r.inside || r.opacity <= 0.01) continue
      people.set(r.at, available.length * 3)
      available.push(r)
      if (available.length === NEIGHBOURS) break
    }
    const n = scene.crowd(available.length, this.r.quality.riders)
    for (let i = 0; i < n; i++) {
      const o = 4 * i,
        r = available[riders[o]],
        bones = r.bones(ox, oy, oz)
      const d = (this.drawn[i] ??= { r, model: 0, seen: false, shadow: false, bones })
      d.r = r
      d.bones = bones
      d.model = riders[o + 1]
      d.seen = !!riders[o + 2]
      d.shadow = !!riders[o + 3] && r.opacity >= 0.5
      if (d.seen && r.opacity < 1) this.blend = true
    }
    this.drawn.length = n
  }

  private send(location: WebGLUniformLocation | null, model: number, n: number) {
    const { gl } = this.r,
      { vao, gear } = this.models[Math.floor(model / 3)],
      { count, first } = gear[model % 3]
    gl.uniform4fv(location, this.batch, 0, n * STRIDE)
    gl.bindVertexArray(vao)
    gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, first, n)
    this.r.calls++
    this.r.tris += (count / 3) * n
  }

  // Keep the nearest riders first, including those crossing the view.
  private groups(use: Renderer['use'], pass: 'shadow' | 'solid' | 'crossing') {
    const shadow = pass === 'shadow'
    let n = 0,
      model = 0,
      location: WebGLUniformLocation | null = null
    for (const d of this.drawn) {
      if (!(shadow ? d.shadow : d.seen)) continue
      const fading = d.r.opacity < 1
      if (!shadow && fading !== (pass === 'crossing')) continue
      const next = 3 * (shadow ? Math.max(d.model, 1) : d.model) + d.r.kit
      if (!location) location = use(shadow ? 'otherD' : 'other').uBones
      if (n && (model !== next || n === this.limit)) {
        this.send(location, model, n)
        n = 0
      }
      model = next
      const at = n * STRIDE
      this.batch.set(d.bones, at)
      if (!shadow) {
        this.batch.set(coats[d.r.colour], at + BONES)
        this.batch[at + BONES + 3] = d.r.opacity
      }
      this.batch[at + STRIDE - 1] = Math.hypot(...d.r.v)
      n++
    }
    if (n) this.send(location, model, n)
  }

  shadow(use: Renderer['use']) {
    this.groups(use, 'shadow')
  }

  draw(use: Renderer['use']) {
    this.groups(use, 'solid')
  }

  /** Draw friends crossing the view once the snow behind them is in place. */
  crossing(use: Renderer['use']) {
    if (!this.blend) return
    const { gl } = this.r
    // Keep nearer faces from showing the inside of a jacket.
    gl.depthMask(true)
    this.groups(use, 'crossing')
    gl.depthMask(false)
  }

  /** The snow in the air, which is see-through and so comes last. */
  mist(use: Renderer['use']) {
    const { gl } = this.r,
      n = this.puffs.length / 12
    if (!n) return
    gl.bindBuffer(gl.ARRAY_BUFFER, this.snow.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, OTHER_PUFFS * 48, gl.DYNAMIC_DRAW)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.puffs)
    use('puff')
    gl.bindVertexArray(this.snow.vao)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    this.r.calls++
    this.r.tris += n * 2
  }
}
