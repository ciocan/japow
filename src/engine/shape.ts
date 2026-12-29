// Puts simple models together from faces, boxes and bars, for what people have built on a real mountain.

import type { Workspace } from './resort-module'

export type Triple = [number, number, number]

/** A linear colour. The last number is the material, as the shader for solid things numbers it. */
export type Paint = [...Triple, number]

export const SNOW: Paint = [0.9, 0.92, 0.95, 1]

/** A model being put together, in the layout that the game's own models have. */
export class Shape {
  private readonly plan: number[] = []
  vertices = 0

  /** Give Blood the model in one go. WebGL copies both arrays before another model reuses them. */
  build(work: Workspace) {
    const n = this.vertices
    if (!n) return { v: new Float32Array(), ix: new Uint16Array() }
    if (n > 65535) throw new Error('Too many vertices in a resort model')
    const room = n * 6,
      start = work.reserve(this.plan.length * 8 + n * 40 + room * 2),
      vertices = start + this.plan.length * 8,
      indices = vertices + n * 40
    new Float64Array(work.buffer, start, this.plan.length).set(this.plan)
    const count = work.e.jp_mesh(start, this.plan.length, vertices, n, indices, room)
    if (!count) throw new Error('Incomplete resort model')
    return { v: new Float32Array(work.buffer, vertices, n * 10), ix: new Uint16Array(work.buffer, indices, count) }
  }

  face(corners: Triple[], paint: Paint) {
    this.plan.push(0, ...paint, ...corners[0], ...corners[1], ...corners[2], ...corners[3])
    this.vertices += 4
  }

  box(at: Triple, x: Triple, y: Triple, z: Triple, paint: Paint, top = 1) {
    this.plan.push(1, ...paint, ...at, ...x, ...y, ...z, top)
    this.vertices += 24
  }

  bar(points: Triple[], radius: number, paint: Paint, sides = 5) {
    this.plan.push(2, ...paint, points.length, sides, radius)
    for (const point of points) this.plan.push(...point)
    this.vertices += points.length * sides
  }

  hoop([x, , z]: Triple, a: number, ya: number, b: number, yb: number, paint: Paint, sides = 20) {
    this.plan.push(3, ...paint, x, z, a, ya, b, yb, sides)
    this.vertices += sides * 4
  }

  /** Words on a wall, in the middle at `at`. `x` and `y` are its directions, and `tall` the height of the letters. */
  words(text: string, at: Triple, x: Triple, y: Triple, tall: number, paint: Paint, font = '600 34px Georgia, serif') {
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    c.font = font
    const w = Math.ceil(c.measureText(text).width) + 4,
      h = 44
    c.canvas.width = w
    c.canvas.height = h
    c.font = font
    c.fillText(text, 2, 34)
    const { data } = c.getImageData(0, 0, w, h),
      k = tall / 25,
      corner = (px: number, py: number): Triple =>
        [0, 1, 2].map((i) => at[i] + x[i] * (px - w / 2) * k + y[i] * (22 - py) * k) as Triple
    // Each run of ink along a row becomes one thin strip.
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const from = i
        while (i < w && data[(j * w + i) * 4 + 3] > 110) i++
        if (i > from) this.face([corner(from, j + 1), corner(i, j + 1), corner(i, j), corner(from, j)], paint)
      }
    }
  }
}

/** So many metres along the ground in a direction, and straight up. */
export const v = (k: number, way: number[]): Triple => [way[0] * k, 0, way[1] * k],
  up = (k: number): Triple => [0, k, 0]
