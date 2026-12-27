// The lifts as the page draws them: towers, cables, stations, chairs and cabins. game/lift.blood runs them, and the two
// have to agree on where the chairs are. The shapes and colours come from photos and videos of each lift, see
// docs/resorts/rusutsu.md.

import type { LiftMap, Look, Shed } from './resort'

const GATHER_S = 4 // seconds to change between creeping and full speed

type Triple = [number, number, number]

// Linear colours. The last number is the material, as the shader for solid things numbers it.
type Paint = [...Triple, number]
const POSTS: Record<Look['post'], Paint> = {
    brown: [0.034, 0.027, 0.024, 0],
    navy: [0.022, 0.031, 0.055, 0],
    green: [0.016, 0.045, 0.036, 0],
  },
  HOODS: Record<Exclude<Look['hood'], 'none'>, Paint> = { white: [0.72, 0.74, 0.75, 5], cream: [0.68, 0.64, 0.46, 5] },
  GEARS: Record<Look['gear'], Paint> = {
    blue: [0.15, 0.27, 0.37, 0],
    yellow: [0.46, 0.36, 0.07, 0],
    brown: [0.05, 0.036, 0.032, 0],
  },
  STEEL: Paint = [0.3, 0.32, 0.34, 0],
  FRAME: Paint = [0.52, 0.54, 0.56, 5],
  SEAT: Paint = [0.018, 0.018, 0.02, 0],
  SMOKE: Paint = [0.035, 0.042, 0.05, 5],
  CLAD: Paint = [0.36, 0.39, 0.41, 0],
  PANEL: Paint = [0.1, 0.33, 0.6, 0],
  YELLOW: Paint = [0.5, 0.29, 0.02, 0],
  COLUMN: Paint = [0.03, 0.07, 0.21, 0],
  BROWN: Paint = [0.066, 0.05, 0.045, 0],
  GLASS: Paint = [0.012, 0.014, 0.018, 5],
  DARK: Paint = [0.05, 0.055, 0.06, 0],
  SNOW: Paint = [0.9, 0.92, 0.95, 1],
  INK: Paint = [0.03, 0.035, 0.05, 0],
  WHITE: Paint = [0.86, 0.87, 0.88, 0],
  RED: Paint = [0.38, 0.012, 0.026, 5],
  TINT: Paint = [0.045, 0.03, 0.026, 5]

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
const v = (k: number, way: number[]): Triple => [way[0] * k, 0, way[1] * k],
  up = (k: number): Triple => [0, k, 0]

/** Everything that stands still, in metres on the map. */
function standing(map: LiftMap) {
  const m = new Shape(),
    { line, gauge, towers, look, door } = map,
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
    m.box([t.x, t.ground - 2 + high / 2, t.z], v(0.5, right), up(high / 2), v(0.5, on), POSTS[look.post], 0.68)
    m.box([t.x, t.top - 0.42, t.z], v(gauge / 2 + 0.35, right), up(0.2), v(0.24, on), STEEL)
    for (const side of [-1, 1]) {
      const x = t.x + right[0] * side * gauge * 0.5,
        z = t.z + right[1] * side * gauge * 0.5
      // The row of wheels under the cable, and the ledge beside it that people stand on.
      m.box([x, t.top - 0.16, z], v(0.09, right), up(0.13), v(1.5, on), STEEL)
      m.box(
        [x - right[0] * side * 0.45, t.top - 0.2, z - right[1] * side * 0.45],
        v(0.2, right),
        up(0.03),
        v(1.1, on),
        STEEL,
      )
    }
    // The frame on top that lifts the cable off its wheels: a beam as long as the arm below, on zigzag legs.
    const beam = gauge / 2 + 0.25,
      over = (a: number, y: number): Triple => [t.x + right[0] * a, t.top - 0.25 + y, t.z + right[1] * a]
    m.box(over(0, 2), v(beam, right), up(0.08), v(0.08, on), STEEL)
    for (const side of [-1, 1]) {
      m.bar([over(side * beam * 0.97, 1.95), over(side * beam * 0.5, 0)], 0.065, STEEL, 4)
      m.bar([over(side * beam * 0.5, 0), over(side * 0.06, 1.95)], 0.055, STEEL, 4)
    }
  }
  const draws = { hall: shed, gable: shed, dome: round, stilts: box, roof: cover, bare: open }
  for (const [k, s] of map.sheds.entries()) {
    // Every station faces its lift.
    const face = k ? on.map((a) => -a) : on
    // Seen from the front of the top station, the lift's right is on the left.
    const o = k ? n * 3 - 3 : 0,
      end = (line[o] - s.x) * face[0] + (line[o + 2] - s.z) * face[1]
    draws[s.kind](m, s, face, [-face[1], face[0]], look, gauge, end, k ? -door : 0)
  }
  return m
}

