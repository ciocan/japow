// The chairlift as the page draws it: towers, cables, stations and chairs. game/lift.blood runs it, and the two have to
// agree on where the chairs are. The shapes and colours come from photos of the Isola No.3 Quad, see
// docs/resorts/rusutsu.md.

import type { Resort, Shed } from './resort'

export const EVERY = 6 // seconds between chairs
const CREEP = 1,
  FULL = 4,
  CREEP_S = 22,
  GATHER_S = 4,
  IN_M = 32

type Triple = [number, number, number]

// Linear colours. The last number is the material, as the shader for solid things numbers it.
type Paint = [...Triple, number]
const POST: Paint = [0.034, 0.027, 0.024, 0],
  STEEL: Paint = [0.3, 0.32, 0.34, 0],
  FRAME: Paint = [0.52, 0.54, 0.56, 5],
  SEAT: Paint = [0.018, 0.018, 0.02, 0],
  SMOKE: Paint = [0.035, 0.042, 0.05, 5],
  SHELL: Paint = [0.72, 0.74, 0.75, 5],
  CLAD: Paint = [0.36, 0.39, 0.41, 0],
  PANEL: Paint = [0.1, 0.33, 0.6, 0],
  DARK: Paint = [0.05, 0.055, 0.06, 0],
  SNOW: Paint = [0.9, 0.92, 0.95, 1]

/** A model being put together, in the layout that the game's own models have. */
class Shape {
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
}

/** So many metres along the ground in a direction, and straight up. */
const v = (k: number, way: number[]): Triple => [way[0] * k, 0, way[1] * k],
  up = (k: number): Triple => [0, k, 0]

/** Everything that stands still, in metres on the map. */
function standing(map: Resort) {
  const m = new Shape(),
    { line, gauge, towers } = map.lift,
    n = line.length / 3
  const flat = Math.hypot(line[n * 3 - 3] - line[0], line[n * 3 - 1] - line[2]),
    on = [(line[n * 3 - 3] - line[0]) / flat, (line[n * 3 - 1] - line[2]) / flat],
    right = [-on[1], on[0]]
  for (const side of [-1, 1]) {
    const cable: Triple[] = Array.from({ length: n }, (_, i) => [
      line[i * 3] + right[0] * side * gauge * 0.5,
      line[i * 3 + 1],
      line[i * 3 + 2] + right[1] * side * gauge * 0.5,
    ])
    m.bar(cable, 0.035, DARK, 4)
  }
  for (const t of towers) {
    const high = t.top - t.ground + 2
    // One square post that narrows on its way up, and stands two metres deep in the snow.
    m.box([t.x, t.ground - 2 + high / 2, t.z], v(0.5, right), up(high / 2), v(0.5, on), POST, 0.68)
    m.box([t.x, t.top - 0.42, t.z], v(gauge / 2 + 0.35, right), up(0.2), v(0.24, on), STEEL)
    for (const side of [-1, 1]) {
      const x = t.x + right[0] * side * gauge * 0.5,
        z = t.z + right[1] * side * gauge * 0.5
      // The row of wheels under the cable, and the frame over it that people climb.
      m.box([x, t.top - 0.16, z], v(0.09, right), up(0.13), v(1.5, on), STEEL)
      m.box(
        [x - right[0] * side * 0.5, t.top + 0.45, z - right[1] * side * 0.5],
        v(0.05, right),
        up(0.7),
        v(0.05, on),
        STEEL,
      )
    }
    m.box([t.x, t.top + 1.15, t.z], v(gauge / 2, right), up(0.05), v(0.05, on), STEEL)
    m.box([t.x, t.top + 0.75, t.z], v(gauge / 2 - 0.4, right), up(0.035), v(0.35, on), STEEL)
  }
  for (const s of map.sheds) shed(m, s, on, right)
  return m
}

/** A long hut of grey sheets around the end of the lift, open where the chairs go in and out. */
function shed(m: Shape, { x, z, floor, wide, long, high }: Shed, on: number[], right: number[]) {
  const GATE = 5.2, // metres from the middle to the side of the opening
    DOOR = 5.4 // and up to its top
  const at = (a: number, y: number, b: number): Triple => [
    x + right[0] * a + on[0] * b,
    floor + y,
    z + right[1] * a + on[1] * b,
  ]
  const w = wide / 2,
    l = long / 2,
    eave = high * 0.72,
    // The shader turns a face towards whoever looks at it, so each wall is drawn once.
    wall = (a: Triple, b: Triple, c: Triple, d: Triple, paint: Paint) => m.face([a, b, c, d], paint)
  for (const side of [-1, 1]) {
    wall(at(side * w, -2, -l), at(side * w, -2, l), at(side * w, eave, l), at(side * w, eave, -l), CLAD)
    // The roof, with a winter of snow on it.
    m.face(
      [
        at(side * (w + 0.5), eave, -l - 0.6),
        at(side * (w + 0.5), eave, l + 0.6),
        at(0, high, l + 0.6),
        at(0, high, -l - 0.6),
      ],
      DARK,
    )
    m.box(
      [...at((side * w) / 2, (eave + high) / 2 + 0.42, 0)] as Triple,
      [(right[0] * w) / 2, ((high - eave) / 2) * -side, (right[1] * w) / 2],
      [0, 0.28, 0],
      [on[0] * (l + 0.5), 0, on[1] * (l + 0.5)],
      SNOW,
    )
    for (const end of [-1, 1]) {
      const b = end * l,
        blue = end * side > 0
      wall(at(side * GATE, -2, b), at(side * w, -2, b), at(side * w, eave, b), at(side * GATE, eave, b), CLAD)
      // Over the opening, up to the slope of the roof.
      const rise = (a: number) => high - ((high - eave) * Math.abs(a)) / w
      wall(
        at(0, DOOR, b),
        at(side * GATE, DOOR, b),
        at(side * GATE, rise(GATE), b),
        at(0, high, b),
        blue ? PANEL : CLAD,
      )
      wall(at(side * GATE, eave, b), at(side * w, eave, b), at(side * w, eave, b), at(side * GATE, rise(GATE), b), CLAD)
    }
  }
}

