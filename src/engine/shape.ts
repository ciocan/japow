// Puts simple models together from faces, boxes, bars and sections, for what people have built on a real mountain.

import type { Workspace } from './resort-module'

export type Triple = [number, number, number]

/** A linear colour. The last number is the material, as the shader for solid things numbers it. */
export type Paint = [...Triple, number]

export const SNOW: Paint = [0.9, 0.92, 0.95, 1]

/** A model being put together, in the layout that the game's own models have. */
export class Shape {
  private readonly plan: number[] = []
  readonly walls: number[] = []
  vertices = 0

  /** Only the stretches that meet the snow. Leave openings clear. */
  foot(a: Triple, b: Triple) {
    this.walls.push(a[0], a[2], b[0], b[2])
  }

  /** Give Blood the model in one go. WebGL copies both arrays before another model reuses them. */
  build(work: Workspace, cuts?: number[], model = 0) {
    const n = this.vertices
    if (!n) return { v: new Float32Array(), ix: new Uint16Array(), parts: undefined }
    if (n > 65535) throw new Error('Too many vertices in a resort model')
    const room = n * 6,
      bytes = Math.max(this.plan.length * 8, (cuts?.length ?? 0) * 64),
      start = work.reserve(bytes + n * 40 + room * 2),
      vertices = start + bytes,
      indices = vertices + n * 40
    new Float64Array(work.buffer, start, this.plan.length).set(this.plan)
    const count = work.e.jp_mesh(start, this.plan.length, vertices, n, indices, room)
    if (!count) throw new Error('Incomplete resort model')
    // The plan is free now. Use its space for seven numbers per piece
    // and a list of the first vertex of each house, tower or station.
    let parts
    if (cuts?.length) {
      const offset = start + cuts.length * 56
      new Uint32Array(work.buffer, offset, cuts.length).set(cuts)
      const size = work.e.jp_pieces(vertices, n, indices, count, offset, cuts.length, model, start, cuts.length * 7)
      parts = new Float64Array(work.buffer, start, size)
    }
    return {
      parts,
      v: new Float32Array(work.buffer, vertices, n * 10),
      ix: new Uint16Array(work.buffer, indices, count),
    }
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

  /** Each row follows a cross section. A solid needs convex ends. */
  loft(rows: Triple[][], paint: Paint, mode: 'sheet' | 'tube' | 'solid' = 'sheet') {
    const cols = rows[0]?.length ?? 0
    if (rows.length < 2 || cols < (mode === 'sheet' ? 2 : 3) || rows.some((row) => row.length !== cols))
      throw new Error('Sections must have the same number of points')
    this.plan.push(4, ...paint, rows.length, cols, mode === 'solid' ? 2 : mode === 'tube' ? 1 : 0)
    for (const row of rows) for (const point of row) this.plan.push(...point)
    this.vertices += (rows.length + (mode === 'solid' ? 2 : 0)) * cols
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
