// The hotels and houses around a real mountain, built up from their outlines. Colours and heights come from photos, see
// docs/resorts/rusutsu.md.

import type { House } from './resort'
import { type Paint, Shape, SNOW, type Triple } from './shape'

const BRICK: Paint = [0.23, 0.13, 0.078, 0],
  SLATE: Paint = [0.03, 0.036, 0.045, 0],
  CREAM: Paint = [0.56, 0.5, 0.38, 0],
  PANE: Paint = [0.03, 0.038, 0.048, 5],
  CONCRETE: Paint = [0.4, 0.4, 0.38, 0],
  // Houses in the village differ, and each keeps its own colour.
  LODGES: Paint[] = [
    [0.12, 0.075, 0.05, 0],
    [0.3, 0.29, 0.27, 0],
    [0.46, 0.41, 0.32, 0],
    [0.1, 0.13, 0.14, 0],
  ]

type Flat = [number, number]

/** Cut an outline into triangles, one ear at a time. */
export function cut(p: Flat[]): [Flat, Flat, Flat][] {
  const turn = (a: Flat, b: Flat, c: Flat) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const area = p.reduce((sum, a, i) => sum + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0),
    left = area > 0 ? [...p] : p.toReversed(),
    out: [Flat, Flat, Flat][] = []
  while (left.length > 3) {
    const n = left.length
    let i = left.findIndex((b, k) => {
      const a = left[(k + n - 1) % n],
        c = left[(k + 1) % n]
      return (
        turn(a, b, c) > 0 &&
        left.every(
          (q) => q === a || q === b || q === c || !(turn(a, b, q) >= 0 && turn(b, c, q) >= 0 && turn(c, a, q) >= 0),
        )
      )
    })
    // An outline that crosses itself has no ear left at some point. Any corner will do then.
    if (i < 0) i = 0
    out.push([left[(i + n - 1) % n], left[i], left[(i + 1) % n]])
    left.splice(i, 1)
  }
  if (left.length === 3) out.push([left[0], left[1], left[2]])
  return out
}

/** Walls with rows of windows. The panes lie between pieces of wall instead of on it, so nothing flickers far away. */
function walls(m: Shape, ring: Flat[], from: number, to: number, storey: number, pitch: number, paint: Paint) {
  const rows = Math.max(Math.round((to - from) / storey), 1),
    tall = (to - from) / rows
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.floor(long / pitch)
    const at = (s: number, y: number): Triple => [
      a[0] + ((b[0] - a[0]) * s) / long,
      y,
      a[1] + ((b[1] - a[1]) * s) / long,
    ]
    const piece = (s: number, t: number, y0: number, y1: number, how: Paint) =>
      m.face([at(s, y0), at(t, y0), at(t, y1), at(s, y1)], how)
    piece(0, long, from - 3, from, paint)
    if (!n) {
      piece(0, long, from, to, paint)
      return
    }
    const wide = long / n
    for (let r = 0; r < rows; r++) {
      const y = from + r * tall,
        sill = y + tall * 0.34,
        head = y + tall * 0.84
      piece(0, long, y, sill, paint)
      piece(0, long, head, y + tall, paint)
      let last = 0
      for (let i = 0; i < n; i++) {
        const s = (i + 0.24) * wide,
          t = (i + 0.76) * wide
        piece(last, s, sill, head, paint)
        piece(s, t, sill, head, PANE)
        last = t
      }
      piece(last, long, sill, head, paint)
    }
  })
}

function lid(m: Shape, ring: Flat[], y: number, paint: Paint) {
  for (const [a, b, c] of cut(ring))
    m.face(
      [
        [a[0], y, a[1]],
        [b[0], y, b[1]],
        [c[0], y, c[1]],
        [c[0], y, c[1]],
      ],
      paint,
    )
}