/** One chair, hanging from the cable at 0 and facing north. */
function chair() {
  const m = new Shape(),
    W = 1.12 // half its width
  // The hanger is one bent tube that comes down behind the seat.
  m.bar(
    [
      [0, 0.1, 0],
      [0, -0.75, 0.05],
      [0, -1.35, 0.42],
      [0, -1.75, 0.62],
    ],
    0.05,
    FRAME,
    6,
  )
  m.box([0, 0.02, 0], [0.07, 0, 0], [0, 0.12, 0], [0, 0, 0.28], STEEL)
  m.bar(
    [
      [-W, -1.8, 0.62],
      [W, -1.8, 0.62],
    ],
    0.045,
    FRAME,
    6,
  )
  for (const s of [-1, 1]) {
    m.bar(
      [
        [s * W, -1.8, 0.62],
        [s * W, -2.7, 0.6],
        [s * W, -3.42, 0.42],
        [s * W, -3.45, -0.22],
      ],
      0.04,
      FRAME,
      6,
    )
    m.bar(
      [
        [s * W, -2.95, 0.5],
        [s * W, -2.95, -0.1],
      ],
      0.03,
      FRAME,
      5,
    )
  }
  m.box([0, -3.42, 0.1], [W - 0.03, 0, 0], [0, 0.06, 0], [0, 0.02, -0.27], SEAT)
  m.box([0, -3.14, 0.42], [W - 0.03, 0, 0], [0, 0.2, 0.05], [0, 0, 0.035], SEAT)
  return m
}

/** Its bubble, closed: dark above and white below. */
function bubble() {
  const m = new Shape(),
    W = 1.2
  const side: [number, number][] = [
    [-1.86, 0.72],
    [-1.84, 0.2],
    [-2.1, -0.35],
    [-2.62, -0.72],
    [-3.12, -0.84],
    [-3.62, -0.74],
  ]
  for (let i = 1; i < side.length; i++) {
    const [y0, z0] = side[i - 1],
      [y1, z1] = side[i],
      paint = i === side.length - 1 ? SHELL : SMOKE
    m.face(
      [
        [-W, y0, z0],
        [W, y0, z0],
        [W, y1, z1],
        [-W, y1, z1],
      ],
      paint,
    )
    for (const s of [-1, 1])
      m.face(
        [
          [s * W, y0, z0],
          [s * W, y1, z1],
          [s * W, y1, 0.3],
          [s * W, y0, 0.6],
        ],
        i > 3 ? SHELL : SMOKE,
      )
  }
  return m
}

export const shapes = (map: Resort) => ({ standing: standing(map), chair: chair(), bubble: bubble() })

/** Where the chairs are. `ride` is how far up the rider is, or -1. */
export class Chairs {
  private readonly long: number
  private readonly takes: number
  /** x, y, z and heading of every chair, and whether it is the rider's. */
  readonly at: { x: number; y: number; z: number; dir: number; own: boolean }[] = []

  constructor(private readonly map: Resort) {
    const { line, gap } = map.lift
    this.long = (line.length / 3 - 1) * gap
    this.takes = 2 * (CREEP_S + GATHER_S) + (this.long - 2 * IN_M) / FULL
  }

  /** Metres from the end of the cable, `t` seconds after it left. `Lift.gone` in game/lift.blood is the same. */
  private gone(t: number): number {
    if (t > this.takes / 2) return this.long - this.gone(this.takes - t)
    if (t < CREEP_S) return Math.max(t, 0) * CREEP
    const g = t - CREEP_S
    if (g < GATHER_S) return CREEP_S * CREEP + CREEP * g + ((FULL - CREEP) * g * g) / (2 * GATHER_S)
    return IN_M + (g - GATHER_S) * FULL
  }

  move(clock: number, ride: number) {
    const { line, gap, gauge } = this.map.lift,
      n = line.length / 3
    const ox = line[n * 3 - 3] - line[0],
      oz = line[n * 3 - 1] - line[2],
      l = Math.hypot(ox, oz),
      up = Math.atan2(ox, -oz)
    this.at.length = 0
    for (let t = ((clock % EVERY) + EVERY) % EVERY; t < this.takes; t += EVERY) {
      const s = this.gone(t)
      for (const side of [1, -1]) {
        // The ones on the left come down.
        const f = Math.min((side > 0 ? s : this.long - s) / gap, n - 1.001),
          i = Math.floor(f),
          k = f - i
        const p = [0, 1, 2].map((a) => line[i * 3 + a] + (line[i * 3 + 3 + a] - line[i * 3 + a]) * k)
        this.at.push({
          x: p[0] - (oz / l) * side * gauge * 0.5,
          y: p[1],
          z: p[2] + (ox / l) * side * gauge * 0.5,
          dir: side > 0 ? up : up + Math.PI,
          own: side > 0 && ride >= 0 && Math.abs(s - ride * this.long) < 3,
        })
      }
    }
    return this.at
  }
}
