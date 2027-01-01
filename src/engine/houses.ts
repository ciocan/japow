// The hotels and houses around a real mountain, built up from their outlines. Colours and heights come from photos, see
// docs/resorts/rusutsu.md.

import { Workspace } from './resort-module'
import type { House } from './resort'
import { type Paint, Shape, SNOW, type Triple } from './shape'

const BRICK: Paint = [0.23, 0.13, 0.078, 19],
  SLATE: Paint = [0.03, 0.036, 0.045, 0],
  CREAM: Paint = [0.56, 0.5, 0.38, 20],
  CONCRETE: Paint = [0.4, 0.4, 0.38, 21],
  // Houses in the village differ, and each keeps its own colour.
  LODGES: Paint[] = [
    [0.12, 0.075, 0.05, 33],
    [0.3, 0.29, 0.27, 33],
    [0.46, 0.41, 0.32, 33],
    [0.1, 0.13, 0.14, 33],
  ]

type Flat = [number, number]

const roof = new Workspace()

/** The triangles of a roof in the same order as the corners of its outline. */
export function cut(p: Flat[]): [Flat, Flat, Flat][] {
  if (p.length < 3) return []
  const n = (p.length - 2) * 3,
    start = roof.reserve(p.length * 16 + n * 4),
    at = start + p.length * 16
  new Float64Array(roof.buffer, start, p.length * 2).set(p.flat())
  roof.e.jp_roof(start, p.length * 2, at, n)
  const ix = new Uint32Array(roof.buffer, at, n)
  return Array.from({ length: n / 3 }, (_, i) => [p[ix[i * 3]], p[ix[i * 3 + 1]], p[ix[i * 3 + 2]]])
}

/** Walls with rows of windows. The panes lie between pieces of wall instead of on it, so nothing flickers far away. */
function walls(m: Street | Roof, ring: Flat[], from: number, to: number, storey: number, pitch: number, paint: Paint) {
  if (m instanceof Roof) return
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
    // Keep the bottom buried where the far wall stands on a bank.
    // For the sun the glass and the wall are one flat sheet.
    if (m.shadow) {
      piece(0, long, from - 3.5, to, paint)
      return
    }
    m.foot(at(0, from), at(long, from))
    piece(0, long, from - 3.5, from, paint)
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
        // All four corners stay together. The window needs its size
        // and a different blind in each room in place of a colour.
        const room = 0.454 * i + 0.719 * r + 0.15 * k + 0.123 * a[0]
        piece(s, t, sill, head, [(t - s) / 2, (head - sill) / 2, room - Math.floor(room), 22])
        last = t
      }
      piece(last, long, sill, head, paint)
    }
  })
}

function lid(m: Street | Roof, ring: Flat[], y: number, paint: Paint) {
  if (m instanceof Roof) {
    m.face(ring.map(([x, z]) => [x, y, z]))
    return
  }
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
function gable(m: Street | Roof, ring: Flat[], y: number, paint: Paint) {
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
function tower(m: Street | Roof, ring: Flat[], floor: number, high: number) {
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
function hotel(m: Street | Roof, ring: Flat[], floor: number, high: number) {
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

function house(m: Street | Roof, { look, floor, high, wall, p }: House, n: number) {
  const ring = Array.from({ length: p.length / 2 }, (_, i): Flat => [p[i * 2], p[i * 2 + 1]])
  if (look === 'tower') tower(m, ring, floor, high)
  else if (look === 'hotel') hotel(m, ring, floor, high)
  else {
    const paint: Paint = wall
      ? [...wall, look === 'lodge' ? 33 : 20]
      : look === 'plain'
        ? CONCRETE
        : LODGES[n % LODGES.length]
    walls(m, ring, floor + 1.4, floor + 1.4 + high, 3, look === 'plain' ? 5 : 3.4, paint)
    if (ring.length === 4 && look === 'lodge') gable(m, ring, floor + 1.4 + high, paint)
    else lid(m, ring, floor + 1.4 + high, SNOW)
  }
}

// For distant shadows only the outline of each sheet matters. Keep
// the line of the eaves and ridges from the same model as the rider sees.
class Roof {
  readonly edges: number[] = []
  face(corners: Triple[]) {
    let a = corners[corners.length - 1]
    for (const b of corners) {
      if (a[0] !== b[0] || a[2] !== b[2]) this.edges.push(...a, ...b)
      a = b
    }
  }
}

export function eaves(houses: House[]) {
  const roof = new Roof()
  houses.forEach((h, i) => house(roof, h, i))
  return roof.edges
}

const MOST = 60_000 // corners that one model can have

class Street extends Shape {
  readonly cuts: number[] = []
  constructor(readonly shadow: boolean) {
    super()
  }
}

/** Every house, in as few models as they fit in. */
export function town(houses: House[], shadow = false): Street[] {
  const out = [new Street(shadow)]
  // Neighbours disappear together as the camera turns. Keep their
  // triangles together and the colour tied to the original outline.
  const row = houses.map(({ p }, id) => ({ id, block: Math.floor(p[0] / 100), z: p[1] }))
  row.sort((a, b) => a.block - b.block || a.z - b.z)
  for (const { id: n } of row) {
    if (out[out.length - 1].vertices > MOST - 16_000) out.push(new Street(shadow))
    const m = out[out.length - 1]
    m.cuts.push(m.vertices)
    house(m, houses[n], n)
  }
  return out
}