/** A pointed roof over a house with four corners, with its ridge along the longer way. */
function gable(m: Shape, ring: Flat[], y: number, paint: Paint) {
  const len = (a: Flat, b: Flat) => Math.hypot(b[0] - a[0], b[1] - a[1]),
    [a, b, c, d] = len(ring[0], ring[1]) >= len(ring[1], ring[2]) ? ring : [ring[1], ring[2], ring[3], ring[0]],
    top = y + Math.min(len(b, c) * 0.38, 5)
  const at = (p: Flat, h: number): Triple => [p[0], h, p[1]],
    mid = (p: Flat, q: Flat): Triple => [(p[0] + q[0]) / 2, top, (p[1] + q[1]) / 2]
  const e = mid(d, a),
    f = mid(b, c)
  m.face([at(a, y), at(b, y), f, e], SNOW)
  m.face([at(c, y), at(d, y), e, f], SNOW)
  m.face([at(d, y), at(a, y), e, e], paint)
  m.face([at(b, y), at(c, y), f, f], paint)
}

/** The tall hotel: brown brick with a window for each room, and a dark roof that leans in. */
function tower(m: Shape, ring: Flat[], floor: number, high: number) {
  const eave = floor + high - 5.5,
    mx = ring.reduce((s, p) => s + p[0], 0) / ring.length,
    mz = ring.reduce((s, p) => s + p[1], 0) / ring.length
  walls(m, ring, floor + 1, eave, 3.2, 3.1, BRICK)
  const small = ring.map(([x, z]): Flat => [x + (mx - x) * 0.075, z + (mz - z) * 0.075])
  ring.forEach((a, k) => {
    const n = (k + 1) % ring.length,
      [b, c, d] = [ring[n], small[n], small[k]]
    m.face(
      [
        [a[0], eave, a[1]],
        [b[0], eave, b[1]],
        [c[0], floor + high, c[1]],
        [d[0], floor + high, d[1]],
      ],
      SLATE,
    )
  })
  lid(m, small, floor + high, SNOW)
}

/** The long hotel by the road: cream walls, and a row of white gables along the roof. */
function hotel(m: Shape, ring: Flat[], floor: number, high: number) {
  const eave = floor + high
  walls(m, ring, floor + 1, eave, 3.3, 3.8, CREAM)
  lid(m, ring, eave, SNOW)
  const turn = ring.reduce(
    (s, a, i) => s + a[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * a[1],
    0,
  )
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length],
      long = Math.hypot(b[0] - a[0], b[1] - a[1]),
      n = Math.floor(long / 7.6)
    if (long < 14) return
    const [ux, uz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long],
      // Into the house.
      [ix, iz] = turn > 0 ? [-uz, ux] : [uz, -ux]
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n) * long
      const at = (along: number, y: number, back: number): Triple => [
        a[0] + ux * (s + along) + ix * back,
        eave + y,
        a[1] + uz * (s + along) + iz * back,
      ]
      m.face([at(-2.9, 0, 0), at(2.9, 0, 0), at(0, 3.9, 0), at(0, 3.9, 0)], CREAM)
      m.face([at(-3.2, -0.2, -0.4), at(0, 4.2, -0.4), at(0, 4.2, 6), at(-3.2, -0.2, 6)], SNOW)
      m.face([at(3.2, -0.2, -0.4), at(0, 4.2, -0.4), at(0, 4.2, 6), at(3.2, -0.2, 6)], SNOW)
      m.face([at(-3.2, 0, 6), at(3.2, 0, 6), at(0, 4.2, 6), at(0, 4.2, 6)], SNOW)
    }
  })
}

const MOST = 60_000 // corners that one model can have

/** Every house, in as few models as they fit in. */
export function town(houses: House[]): Shape[] {
  const out = [new Shape()]
  houses.forEach(({ look, floor, high, wall, p }, n) => {
    if (out[out.length - 1].v.length / 10 > MOST - 16_000) out.push(new Shape())
    const m = out[out.length - 1],
      ring = Array.from({ length: p.length / 2 }, (_, i): Flat => [p[i * 2], p[i * 2 + 1]])
    if (look === 'tower') tower(m, ring, floor, high)
    else if (look === 'hotel') hotel(m, ring, floor, high)
    else {
      const paint: Paint = wall ? [...wall, 0] : look === 'plain' ? CONCRETE : LODGES[n % LODGES.length]
      walls(m, ring, floor + 1.4, floor + 1.4 + high, 3, look === 'plain' ? 5 : 3.4, paint)
      if (ring.length === 4 && look === 'lodge') gable(m, ring, floor + 1.4 + high, paint)
      else lid(m, ring, floor + 1.4 + high, SNOW)
    }
  })
  return out
}
