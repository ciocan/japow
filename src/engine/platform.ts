// The last few metres on foot. Only the near end needs its ropes,
// the pass readers and the marks pressed into the snow.
import { station } from './station'
import { booth, canopy } from './canopy'
import { conveyor } from './wheel'
import { SKATE_CM, WALK_CM } from './layout.gen'
import { CABIN, heightAt, platform, type LiftMap, type Resort } from './resort'
import { Shape, type Paint, type Triple, up, v } from './shape'

const red: Paint = [0.66, 0.015, 0.016, 0],
  blue: Paint = [0.022, 0.17, 0.56, 0],
  navy: Paint = [0.018, 0.033, 0.059, 0],
  steel: Paint = [0.275, 0.307, 0.339, 5],
  zinc: Paint = [0.55, 0.58, 0.61, 5],
  amber: Paint = [0.93, 0.46, 0.012, 0],
  dark: Paint = [0.015, 0.019, 0.023, 0],
  white: Paint = [0.95, 0.95, 0.91, 0],
  go: Paint = [0.07, 0.92, 0.47, 0]

type Point = [number, number]

export function lane(map: Resort, l: LiftMap, k: number) {
  const m = new Shape(),
    p = platform(l, k)
  conveyor(m, l, k)
  if (l.way !== 'back') {
    station(m, l, k, true, map.lifts[map.lifts.indexOf(l) + 1], map.lifts)
    canopy(m, l, k, true)
    booth(m, l, k, true)
  }
  const { line, gauge } = l,
    top = k === 1,
    s = l.sheds[k]
  const i = top ? line.length - 3 : 0
  const dx = line.at(-3)! - line[0],
    dz = line.at(-1)! - line[2],
    d = (top ? -1 : 1) / Math.hypot(dx, dz)
  const on = [dx * d, dz * d],
    right = [-on[1], on[0]]
  const side = Math.sign(gauge),
    mid = gauge * 0.5,
    cabin = l.seat === CABIN
  // Paint follows the surveyed snow, including the rise outside the hall.
  const surface = (a: number, b: number, h: number): Triple => {
    const x = line[i] + a * right[0] + b * on[0],
      z = line[i + 2] + a * right[1] + b * on[1]
    return [x, heightAt(map, x, z) + h, z]
  }
  const posts = new Set<string>()
  const post = (a: number, b: number, colour: Paint, high = 1.04) => {
    const key = a + ',' + b
    if (posts.has(key)) return
    posts.add(key)
    const [x, y, z] = surface(a, b, 0)
    const pole = (lo: number, hi: number, w: number, col: Paint) =>
      m.bar(
        [
          [x, y + lo, z],
          [x, y + hi, z],
        ],
        w,
        col,
        6,
      )
    pole(-0.18, high, 0.032, steel)
    pole(-0.08, 0.12, 0.064, dark)
    pole(high - 0.23, high + 0.022, 0.049, colour)
    pole(high - 0.09, high - 0.054, 0.051, white)
  }
  // Slack webbing between two stakes. Each span slopes with the snow.
  const rope = ([a, b]: Point, [c, e]: Point, colour: Paint) => {
    const steps = Math.ceil(Math.hypot(c - a, e - b) / 3.45)
    for (let j = 0; j <= steps; j++) {
      const x = a + ((c - a) * j) / steps,
        z = b + ((e - b) * j) / steps
      post(j === steps ? c : x, j === steps ? e : z, colour)
      if (!j) continue
      const u = x - (c - a) / steps,
        t = z - (e - b) / steps
      const strap = (f: number, h: number) => surface(u + (x - u) * f, t + (z - t) * f, h)
      m.loft(
        [
          [strap(0, 0.84), strap(0, 0.91)],
          [strap(0.5, 0.767), strap(0.5, 0.837)],
          [strap(1, 0.84), strap(1, 0.91)],
        ],
        colour,
      )
    }
  }
  const mark = (a: number, b: number, da: number, db: number, size: number, colour: Paint) => {
    const point = (x: number, y: number) => surface(a + size * (x * db + y * da), b + size * (y * db - x * da), 0.038)
    for (const dir of [-1, 1])
      m.face([point(0, 0.32), point(dir * 0.47, -0.02), point(dir * 0.47, -0.235), point(0, 0.105)], colour)
  }
  const stripe = (a: number, b: number, half: number) => {
    for (let j = -1; j < 1; j++)
      m.face(
        [
          surface(a + j * half, b - 0.086, 0.032),
          surface(a + (j + 1) * half, b - 0.086, 0.032),
          surface(a + (j + 1) * half, b + 0.086, 0.032),
          surface(a + j * half, b + 0.086, 0.032),
        ],
        red,
      )
  }
  // A dark face on the pass reader, with a bright arrow visible from
  // the approach. The back has a white bar across a red disc.
  const gate = (a: number, b: number, da: number, db: number, open: boolean) => {
    const across = [db * right[0] - da * on[0], db * right[1] - da * on[1]]
    const front = [da * right[0] + db * on[0], da * right[1] + db * on[1]]
    const [x, y, z] = surface(a, b, 0)
    const at = (u: number, h: number, f: number): Triple => [
      x + u * across[0] + f * front[0],
      y + h,
      z + u * across[1] + f * front[1],
    ]
    m.bar([at(0, -0.17, 0), at(0, 1.35, 0)], 0.046, steel, 8)
    m.bar([at(0, -0.13, 0), at(0, 0.82, 0)], 0.102, open ? blue : amber, 8)
    m.bar([at(0, 0.64, 0), at(0, 0.71, 0)], 0.104, white, 8)
    if (open) {
      m.box(at(0, 1, 0.04), v(0.122, across), up(0.32), v(0.129, front), zinc, 0.91)
      m.box(at(0, 1.28, 0), v(0.165, across), up(0.188), v(0.15, front), navy, 0.88)
      m.box(at(0, 1.475, 0), v(0.16, across), up(0.022), v(0.16, front), zinc)
      m.face(
        [at(-0.108, 1.19, -0.153), at(0.108, 1.19, -0.153), at(0.108, 1.39, -0.153), at(-0.108, 1.39, -0.153)],
        dark,
      )
      for (const side of [-1, 1])
        m.face(
          [at(0, 1.365, -0.16), at(side * 0.082, 1.28, -0.16), at(side * 0.082, 1.225, -0.16), at(0, 1.306, -0.16)],
          go,
        )
    }
    const face = open ? 0.162 : -0.11
    const disc = Array.from({ length: 14 }, (_, j) =>
      at(0.176 * Math.cos((j * Math.PI) / 7), 1.282 + 0.176 * Math.sin((j * Math.PI) / 7), face),
    )
    m.loft([disc, disc.map(([x, y, z]): Triple => [x + front[0] * 0.026, y, z + front[1] * 0.026])], red, 'solid')
    const pos = open ? face + 0.032 : face - 0.006
    m.face([at(-0.119, 1.249, pos), at(0.119, 1.249, pos), at(0.119, 1.315, pos), at(-0.119, 1.315, pos)], white)
  }

  // A cover has open sides. A long hall can end before the
  // wheel. Fill the gaps between its walls and the end of the ramp.
  const room = s.kind === 'hall' || s.kind === 'gable' || s.kind === 'stilts'
  const centre = (s.x - line[i]) * on[0] + (s.z - line[i + 2]) * on[1]
  const first = centre - s.long / 2,
    last = centre + s.long / 2
  if (top) {
    // Off the line first. A side exit often runs across the wheel.
    stripe(-mid, 6, cabin ? 0.86 : 1.04)
    const way = -l.door
    if (way) {
      const x = way * (Math.abs(gauge) * 0.5 + 2.25)
      mark(x, way * mid > 0 ? -2.8 : 2.5, way, 0, 0.81, blue)
    } else {
      mark(-mid, -1.2, 0, -1, 0.88, blue)
      if (p.rear < -5) mark(-mid, p.rear + 1, 0, -1, 0.88, blue)
    }
    if (l.way !== 'up') return m
    if (s.kind !== 'deck' && (!room || last < p.front - 0.6)) {
      const start = room ? last : p.rear
      for (const a of [p.left, p.right]) {
        if (Math.sign(a) === way) {
          if (start < -6.68) rope([a, start], [a, -6.12], blue)
          rope([a, Math.max(6.32, start)], [a, p.front], blue)
        } else {
          rope([a, start], [a, p.front], way ? red : blue)
        }
      }
      if (way && !room) rope([p.left, p.rear], [p.right, p.rear], red)
    }
    if (!way) {
      // No skiing uphill through an unloading ramp.
      for (const a of [-4.62, 4.62]) gate(a, p.rear + 0.22, 0, 1, false)
    }
    return m
  }
  const x = mid + (side * (cabin ? WALK_CM : SKATE_CM)) / 100
  const edge = p.reach * side
  const [aisle, row, spacing] = p.readers
  if (p.gate) {
    for (const a of [-1, 1]) gate(aisle, row + spacing * a, -side, 0, true)
    mark(edge + side * 2.35, p.gate, -side, 0, 1.05, blue)
    mark(edge - side * 1.1, p.gate, -side, 0, 0.92, blue)
    if (room && first > p.rear + 0.6) {
      const far = side < 0 ? p.right : p.left
      rope([p.left, p.rear], [p.right, p.rear], red)
      rope([far, p.rear], [far, first], red)
      if (first > p.gate + 2.35) {
        rope([edge, p.rear], [edge, p.gate - 2.12], blue)
        rope([edge, p.gate + 2.12], [edge, first], blue)
      } else {
        rope([edge, p.rear], [edge, first], blue)
      }
    }
    if (Math.abs(x - edge) > 5) {
      for (const a of [-1, 1])
        rope([edge - side * 0.56, p.gate + a * 1.7], [x + side * 2.24, p.gate + a * 1.7], a < 0 ? red : blue)
    }
  } else {
    // Leave the outer rope open for a transfer from another lift.
    for (const a of [-1, 1]) gate(aisle + spacing * a, row, 0, 1, true)
    for (const b of [p.rear - 2.1, p.rear + 1.24]) mark(aisle, b, 0, 1, 0.97, blue)
    mark(x, 2.52, 0, 1, 0.97, blue)
    rope([edge, p.rear + 0.36], [edge, 5.48], blue)
    rope([edge, 9.24], [edge, p.front], red)
    mark(edge + side * 1.25, 7.35, -side, 0, 0.97, blue)
    if (l.way === 'up') {
      const far = side < 0 ? p.right : p.left
      rope([far, p.rear], [aisle - 1.84 * side, p.rear], red)
      rope([far, p.rear], [far, p.front], red)
    }
  }
  // Keep the gate for people on the snow away from the return rope.
  if (l.way !== 'back' && s.kind !== 'none') {
    gate(0, p.front - 0.4, 0, -1, false)
  }
  const wait = cabin ? mid + side * 1.92 : mid
  mark(cabin ? x : (x + wait) * 0.5, 9.14, cabin ? 0 : -side * 0.52, cabin ? 1 : 0.854, 0.73, blue)
  stripe(wait, cabin ? 12 - l.creep * 1.52 : 12, cabin ? 0.62 : 1.56)
  return m
}
