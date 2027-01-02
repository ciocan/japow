import { FoxBest, type Records, type Scorecard } from './fox-best'
import { FOX_RUNS, type FoxRun, type Point } from './isola'
import { heightAt, type Resort } from './resort'
export { keepBest } from './fox-best'
export { FOX_RUNS, type FoxRun, type Point, type Jumps } from './isola'

// As in game/hill.blood, between the middle two samples.
function curve(a: number, b: number, c: number, d: number, t: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

/** Five steps per span. Use closer points to thread the gaps between trunks. */
export function smooth(points: Point[]) {
  const end = points.length - 1
  const line = new Float32Array(2 * (5 * end + 1))
  for (let i = 0; i < end; i++) {
    const a = points[Math.max(0, i - 1)],
      b = points[i],
      c = points[i + 1],
      d = points[Math.min(i + 2, end)]
    for (let k = 0; k < 5; k++)
      for (let j = 0; j < 2; j++) line[10 * i + 2 * k + j] = curve(a[j], b[j], c[j], d[j], k / 5)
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
  const dir = Math.atan2(line[10] - x, z - line[11])
  const finish = run.points[run.points.length - 1]
  return { start: { x, z, dir }, line, birds: perches(run, map, line), finish, jumps }
}

const PLAYED = 'japow-fox-lines'
const ROLLS = 'japow-fox-rolls'

/** Draw without replacement. Keep the last line out of the first draw after a shuffle. */
export function solo(resort: string, map: Resort, storage?: Records, random = Math.random) {
  const runs = FOX_RUNS.filter((r) => r.resort === resort)
  if (!runs.length) throw Error('There is no fox run here')
  let played: string[] = []
  const lastRolls = new Map<string, number>()
  try {
    const ids: unknown = JSON.parse((storage ?? localStorage).getItem(PLAYED) ?? '[]')
    if (
      Array.isArray(ids) &&
      new Set(ids).size === ids.length &&
      ids.every((id: unknown): id is string => runs.some((r) => r.id === id))
    )
      played = ids
  } catch {
    // A private window can still shuffle the lines while the page is open.
  }
  try {
    const saved: unknown = JSON.parse((storage ?? localStorage).getItem(ROLLS) ?? '{}')
    if (saved && typeof saved === 'object') {
      for (const [id, n] of Object.entries(saved)) {
        if (typeof n === 'number' && Number.isInteger(n) && runs.find((r) => r.id === id)?.rolls[n])
          lastRolls.set(id, n)
      }
    }
  } catch {
    // Older pages have only a line history.
  }
  const best = new FoxBest(storage)
  let set = 0
  let current: FoxRun | undefined
  function start(same = false, replay = false) {
    if (!same || !current) {
      const last = played.at(-1)
      if (played.length === runs.length) played = []
      const left = runs.filter((r) => !played.includes(r.id) && (runs.length === 1 || r.id !== last))
      current = left[Math.floor(random() * left.length)]
      played.push(current.id)
      const skip = lastRolls.get(current.id)
      set = Math.floor(random() * (current.rolls.length - Number(skip !== undefined)))
      if (skip !== undefined && current.rolls.length > 1 && set >= skip) set++
      lastRolls.set(current.id, set)
      try {
        const store = storage ?? localStorage
        store.setItem(PLAYED, JSON.stringify(played))
        store.setItem(ROLLS, JSON.stringify(Object.fromEntries(lastRolls)))
      } catch {
        // Keep the draw in memory.
      }
    }
    const saved = best.begin(current.id, replay || (same && best.ghost.on))
    // Practice the same five jumps on a retry. A ride with the ghost
    // uses the five it saw, even when the new draw was different.
    if (replay && saved !== undefined && current.rolls[saved]) set = saved
    return prepare(current, map, current.rolls[set])
  }
  return {
    start,
    get jumps() {
      return current?.rolls[set]
    },
    get rolls() {
      return set
    },
    get number() {
      return current ? runs.indexOf(current) + 1 : 0
    },
    best,
    status() {
      return { line: this.number, ghost: best.ghost.ready ? best.ghost.on : undefined }
    },
  }
}

export type Home = ReturnType<FoxBest['finish']> & { birds: number; accuracy: number; card: Scorecard }

/** Null on a free ride. Only the start and end of a run change the page. */
export type FoxRide = { line: number; ghost?: boolean; home?: Home } | null