/** The big wheel at the `end` of the cable, the rails that carry the chairs past it, and the legs under them. */
function gears(
  m: Shape,
  { x, z, floor, long }: Shed,
  on: number[],
  right: number[],
  look: Look,
  gauge: number,
  end: number,
) {
  const paint = GEARS[look.gear],
    at = (a: number, y: number, b: number): Triple => [
      x + right[0] * a + on[0] * b,
      floor + y,
      z + right[1] * a + on[1] * b,
    ]
  const y = 4.75,
    reach = Math.max(Math.min(long / 2 - end - 1, 16), 7) // metres of rail
  m.hoop(at(0, 0, end), gauge / 2 + 0.3, floor + y, gauge / 2 - 0.1, floor + y, paint)
  m.hoop(at(0, 0, end), gauge / 2 + 0.3, floor + y - 0.3, gauge / 2 + 0.3, floor + y, paint)
  m.box(at(0, y + 0.3, end + reach / 2), v(0.3, right), up(0.3), v(reach / 2, on), paint)
  for (const side of [-1, 1])
    m.box(at((side * gauge) / 2, y, end + reach / 2), v(0.14, right), up(0.16), v(reach / 2, on), paint)
  for (const b of [end + 1.5, end + reach * 0.85]) m.box(at(0, 2.2, b), v(0.45, right), up(2.4), v(0.35, on), paint)
}

/** A long hall of grey sheets around the end of the lift, open at both ends. The gondola's has a steep pointed front with a
 *  ladder up each edge, a yellow panel and blue columns. */
