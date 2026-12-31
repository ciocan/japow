// The lifts as the page draws them: towers, cables, stations, chairs and cabins. game/lift.blood places the chairs.
// The shapes and colours come from photos and videos of each lift, see
// docs/resorts/rusutsu.md.

import { station } from './station'
import { booth, canopy } from './canopy'
import { cables, drive } from './wheel'
import { cabin } from './cabin'
import { chair } from './carrier'
import { Workspace } from './resort-module'
import { RIDER_FLOATS } from './layout.gen'
import { CABIN, type LiftMap, type Look } from './resort'
import { type Paint, Shape, type Triple, up, v } from './shape'

const POSTS: Record<Look['post'], Paint> = {
    brown: [0.034, 0.027, 0.024, 0],
    navy: [0.022, 0.031, 0.055, 0],
    green: [0.016, 0.045, 0.036, 0],
    grey: [0.13, 0.145, 0.16, 0],
    red: [0.42, 0.06, 0.02, 0],
  },
  STEEL: Paint = [0.3, 0.32, 0.34, 29]

/** Everything that stands still, in metres on the map. */
function standing(map: LiftMap, reverse?: LiftMap, others: LiftMap[] = [], cuts?: number[]) {
  const m = new Shape()
  // The way back hangs on a cable that is drawn already.
  if (map.way === 'back') return m
  const { line, towers, look } = map,
    gauge = Math.abs(map.gauge),
    n = line.length / 3
  const flat = Math.hypot(line[n * 3 - 3] - line[0], line[n * 3 - 1] - line[2]),
    on = [(line[n * 3 - 3] - line[0]) / flat, (line[n * 3 - 1] - line[2]) / flat],
    right = [-on[1], on[0]]
  cables(m, map)
  for (const t of towers) {
    cuts?.push(m.vertices)
    const high = t.top - t.ground + 2
    // One square post that narrows on its way up, and stands two metres deep in the snow.
    if (look.round)
      m.bar(
        [
          [t.x, t.ground - 2, t.z],
          [t.x, t.top - 0.3, t.z],
        ],
        0.42,
        POSTS[look.post],
        10,
      )
    else m.box([t.x, t.ground - 2 + high / 2, t.z], v(0.5, right), up(high / 2), v(0.5, on), POSTS[look.post], 0.68)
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
  for (const k of [0, 1]) {
    cuts?.push(m.vertices)
    drive(m, map, k)
    station(m, map, k, false, reverse, others)
    canopy(m, map, k, false)
    booth(m, map, k, false)
  }
  return m
}

export const still = standing

/** Half the width of a chair. */
const bench = new Workspace()

const benches = new Map<number, Sitting[]>()

/** Where somebody sits: metres to the right of the middle of the chair and ahead of it, and how far they are turned. */
export type Sitting = [right: number, ahead: number, turned: number]

/** The places on a chair. The first ones to come sit in the middle. The player always does, so on their own chair the
 *  others take what is left outside. Nobody can see into another cabin, so there everybody is in the middle. */
export function places(seat: number, own: boolean): Sitting[] {
  const key = 2 * seat + Number(own)
  let list = benches.get(key)
  if (!list) {
    const work = bench,
      at = work.reserve(30 * 8),
      count = work.e.jp_places(seat, Number(own), at, 30),
      p = new Float64Array(work.buffer, at, 30)
    list = Array.from({ length: count }, (_, i): Sitting => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]])
    benches.set(key, list)
  }
  return list
}

/** Lifts with the same name here have the same chairs. */
const name = ({ seat, look }: LiftMap) => `${seat} ${seat === CABIN ? (look.cabin ?? 'red') : look.hood}`

/** Each seat carries its own bar and hood. The close windows
 *  share the same places in a second pass. */
export function seats(lifts: LiftMap[]) {
  type Model = { near: Shape; far: Shape; panes?: Shape }
  const names = [...new Set(lifts.map(name))]
  const kinds = names.map((n): Model => {
    const { seat, look } = lifts.find((l) => name(l) === n)!
    if (seat === CABIN) {
      const kind = look.cabin ?? 'red',
        panes = new Shape()
      return { near: cabin(kind, true, true, panes), far: cabin(kind, false), panes }
    }
    const w = bench.e.jp_width(seat)
    const panes = look.hood === 'none' ? undefined : new Shape()
    return { near: chair(w, seat, true, look.hood, panes), far: chair(w, seat, false, look.hood), panes }
  })
  return { kinds, of: lifts.map((l) => names.indexOf(name(l))) }
}

/** The same ranges also work after each model has been simplified.
 *  Skip a strapped boot at the start for each free one at the end. */
export function travel({ v, ix }: { v: Float32Array; ix: Uint16Array }) {
  const first = (after: (part: number, side: number) => boolean) => {
    let a = 0,
      b = ix.length / 3
    while (a < b) {
      const m = (a + b) >>> 1,
        i = ix[m * 3] * RIDER_FLOATS
      if (after(v[i + 6], v[i + 9])) b = m
      else a = m + 1
    }
    return a * 3
  }
  const front = first((part, side) => part !== 4 || side < 0.5),
    body = first((part) => part !== 4),
    loose = first((part) => part >= 6),
    both = first((part, side) => part >= 6 && side < 0.5)
  if (!(front > 0 && body > front && loose > body && both > loose && ix.length > both))
    throw Error('Missing lift equipment')
  return [
    { first: 0, count: loose },
    { first: front * 2, count: both - front },
    { first: body * 2, count: ix.length - body },
  ]
}
