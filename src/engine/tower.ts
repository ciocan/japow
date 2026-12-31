// The pulleys come from the surveyed rope. Both the fixed beams
// and the moving wheels use the same axle positions.
import { BOGIE, DAY_S, LINER_MM, SHEAVES } from './layout.gen'
import { Workspace } from './resort-module'
import { padRadius, type LiftMap, type Look } from './resort'
import { type Paint, Shape, SNOW, type Triple, up, v } from './shape'

const bench = new Workspace()
export function bogies(l: LiftMap) {
  if (l.way === 'back') return new Float64Array()
  const n = l.towers.length * BOGIE
  const at = bench.reserve(n * 8 + l.line.byteLength)
  const heads = new Float64Array(bench.buffer, at, n)
  const line = new Float32Array(bench.buffer, at + n * 8, l.line.length)
  line.set(l.line)
  l.towers.forEach(({ x, z, ground }, i) => {
    heads[i * BOGIE] = x
    heads[i * BOGIE + 2] = z
    heads[(i + 1) * BOGIE - 1] = ground
  })
  bench.e.jp_bogies(line.byteOffset, line.length, l.gap, l.gauge, l.full, DAY_S, at, n)
  return heads.slice()
}

const POSTS: Record<Look['post'], Paint> = {
    brown: [0.034, 0.027, 0.024, 0],
    navy: [0.022, 0.031, 0.055, 0],
    green: [0.016, 0.045, 0.036, 0],
    grey: [0.13, 0.145, 0.16, 0],
    red: [0.42, 0.06, 0.02, 0],
  },
  STEEL: Paint = [0.3, 0.32, 0.34, 29]

const ring = (x: number, size: number, n = 18) =>
  Array.from({ length: n }, (_, i): Triple => {
    const a = (2 * Math.PI * i) / n
    return [x, Math.cos(a) * size, Math.sin(a) * size]
  })

// Spin only this mesh. The wheel is the same on either side,
// with the axle on the inside and the six ribs facing out.
export function sheave() {
  const m = new Shape()
  const rim: Paint = [0.37, 0.404, 0.432, 36],
    tread: Paint = [0.015, 0.018, 0.022, 35],
    shaft: Paint = [0.124, 0.142, 0.159, 36]
  const r = LINER_MM / 1000
  m.loft([ring(-0.036, 0.123), ring(-0.036, r), ring(0.036, r), ring(0.036, 0.123)], tread, 'tube')
  m.loft(
    [ring(-0.041, 0.103), ring(-0.038, 0.128), ring(0.041, 0.128), ring(0.044, 0.103), ring(-0.041, 0.103)],
    rim,
    'tube',
  )
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI * i) / 3
    const end = (t: number): Triple => [0.009, t * Math.cos(a), t * Math.sin(a)]
    m.bar([end(0.029), end(0.114)], 0.018, shaft, 4)
  }
  m.loft([ring(-0.052, 0.048, 12), ring(0.048, 0.048, 12)], rim, 'solid')
  m.loft([ring(0.048, 0.027, 6), ring(0.058, 0.024, 6)], shaft, 'solid')
  return m
}