function shed(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number, door: number) {
  const { x, z, floor, wide, long, high, kind, sign } = s,
    steep = kind === 'gable',
    GATE = 5.2, // metres from the middle to the side of the opening
    DOOR = 5.4 // and up to its top
  const at = (a: number, y: number, b: number): Triple => [
    x + right[0] * a + on[0] * b,
    floor + y,
    z + right[1] * a + on[1] * b,
  ]
  const w = wide / 2,
    l = long / 2,
    eave = steep ? 6 : high * 0.72,
    // Up to the slope of the roof.
    rise = (a: number) => high - ((high - eave) * Math.abs(a)) / w
  for (const side of [-1, 1]) {
    // The shader turns a face towards whoever looks at it, so each wall is drawn once.
    if (door === side) {
      // A wide doorway beside the end of the cable.
      const [p, q] = [Math.max(end - 3, -l), Math.min(end + 9, l)],
        lintel = Math.min(3.4, eave - 0.4)
      for (const [a, b, y] of [
        [-l, p, -2],
        [p, q, lintel],
        [q, l, -2],
      ])
        m.face([at(side * w, y, a), at(side * w, y, b), at(side * w, eave, b), at(side * w, eave, a)], CLAD)
    } else m.face([at(side * w, -2, -l), at(side * w, -2, l), at(side * w, eave, l), at(side * w, eave, -l)], CLAD)
    // The roof, with a winter of snow on it. Snow slides off a steep one.
    m.face(
      [
        at(side * (w + 0.5), eave - 0.3, -l - 0.6),
        at(side * (w + 0.5), eave - 0.3, l + 0.6),
        at(0, high, l + 0.6),
        at(0, high, -l - 0.6),
      ],
      steep ? CLAD : DARK,
    )
    if (!steep)
      m.box(
        at((side * w) / 2, (eave + high) / 2 + 0.42, 0),
        [(right[0] * w) / 2, ((high - eave) / 2) * -side, (right[1] * w) / 2],
        [0, 0.28, 0],
        [on[0] * (l + 0.5), 0, on[1] * (l + 0.5)],
        SNOW,
      )
    for (const b of [-l, l]) {
      m.face([at(side * GATE, -2, b), at(side * w, -2, b), at(side * w, eave, b), at(side * GATE, eave, b)], CLAD)
      m.face([at(0, DOOR, b), at(side * GATE, DOOR, b), at(side * GATE, rise(GATE), b), at(0, high, b)], CLAD)
      m.face(
        [at(side * GATE, eave, b), at(side * w, eave, b), at(side * w, eave, b), at(side * GATE, rise(GATE), b)],
        CLAD,
      )
    }
    if (steep) {
      // A ladder of black steel up the edge of the front.
      const edge = (k: number, off: number): Triple =>
        at(side * (w + 0.7) * (1 - k), eave - 0.4 + (high - eave + 0.8) * k + off, l + 0.7)
      m.bar([edge(0, 0.5), edge(1, 0.5)], 0.08, INK, 4)
      m.bar([edge(0, -0.7), edge(1, -0.7)], 0.08, INK, 4)
      for (let k = 0.04; k < 1; k += 0.07) m.bar([edge(k, 0.5), edge(k, -0.7)], 0.05, INK, 4)
      for (let a = GATE + 0.6; a < w; a += 2.4)
        m.box(at(side * a, -0.3, l + 0.35), v(0.32, right), up(1.5), v(0.32, on), COLUMN)
    }
  }
  if (sign || steep) {
    // The panel stands beside the opening on the pointed front, and over it on a low one.
    const [a, y, half, tall] = steep
        ? [-(GATE + w) / 2, 3.6, (w - GATE) / 2 - 0.2, 2.2]
        : [0, (DOOR + rise(GATE)) / 2, GATE, (rise(GATE) - DOOR) / 2],
      out = l + 0.06
    m.box(at(a, y, out), v(half, right), up(tall), v(0.03, on), steep ? YELLOW : PANEL)
    const lines = steep ? [sign.slice(0, sign.indexOf('BASE')).trim(), sign.slice(sign.indexOf('BASE'))] : [sign],
      size = Math.min(tall * 0.55, (half * 2.05) / Math.max(...lines.map((t) => t.length)))
    if (sign)
      lines.forEach((t, i) =>
        m.words(
          t,
          at(a, y + (lines.length > 1 ? (0.5 - i) * size * 1.7 : 0), out + 0.05),
          [-right[0], 0, -right[1]],
          [0, 1, 0],
          size,
          steep ? INK : WHITE,
        ),
      )
  }
  gears(m, s, on, right, look, gauge, end)
}

/** Machinery in the open, and a log hut for whoever runs it. */
function open(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number, door: number) {
  gears(m, s, on, right, look, gauge, end)
  // The hut stands on the side where nobody gets off.
  hut(m, s, on, door > 0 ? right.map((a) => -a) : right, end + 7)
}

/** A hut of logs beside the place where people wait. */
function hut(m: Shape, { x, z, floor }: Shed, on: number[], right: number[], b: number) {
  const at = (a: number, y: number, c: number): Triple => [
    x + right[0] * a + on[0] * c,
    floor + y,
    z + right[1] * a + on[1] * c,
  ]
  m.box(at(7.6, 1.3, b), v(1.7, right), up(1.4), v(2.2, on), BROWN)
  m.box(at(7.6, 1.75, b), v(1.74, right), up(0.45), v(1.3, on), GLASS)
  // A steep roof with snow on both sides.
  for (const side of [-1, 1])
    m.face(
      [
        at(7.6 + side * 2.3, 2.5, b - 2.7),
        at(7.6 + side * 2.3, 2.5, b + 2.7),
        at(7.6, 4.1, b + 2.7),
        at(7.6, 4.1, b - 2.7),
      ],
      SNOW,
    )
  for (const c of [-2.2, 2.2])
    m.face([at(5.9, 2.6, b + c), at(9.3, 2.6, b + c), at(7.6, 4, b + c), at(7.6, 4, b + c)], BROWN)
}

