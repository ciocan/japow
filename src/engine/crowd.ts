// Draws the other riders on a resort. The near ones get better models, and the nearest few a shadow. others.ts says where
// they are.

import type { Hill } from './hill'
import { NEIGHBOURS } from './layout.gen'
import { JACKETS } from './jackets'
import { OTHER_PUFFS, RIDER_FLOATS, U, type Game } from './module'
import type { Other, Others } from './others'
import { BONES, stand } from './pose'
import { LEVELS, type Renderer } from './render'
import { riderFs, riderVs } from './rider'
import { simplify } from './simple'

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
  private drawn: Drawn[] = []
  private readonly available: Other[] = []
  private readonly spare: Float32Array[] = []
  private readonly models: { vao: WebGLVertexArrayObject; count: number }[]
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
    r.add({
      other: [riderVs(false, true), riderFs(false, true)],
      otherD: [riderVs(true, true), riderFs(true, true)],
    })
    this.models = CELLS.map((cell) => {
      const m = simplify(v, ix, cell),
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
      return { vao, count: m.ix.length }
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
      [ox, oy, oz] = f.subarray(U.org, U.org + 3),
      scene = this.hill.scenery,
      { people, riders } = scene,
      { available } = this
    for (const d of this.drawn) this.spare.push(d.bones)
    this.drawn.length = available.length = 0
    for (const r of this.others.all.values()) {
      if (!r.here || r.inside) continue
      people.set(r.at, available.length * 3)
      available.push(r)
      if (available.length === NEIGHBOURS) break
    }
    const n = scene.crowd(available.length, LEVELS[this.r.level].riders)
    for (let i = 0; i < n; i++) {
      const o = 4 * i,
        r = available[riders[o]],
        bones = this.spare.pop() ?? new Float32Array(BONES)
      stand(r.parts, r.at[0] - ox, r.at[1] - oy, r.at[2] - oz, bones)
      this.drawn.push({ r, model: riders[o + 1], seen: !!riders[o + 2], shadow: !!riders[o + 3], bones })
    }
  }

  private one({ r, model, bones }: Drawn, u: Record<string, WebGLUniformLocation | null>) {
    const { gl } = this.r,
      { vao, count } = this.models[model]
    gl.uniform4fv(u.uBones, bones)
    gl.uniform1f(u.uWind, Math.hypot(...r.v))
    gl.bindVertexArray(vao)
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0)
    this.r.calls++
    this.r.tris += count / 3
  }

  /** Into the shadow map that everything around the player shares. */
  shadow(use: Renderer['use']) {
    const some = this.drawn.filter((d) => d.shadow)
    if (!some.length) return
    const u = use('otherD')
    for (const d of some) this.one({ ...d, model: Math.max(d.model, 1) }, u)
  }

  draw(use: Renderer['use']) {
    if (!this.drawn.length) return
    const { gl } = this.r,
      u = use('other')
    for (const d of this.drawn) {
      if (!d.seen) continue
      gl.uniform3fv(u.uJacket, JACKETS[d.r.colour].flat())
      this.one(d, u)
    }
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
  }
}
