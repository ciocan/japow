import { heightAt, type Resort } from './resort'

export type Point = [x: number, z: number]
export type Splits = [number, number, number]
export type Jumps = [number, number, number, number, number]
export interface FoxRun {
  id: string
  resort: string
  to: string
  points: Point[]
  /** Raise when a detour or new jump layouts would put an old ghost off the line. */
  revision?: number
  /** Where to leave gaps in the added trees at bake time. Two point indices, then metres either side. */
  glade?: [from: number, to: number, room: number]
  /** Keep landmarks for an old scorecard. Otherwise count four equal sections. */
  splits?: Splits
  /** Five rolls per ride, in metres from the start. */
  rolls: Jumps[]
  /** Metres along the line, then metres to the right for the pair of birds. */
  spots: [along: number, side: number][]
}

// As in game/hill.blood, between the middle two samples.
function curve(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

/** Use up to five samples between bends. The Blood line holds 512 points with its end. */
export function smooth(points: Point[]) {
  const end = points.length - 1
  if (end < 1 || end >= 512) throw Error('A fox line needs 2 to 512 points')
  const steps = Math.min(5, Math.floor(511 / end))
  const line = new Float32Array(2 * (steps * end + 1))
  for (let i = 0; i < end; i++) {
    const a = points[Math.max(0, i - 1)],
      b = points[i],
      c = points[i + 1],
      d = points[Math.min(i + 2, end)]
    for (let k = 0; k < steps; k++)
      for (let j = 0; j < 2; j++) line[2 * (steps * i + k) + j] = curve(a[j], b[j], c[j], d[j], k / steps)
  }
  line.set(points[end], line.length - 2)
  return line
}

/** Walk the curve once for each perch, before the ride begins. */
export function place(line: Float32Array, along: number, side: number): Point {
  let s = Math.max(0, along)
  for (let j = 2; j < line.length; j += 2) {
    const x = line[j - 2],
      z = line[j - 1],
      dx = line[j] - x,
      dz = line[j + 1] - z,
      d = Math.hypot(dx, dz)
    if (d > 0 && (s <= d || j === line.length - 2)) {
      const t = Math.min(1, s / d)
      return [x + t * dx - (side * dz) / d, z + t * dz + (side * dx) / d]
    }
    s -= d
  }
  return [line[line.length - 2], line[line.length - 1]]
}

export function perches(run: FoxRun, map: Resort, line = smooth(run.points)) {
  const birds = new Float32Array(run.spots.length * 9)
  let at = 0
  function perch(s: number, u: number) {
    const [x, z] = place(line, s, u)
    birds[at++] = x
    birds[at++] = heightAt(map, x, z) + 1.15
    birds[at++] = z
  }
  for (const [s, u] of run.spots) {
    perch(s, 0)
    // Put them abreast. One behind the other looks like a single bird from uphill.
    perch(s, u - 0.5)
    perch(s, u + 0.5)
  }
  return birds
}

export function prepare(run: FoxRun, map: Resort, jumps = run.rolls[0]) {
  const line = smooth(run.points)
  const [x, z] = run.points[0]
  const stride = (line.length - 2) / (run.points.length - 1)
  const dir = Math.atan2(line[stride] - x, z - line[stride + 1])
  const finish = run.points[run.points.length - 1]
  return { start: { x, z, dir }, line, birds: perches(run, map, line), finish, jumps, splits: run.splits }
}
