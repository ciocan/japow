// Puts simple models together from faces, boxes and bars, for what people have built on a real mountain.

export type Triple = [number, number, number]

/** A linear colour. The last number is the material, as the shader for solid things numbers it. */
export type Paint = [...Triple, number]

export const SNOW: Paint = [0.9, 0.92, 0.95, 1]

/** A model being put together, in the layout that the game's own models have. */
export class Shape {
  readonly v: number[] = []
  readonly ix: number[] = []

  /** A flat face with four corners, counter-clockwise from outside. */
  face(corners: Triple[], paint: Paint) {
    const [a, b, , d] = corners
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      l = Math.hypot(...n) || 1,
      first = this.v.length / 10
    for (const c of corners) this.v.push(...c, n[0] / l, n[1] / l, n[2] / l, ...paint)
    this.ix.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  /** A box around `at` whose sides follow three directions, each as long as half of the box. `top` narrows it. */
  box(at: Triple, x: Triple, y: Triple, z: Triple, paint: Paint, top = 1) {
    const c = (a: number, b: number, d: number): Triple => {
      const k = b > 0 ? top : 1
      return [0, 1, 2].map((i) => at[i] + x[i] * a * k + y[i] * b + z[i] * d * k) as Triple
    }
    const [A, B, C, D] = [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)],
      [E, F, G, H] = [c(-1, -1, -1), c(1, -1, -1), c(1, 1, -1), c(-1, 1, -1)]
    for (const f of [
      [A, B, C, D],
      [F, E, H, G],
      [B, F, G, C],
      [E, A, D, H],
      [D, C, G, H],
      [E, F, B, A],
    ])
      this.face(f, paint)
  }

  /** A round bar through some points. */
  bar(points: Triple[], radius: number, paint: Paint, sides = 5) {
    const first = this.v.length / 10
    points.forEach((p, k) => {
      const a = points[Math.max(k - 1, 0)],
        b = points[Math.min(k + 1, points.length - 1)]
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        l = Math.hypot(...d) || 1
      // Two directions square to the bar.
      const up: Triple = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0]
      const x = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]],
        m = Math.hypot(...x) || 1
      const y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]],
        q = Math.hypot(...y) || 1
      for (let s = 0; s < sides; s++) {
        const t = (s / sides) * Math.PI * 2,
          n = [0, 1, 2].map((i) => (x[i] / m) * Math.cos(t) + (y[i] / q) * Math.sin(t))
        this.v.push(p[0] + n[0] * radius, p[1] + n[1] * radius, p[2] + n[2] * radius, ...(n as Triple), ...paint)
        if (k < points.length - 1) {
          const o = first + k * sides,
            r = (s + 1) % sides
          this.ix.push(o + s, o + r, o + sides + r, o + s, o + sides + r, o + sides + s)
        }
      }
    })
  }

  /** A flat ring or a cone, level, as wide as `a` at height `ya` and `b` at `yb`. */
  hoop([x, , z]: Triple, a: number, ya: number, b: number, yb: number, paint: Paint, sides = 20) {
    for (let i = 0; i < sides; i++) {
      const [s, t] = [i, i + 1].map((k) => (k / sides) * Math.PI * 2),
        at = (r: number, y: number, q: number): Triple => [x + Math.sin(q) * r, y, z + Math.cos(q) * r]
      this.face([at(a, ya, s), at(a, ya, t), at(b, yb, t), at(b, yb, s)], paint)
    }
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