/** The round station of the No.4 Quad: a brown ring on square legs with a dome of dark glass, and an arm along the lift. */
function round(
  m: Shape,
  { x, z, floor, long, sign }: Shed,
  on: number[],
  right: number[],
  _look: Look,
  _gauge: number,
  back: number,
) {
  const at = (a: number, y: number, b: number): Triple => [
    x + right[0] * a + on[0] * b,
    floor + y,
    z + right[1] * a + on[1] * b,
  ]
  const R = 5.6,
    y = floor + 4.55
  const middle = at(0, 0, back)
  m.hoop(middle, 0, y, R - 0.7, y, BROWN)
  m.hoop(middle, R - 0.7, y, R, y + 0.5, BROWN)
  m.hoop(middle, R, y + 0.5, R - 0.15, y + 1.5, BROWN)
  m.hoop(middle, R - 0.05, y + 1.5, R - 0.05, y + 1.62, FRAME)
  m.hoop(middle, R - 0.15, y + 1.6, R * 0.66, y + 3.5, GLASS)
  m.hoop(middle, R * 0.66, y + 3.5, 0, y + 3.7, SNOW)
  const from = back + R * 0.7,
    half = (long / 2 - from) / 2 + 1,
    mid = from + half
  m.box(at(0, 5.35, mid), v(3.9, right), up(0.75), v(half, on), BROWN)
  m.box(at(0, 6.7, mid), v(3.5, right), up(0.62), v(half, on), GLASS, 0.82)
  m.box(at(0, 7.4, mid), v(2.9, right), up(0.12), v(half, on), SNOW)
  for (const b of [back, back + 9, back + 14]) m.box(at(0, 1.3, b), v(0.72, right), up(3.3), v(0.6, on), BROWN)
  if (sign)
    for (const side of [-1, 1])
      m.words(sign, at(side * 3.95, 5.35, mid), [on[0] * side, 0, on[1] * side], [0, 1, 0], 0.55, WHITE)
  hut(m, { x, z, floor } as Shed, on, right, back + 3)
}

/** A plain grey box on short legs with a doorway for each side of the cable, framed in blue. */
function box(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number) {
  const { x, z, floor, wide, long, high } = s,
    w = wide / 2,
    l = long / 2,
    at = (a: number, y: number, b: number): Triple => [
      x + right[0] * a + on[0] * b,
      floor + y,
      z + right[1] * a + on[1] * b,
    ]
  const top = (a: number) => high - 1 + (a / w) * 0.8 // the roof leans to one side
  for (const side of [-1, 1])
    m.face(
      [at(side * w, -0.4, -l), at(side * w, -0.4, l), at(side * w, top(side * w), l), at(side * w, top(side * w), -l)],
      CLAD,
    )
  m.face([at(-w, top(-w), -l), at(w, top(w), -l), at(w, top(w), l), at(-w, top(-w), l)], SNOW)
  const G = gauge / 2,
    D = 1.75,
    DOOR = 5
  for (const b of [-l, l]) {
    const spans: [number, number, number][] = [
      [-w, -G - D, -0.4],
      [-G - D, -G + D, DOOR],
      [-G + D, G - D, -0.4],
      [G - D, G + D, DOOR],
      [G + D, w, -0.4],
    ]
    for (const [p, q, y] of spans) m.face([at(p, y, b), at(q, y, b), at(q, top(q), b), at(p, top(p), b)], CLAD)
    for (const g of [-G, G]) {
      for (const d of [-D, D]) m.box(at(g + d, DOOR / 2, b), v(0.22, right), up(DOOR / 2 + 0.2), v(0.25, on), COLUMN)
      m.box(at(g, DOOR + 0.1, b), v(D + 0.2, right), up(0.3), v(0.25, on), COLUMN)
    }
  }
  for (let a = -w + 0.6; a <= w; a += 2.9)
    for (const b of [-l + 0.5, 0, l - 0.5]) m.box(at(a, -1.3, b), v(0.16, right), up(1), v(0.16, on), DARK)
  gears(m, s, on, right, look, gauge, end)
}

