// The last 3.35 m at each end of the survey are past the wheel.
// A fixed chair follows the rope. A detachable grip takes a lower
// rail and slows down while the rope keeps going above it.
import { DAY_S, WHEEL_CM } from './layout.gen'
import type { LiftMap, Look } from './resort'
import { Shape, type Paint, type Triple, up, v } from './shape'

const finish: Record<Look['gear'], Paint> = {
  blue: [0.15, 0.27, 0.37, 5],
  yellow: [0.51, 0.35, 0.032, 5],
  brown: [0.05, 0.036, 0.032, 5],
  grey: [0.2, 0.22, 0.24, 5],
  red: [0.42, 0.06, 0.02, 5],
  black: [0.025, 0.026, 0.03, 5],
}
const steel: Paint = [0.28, 0.315, 0.35, 29],
  shadow: Paint = [0.035, 0.04, 0.05, 0],
  rubber: Paint = [0.016, 0.021, 0.027, 0],
  bearing: Paint = [0.135, 0.162, 0.204, 5],
  edge: Paint = [0.56, 0.6, 0.63, 5],
  warning: Paint = [0.86, 0.39, 0.01, 0]
const TAU = Math.PI * 2,
  inset = WHEEL_CM / 100,
  arms = 12

function along(l: LiftMap, k: number, d: number): Triple {
  const { line, gap } = l
  const p = k ? line.length / 3 - 1 - d / gap : d / gap
  const i = Math.max(0, Math.min(line.length / 3 - 2, Math.floor(p))),
    f = p - i
  const q = (n: number) => line[i * 3 + n] * (1 - f) + line[i * 3 + n + 3] * f
  return [q(0), q(1), q(2)]
}

// The rail and the rope meet just beyond the last set of tyres.
// King No.3 Six has a bank of wheels less than two metres on.
const join = 14.85
function rise(l: LiftMap, d: number) {
  const u = Math.max(0, Math.min(1, (d - 6) / (join - 6)))
  return l.creep < l.full ? 0.51 * (1 - u * u * (3 - 2 * u)) : 0
}

export function ends(l: LiftMap, k: number) {
  const centre = along(l, k, inset)
  const { line, gauge } = l
  const dx = line.at(-3)! - line[0],
    dz = line.at(-1)! - line[2]
  const scale = (k ? -1 : 1) / Math.hypot(dx, dz)
  const on = [dx * scale, dz * scale],
    right = [-on[1], on[0]]
  const r = Math.abs(gauge) / 2,
    high = rise(l, inset)
  const at = (a: number, h: number, b: number): Triple => [
    centre[0] + a * right[0] + b * on[0],
    centre[1] + h,
    centre[2] + a * right[1] + b * on[1],
  ]
  return { r, high, at, on, right, centre }
}

export function wheels(l: LiftMap) {
  if (l.way === 'back') return Array<number>(8).fill(0)
  const points = [0, 1].flatMap((k) => {
    const e = ends(l, k)
    return e.at(0, e.high, 0)
  })
  // Round to a whole number of spokes over a day. No jump when
  // the shared lift clock returns to zero after 84 seconds.
  const beat = TAU / (arms * DAY_S)
  const rate = beat * Math.round((2 * l.full) / l.gauge / beat)
  return [Math.abs(l.gauge) * 0.5 - (l.full > l.creep ? 0.034 : 0.115), rate, ...points]
}

const ring = (r: number, h: number, k = 72): Triple[] =>
  Array.from({ length: k }, (_, i) => [r * Math.cos((i * TAU) / k), h, r * Math.sin((i * TAU) / k)])

/** The live wheel is drawn once for every visible end. Its radius
 * is one here. The instance supplies the measured radius in x and z. */