// All distances are relative to the rope at the head of the post.
// Across points to the right as we look up the line.
export function tower(m: Shape, l: LiftMap, i: number, heads: Float64Array, fittings = m) {
  const at = i * BOGIE
  const [x, y, z, rx, rz, r, side, , , grade] = heads.subarray(at, at + 10)
  const right = [rx, rz],
    on = [rz, -rx],
    post = POSTS[l.look.post]
  const p = (a: number, h: number, b = 0): Triple => [x + rx * a + rz * b, y + h, z + rz * a - rx * b]
  const base = l.towers[i].ground - y
  const cast: Paint = [0.135, 0.145, 0.164, 29]
  const wrap: Paint = l.look.round ? [0.028, 0.079, 0.102, 27] : [0.077, 0.091, 0.119, 27]
  const trim: Paint = [0.88, 0.274, 0.021, 42]
  // A cabin on a steep span reaches the beam before the grip does.
  const top = side > 0 ? -0.029 : 0.231
  const steel = l.look.round ? STEEL : post
  if (l.look.round) {
    m.bar([p(0, base - 1.6), p(0, top)], 0.415, post, 12)
    if (base < -9) fittings.hoop(p(0, 0), 0.46, y + base * 0.5, 0.46, y + base * 0.5 + 0.117, STEEL, 12)
  } else {
    const h = (top - (base - 1.6)) * 0.5
    m.box(p(0, top - h), v(0.458, right), up(h), v(0.458, on), post, 0.696)
  }
  // Wrap the shaft down into the snow. The taper rolls over at the top.
  // Two straps pull the seam of the cover in against the foam.
  // Leave them inside the collision circle even on the corners.
  const pad = padRadius(l),
    lip = base + 2.03
  const circle = (h: number, radius: number) =>
    Array.from({ length: 16 }, (_, i) => {
      const a = (2 * Math.PI * i) / 16
      return p(Math.sin(a) * radius, lip + h, Math.cos(a) * radius)
    })
  m.loft([circle(-3.55, pad - 0.008), circle(-0.063, pad - 0.008)], wrap, 'tube')
  m.loft([circle(-0.063, pad - 0.008), circle(0.036, pad - 0.051), circle(0.06, 0.388)], wrap, 'tube')
  const seam: Paint = [0.009, 0.013, 0.024, 42]
  for (const d of [0.23, 0.421, 1.64]) {
    fittings.loft([circle(-d - 0.071, pad), circle(-d, pad)], d < 1 ? trim : seam, 'tube')
  }
  fittings.bar([p(0, base - 0.59, -pad + 0.009), p(0, lip - 0.067, -pad + 0.009)], 0.008, seam, 4)
  // The yellow marker faces the run, opposite the ladder.
  const h = base + 2.77
  const ink: Paint = [0.008, 0.011, 0.014, 0]
  fittings.box(p(0, h, 0.441), v(0.23, right), up(0.307), v(0.059, on), STEEL)
  const plate = (w: number, t: number, b: number, y: number, d: number, colour: Paint) => {
    fittings.face([p(-w, h + y - b, d), p(w, h + y - b, d), p(t, h + y + b, d), p(-t, h + y + b, d)], colour)
  }
  plate(0.228, 0.228, 0.305, 0, 0.502, [0.87, 0.88, 0.86, 0])
  plate(0.215, 0.018, 0.189, 0.04, 0.504, ink)
  plate(0.173, 0.009, 0.153, 0.033, 0.506, [0.99, 0.619, 0.012, 32])
  plate(0.009, 0.021, 0.054, 0.047, 0.508, ink)
  plate(0.014, 0.014, 0.014, -0.046, 0.508, ink)
  plate(0.212, 0.212, 0.031, -0.255, 0.504, [0.562, 0.028, 0.009, 43])

  // A ladder on the far face stops short of the thick wrap.
  const ladder = base + 2.36
  for (const a of [-0.21, 0.21])
    fittings.bar(
      [p(a, ladder, -0.565), p(a, top + 0.578, -0.565), p(a, top + 0.637, -0.506), p(a, top + 0.637, -0.343)],
      0.027,
      STEEL,
      4,
    )
  for (let h = top + 0.23; h > ladder; h -= 0.33)
    fittings.bar([p(-0.21, h, -0.565), p(0.21, h, -0.565)], 0.02, STEEL, 3)
  for (let h = top; h > ladder; h -= 2.96) fittings.bar([p(0, h, -0.56), p(0, h, -0.3)], 0.046, cast, 4)

  // The head and the smaller beam used to lift the unloaded rope.
  m.box(p(0, top), v(r - 0.298, right), up(0.145), v(0.214, on), steel)
  for (const d of [-1, 1]) fittings.box(p(0, top + d * 0.15), v(r - 0.29, right), up(0.019), v(0.271, on), cast)
  const high = 1.94
  m.box(p(0, high), v(r + 0.26, right), up(0.077), v(0.092, on), steel)
  fittings.box(p(0, high + 0.104), v(r + 0.269, right), up(0.027), v(0.109, on), SNOW, 0.973)
  for (const hand of [-1, 1]) {
    const q = (a: number, h: number, b = 0) => p((r - a) * hand, h, b)
    const knee = q(r * 0.53, top + 0.1)
    m.bar([q(0.021, high), knee, p(0.077 * hand, high)], 0.079, steel, 4)
    m.bar([p(hand * 0.27, top - 0.78), q(r * 0.53, top - 0.14)], 0.088, cast, 4)
    fittings.bar([q(-0.126, high - 0.108), q(-0.126, high + 0.145)], 0.038, STEEL, 5)

    // Two axle journals hang from each rocker. A pin in its
    // middle carries the weight back to the backbone and walkway.
    const point = (k: number) => [heads[at + 10 + k * 2], heads[at + 11 + k * 2]]
    const brackets: Triple[] = []
    for (let k = 0; k < SHEAVES; k += 2) {
      const [b, h] = point(k),
        [next, end] = point(k + 1)
      const mid = (b + next) * 0.5,
        pivot = (h + end) * 0.5
      for (const [z, y] of [
        [b, h],
        [next, end],
      ])
        fittings.bar([q(0.18, y, z), q(0.044, y, z)], 0.038, cast, 6)
      fittings.bar([q(0.133, h, b), q(0.133, pivot, mid), q(0.133, end, next)], 0.079, STEEL, 4)
      fittings.bar([q(0.233, pivot, mid), q(0.072, pivot, mid)], 0.066, cast, 6)
      fittings.bar([q(0.07, pivot, mid), q(0.061, pivot, mid)], 0.049, [0.42, 0.032, 0.015, 43], 6)
      brackets.push(q(0.23, pivot, mid))
    }
    m.bar(brackets, 0.107, cast, 4)
    m.bar([q(0.45, top), q(0.308, -side * 0.183), q(0.203, -side * 0.19)], 0.089, STEEL, 8)
    const edge = (b: number, above: number) => q(0.766, top + above + grade * b, b)
    // The treads follow the rise of the cable.
    const along: Triple = [rz * 1.36, grade * 1.36, -rx * 1.36]
    m.box(q(0.555, top + 0.107), v(0.226, right), up(0.029), along, cast)
    fittings.bar(
      [edge(-1.28, 0.116), edge(-1.28, 0.818), edge(-1.19, 0.9), edge(1.19, 0.9), edge(1.28, 0.818), edge(1.28, 0.116)],
      0.029,
      STEEL,
      5,
    )
    fittings.bar([edge(-1.28, 0.494), edge(1.28, 0.494)], 0.019, STEEL, 4)
    fittings.bar([edge(0, 0.103), edge(0, 0.897)], 0.03, STEEL, 5)
  }
}