/** A station in the open: a low dark roof over the wheels, on four posts. */
function cover(m: Shape, { x, z, floor, long }: Shed, on: number[], right: number[]) {
  const l = long / 2,
    W = 3.6
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      m.box(
        [x + right[0] * a * 1.1 + on[0] * b * l * 0.6, floor + 1.6, z + right[1] * a * 1.1 + on[1] * b * l * 0.6],
        v(0.16, right),
        up(3.6),
        v(0.16, on),
        STEEL,
      )
  m.box([x, floor + 5.4, z], v(W, right), up(0.34), v(l, on), DARK, 0.9)
  m.box([x, floor + 5.95, z], v(W * 0.86, right), up(0.22), v(l * 0.95, on), SNOW, 0.85)
}

/** One chair, hanging from the cable at 0 and facing north. `W` is half its width. */
function chair(W: number) {
  const m = new Shape()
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
function bubble(shell: Paint) {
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
      paint = i === side.length - 1 ? shell : SMOKE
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
        i > 3 ? shell : SMOKE,
      )
  }
  return m
}

/** A cabin for six without its walls: the hanger, the roof, the red corners, the floor and the two benches. */
function frame() {
  const m = new Shape(),
    W = 0.92,
    L = 0.98
  // The hanger swings out to one side and comes back over the middle.
  m.bar(
    [
      [0, 0.12, 0],
      [0.02, -0.12, 0],
      [0.24, -0.38, 0],
      [0.24, -0.66, 0],
      [0, -0.96, 0],
    ],
    0.055,
    FRAME,
    6,
  )
  m.box([0, 0.03, 0], [0.09, 0, 0], [0, 0.14, 0], [0, 0, 0.36], STEEL)
  m.box([0, -1.02, 0], [W * 0.84, 0, 0], [0, 0.05, 0], [0, 0, L * 0.84], DARK)
  // A rail along the roof on both sides.
  for (const a of [-1, 1])
    m.bar(
      [
        [a * W * 0.8, -0.9, -L * 0.8],
        [a * W * 0.8, -0.9, L * 0.8],
      ],
      0.03,
      INK,
      4,
    )
  m.box([0, -3.06, 0], [W * 0.92, 0, 0], [0, 0.05, 0], [0, 0, L * 0.92], DARK)
  for (const a of [-1, 1]) {
    m.box([0, -2.62, a * (L - 0.24)], [W - 0.08, 0, 0], [0, 0.05, 0], [0, 0, 0.22], SEAT)
    for (const b of [-1, 1])
      m.bar(
        [
          [a * W * 0.78, -1.05, b * L * 0.78],
          [a * W, -1.9, b * L],
          [a * W * 0.96, -3.05, b * L * 0.96],
        ],
        0.055,
        RED,
        5,
      )
  }
  return m
}