export function bullwheel() {
  const m = new Shape()
  const rim: Paint = [0.225, 0.25, 0.28, 40],
    black: Paint = [0.013, 0.018, 0.023, 42],
    paint: Paint = [0.68, 0.383, 0.024, 43],
    silver: Paint = [0.67, 0.73, 0.77, 40]
  m.loft([ring(0.934, -0.077), ring(0.99, -0.077), ring(0.998, -0.052)], rim, 'tube')
  m.loft([ring(0.998, -0.052), ring(0.99, 0), ring(0.998, 0.052)], black, 'tube')
  m.loft([ring(0.998, 0.052), ring(0.99, 0.077), ring(0.934, 0.077), ring(0.934, -0.077)], rim, 'tube')
  m.loft(
    [
      ring(0.052, -0.216, 36),
      ring(0.06, -0.195, 36),
      ring(0.06, -0.139, 36),
      ring(0.155, -0.139, 36),
      ring(0.184, -0.119, 36),
      ring(0.184, 0.088, 36),
      ring(0.153, 0.113, 36),
    ],
    paint,
    'solid',
  )
  for (let i = 0; i < arms; i++) {
    const t = (i * TAU) / arms
    const x: Triple = [Math.cos(t), 0, Math.sin(t)],
      z: Triple = [-x[2], 0, x[0]]
    const p = (a: number, h: number, b: number): Triple => [x[0] * a + z[0] * b, h, x[2] * a + z[2] * b]
    // The flange follows the web all the way to the hub.
    m.box(p(0.554, 0, 0), p(0.383, 0, 0), up(0.064), p(0, 0, 0.009), rim)
    m.box(p(0.554, -0.063, 0), p(0.383, 0, 0), up(0.009), p(0, 0, 0.023), paint)
    m.box(p(0.873, -0.027, 0), p(0.061, 0, 0), up(0.036), p(0, 0, 0.035), rim)
    for (const a of [0.16, 0.894]) m.bar([p(a, -0.087, 0), p(a, a > 0.5 ? -0.074 : -0.136, 0)], 0.008, silver, 6)
  }
  return m
}

export function cables(m: Shape, l: LiftMap) {
  const end = (l.line.length / 3 - 1) * l.gap
  const { right, r } = ends(l, 0)
  for (const side of [-1, 1]) {
    const path: Triple[] = []
    const point = (d: number) => {
      const [x, y, z] = along(l, 0, d)
      path.push([x + r * side * right[0], y + rise(l, Math.min(d, end - d)), z + r * side * right[1]])
    }
    point(inset)
    for (let i = 1; i < l.line.length / 3 - 1; i++) {
      const d = i * l.gap
      if (l.full > l.creep) {
        for (const t of [join, end - join]) {
          if (d - l.gap < t - 0.05 && d > t + 0.05) point(t)
        }
      }
      if (d > inset + 0.05 && d < end - inset - 0.05) point(d)
    }
    point(end - inset)
    m.bar(path, 0.035, shadow, 4)
  }
}

function column(m: Shape, at: ReturnType<typeof ends>['at'], b: number, h: number, paint: Paint) {
  const circle = (r: number, y: number): Triple[] =>
    Array.from({ length: 16 }, (_, i) => at(r * Math.cos((i * TAU) / 16), y, b + r * Math.sin((i * TAU) / 16)))
  m.loft([circle(0.5, -5.7), circle(0.445, h - 1.05), circle(0.376, h - 0.82), circle(0.357, h - 0.44)], paint, 'solid')
  m.loft([circle(0.463, h - 1.08), circle(0.463, h - 1.004)], bearing, 'tube')
  m.loft(
    [circle(0.395, h - 0.475), circle(0.395, h - 0.423), circle(0.287, h - 0.346), circle(0.27, h - 0.251)],
    steel,
    'solid',
  )
  m.loft([circle(0.296, h - 0.31), circle(0.296, h - 0.247)], shadow, 'tube')
  m.loft(
    [
      circle(0.269, h - 0.261),
      circle(0.305, h - 0.205),
      circle(0.305, h - 0.145),
      circle(0.236, h - 0.145),
      circle(0.215, h - 0.225),
    ],
    bearing,
    'solid',
  )
}

/** Rope, rail and load-bearing posts. Stay inside the empty
 * space between the two lines, even on a six seater. */