/** Its walls: brown glass above, red panels below, and the name of the place in plain letters. */
function walls() {
  const m = new Shape(),
    rings: [number, number, number, Paint][] = [
      [-1.03, 0.74, 0.78, RED],
      [-1.13, 0.78, 0.82, RED],
      [-1.8, 0.93, 0.99, TINT],
      [-2.24, 0.95, 1.01, TINT],
      [-2.34, 0.95, 1.01, INK],
      [-2.86, 0.92, 0.98, RED],
      [-3.12, 0.82, 0.88, RED],
    ]
  for (let i = 1; i < rings.length; i++) {
    const [y0, w0, l0] = rings[i - 1],
      [y1, w1, l1, paint] = rings[i]
    for (const s of [-1, 1]) {
      m.face(
        [
          [-w0, y0, s * l0],
          [w0, y0, s * l0],
          [w1, y1, s * l1],
          [-w1, y1, s * l1],
        ],
        paint,
      )
      m.face(
        [
          [s * w0, y0, -l0],
          [s * w0, y0, l0],
          [s * w1, y1, l1],
          [s * w1, y1, -l1],
        ],
        paint,
      )
    }
  }
  for (const s of [-1, 1]) {
    // The doors meet in the middle of each side.
    m.box([s * 0.95, -2.1, 0], [0.012, 0, 0], [0, 0.95, 0], [0, 0, 0.03], INK)
    m.words('ルスツ高原', [0, -2.62, s * 1.01], [s, 0, 0], [0, 1, 0], 0.17, WHITE, 'italic 900 30px sans-serif')
  }
  return m
}

export const still = standing

/** Everything that hangs from a cable. For each lift, `seatOf` says which one: first what the rider sits in, then what
 *  closes it. */
export const seats = () => [
  [chair(1.12), bubble(HOODS.white)],
  [chair(0.62), null],
  [frame(), walls()],
  [chair(1.12), bubble(HOODS.cream)],
  [chair(1.12), null],
]
export const seatOf = ({ seat, look }: LiftMap) => (seat ? seat : { white: 0, cream: 3, none: 4 }[look.hood])

/** Where a lift's chairs are. */
export class Chairs {
  private readonly long: number
  private readonly inside: number
  private readonly takes: number

  constructor(private readonly lift: LiftMap) {
    const { line, gap, stay, creep, full } = lift
    this.long = (line.length / 3 - 1) * gap
    this.inside = stay * creep + (GATHER_S * (creep + full)) / 2
    this.takes = 2 * (stay + GATHER_S) + (this.long - 2 * this.inside) / full
  }

  /** Metres from the end of the cable, `t` seconds after it left. `Cable.gone` in game/lift.blood is the same. */
  private gone(t: number): number {
    const { stay, creep, full } = this.lift
    if (t > this.takes / 2) return this.long - this.gone(this.takes - t)
    if (t < stay) return Math.max(t, 0) * creep
    const g = t - stay
    if (g < GATHER_S) return stay * creep + creep * g + ((full - creep) * g * g) / (2 * GATHER_S)
    return this.inside + (g - GATHER_S) * full
  }

  /** Every chair `clock` seconds into the day. `ride` is how far up this lift the rider is, or -1. */
  at(clock: number, ride: number) {
    const { line, gap, gauge, every } = this.lift,
      n = line.length / 3
    const ox = line[n * 3 - 3] - line[0],
      oz = line[n * 3 - 1] - line[2],
      l = Math.hypot(ox, oz),
      up = Math.atan2(ox, -oz),
      out = []
    // The rider's own chair is the nearest one to them.
    let own = Infinity
    if (ride >= 0)
      for (let t = clock % every; t < this.takes; t += every)
        own = Math.min(own, Math.abs(this.gone(t) - ride * this.long))
    for (let t = clock % every; t < this.takes; t += every) {
      const s = this.gone(t)
      for (const side of [1, -1]) {
        // The ones on the left come down.
        const f = Math.min((side > 0 ? s : this.long - s) / gap, n - 1.001),
          i = Math.floor(f),
          k = f - i
        const p = [0, 1, 2].map((a) => line[i * 3 + a] + (line[i * 3 + 3 + a] - line[i * 3 + a]) * k)
        out.push({
          x: p[0] - (oz / l) * side * gauge * 0.5,
          y: p[1],
          z: p[2] + (ox / l) * side * gauge * 0.5,
          dir: side > 0 ? up : up + Math.PI,
          own: side > 0 && ride >= 0 && Math.abs(s - ride * this.long) <= own + 0.01 && own < 1.5,
        })
      }
    }
    return out
  }
}