export function drive(m: Shape, l: LiftMap, k: number) {
  const { r, at, high, on, right } = ends(l, k)
  const paint = finish[l.look.gear]
  column(m, at, 0, high, paint)
  const curve = (a: number, y: number): Triple[] =>
    Array.from({ length: 25 }, (_, i) => at(a * Math.cos((TAU * i) / 48), y, -a * Math.sin((TAU * i) / 48)))
  m.bar(curve(r, high), 0.035, shadow, 6)
  if (!high) return
  // The grip runs under a horseshoe rail at walking speed.
  m.bar(curve(r, 0.195), 0.064, steel, 7)
  m.bar(curve(r - 0.16, 0.271), 0.094, paint, 6)
  // Carry the rail on the post below the spinning flange.
  for (let i = 0; i < 5; i++) {
    const a = (TAU * i) / 8
    const radial = (d: number, h: number) => at(d * Math.cos(a), h, -d * Math.sin(a))
    m.bar(
      [radial(0.29, -0.07), radial(0.48, 0.015), radial(0.72, 0.128), radial(r - 0.37, 0.264), radial(r - 0.207, 0.28)],
      0.052,
      steel,
      6,
    )
    m.bar([radial(0.42, -0.49), radial(r - 0.91, 0.114)], 0.038, bearing, 6)
  }
  const length = 11.2
  const pier = length - 1.15
  column(m, at, pier, 0.54, paint)
  m.box(at(0, 0.278, pier), v(r - 0.16, right), up(0.116), v(0.218, on), paint)
  for (const side of [-1, 1]) {
    const a = side * r
    m.bar([at(a, 0.195, 0), at(a, 0.195, length)], 0.064, steel, 7)
    m.box(at(a - side * 0.16, 0.271, length / 2), v(0.09, right), up(0.088), v(length / 2, on), paint)
  }
}

// Tread, steel hubs and the row of tyres that carry a detached
// chair around the wheel. The uprights and rails remain at a distance.
export function conveyor(m: Shape, l: LiftMap, k: number) {
  if (l.way === 'back') return
  const { r, high, at } = ends(l, k)
  const bolt = (a: number, b: number) => {
    const x = r * Math.cos(a),
      z = b - r * Math.sin(a)
    const spot = (u: number, h: number, v: number): Triple =>
      at(x + u * Math.cos(a) + v * Math.sin(a), h, z - u * Math.sin(a) + v * Math.cos(a))
    const tyre = (y: number, radius: number, n = 10): Triple[] =>
      Array.from({ length: n }, (_, i) =>
        spot(y, 0.228 + radius * Math.cos((i * TAU) / n), radius * Math.sin((i * TAU) / n)),
      )
    m.loft([tyre(0.031, 0.114), tyre(0.127, 0.114)], rubber, 'solid')
    m.loft([tyre(0.129, 0.066, 8), tyre(0.154, 0.052, 8)], bearing, 'solid')
    m.bar([spot(-0.148, 0.228, 0), spot(0.165, 0.228, 0)], 0.024, edge, 6)
  }
  if (high) {
    const count = Math.ceil((Math.PI * r) / 0.49)
    for (let i = 0; i < count; i++) bolt(((i + 0.5) * Math.PI) / count, 0)
    for (let j = 0; j < 20; j++) for (const a of [0, Math.PI]) bolt(a, 0.28 + j * 0.55)
  }
  for (const b of high ? [0, 10.05] : [0]) {
    const height = b ? 0.54 : high
    for (let i = 0; i < 12; i++) {
      const t = (TAU * i) / 12
      const axis = (y: number) => at(0.389 * Math.cos(t), height + y, b + 0.389 * Math.sin(t))
      m.bar([axis(-0.516), axis(-0.391)], 0.034, edge, 6)
    }
    for (const y of [-1.34, -1.62]) {
      const band = (d: number): Triple[] =>
        Array.from({ length: 16 }, (_, i) =>
          at(0.474 * Math.cos((TAU * i) / 16), height + y + d, b + 0.474 * Math.sin((TAU * i) / 16)),
        )
      m.loft([band(0), band(0.12)], warning, 'tube')
    }
  }
}
