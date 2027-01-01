// The lifts as the page draws them: towers, cables, stations, chairs and cabins. game/lift.blood places the chairs.
// The shapes and colours come from photos and videos of each lift, see
// docs/resorts/rusutsu.md.

import { tower, bogies } from './tower'
import { station } from './station'
import { booth, canopy } from './canopy'
import { cables, drive } from './wheel'
import { cabin } from './cabin'
import { chair } from './carrier'
import { Workspace } from './resort-module'
import { RIDER_FLOATS } from './layout.gen'
import { CABIN, type LiftMap } from './resort'
import { Shape } from './shape'

/** Everything that stands still, in metres on the map. */
function standing(
  map: LiftMap,
  reverse?: LiftMap,
  others: LiftMap[] = [],
  cuts?: number[],
  heads = bogies(map),
  fine?: { mesh: Shape; cuts: number[] },
) {
  const m = new Shape()
  // The way back hangs on a cable that is drawn already.
  if (map.way === 'back') return m
  cables(m, map)
  for (let i = 0; i < map.towers.length; i++) {
    cuts?.push(m.vertices)
    fine?.cuts.push(fine.mesh.vertices)
    tower(m, map, i, heads, fine?.mesh)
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
const name = ({ seat, look, gauge }: LiftMap) =>
  `${Math.sign(gauge)} ${seat} ${seat === CABIN ? (look.cabin ?? 'red') : look.hood}`

/** Each seat carries its own bar and hood. The close windows
 *  share the same places in a second pass. */
export function seats(lifts: LiftMap[]) {
  type Model = { near: Shape; far: Shape; panes?: Shape }
  const names = [...new Set(lifts.map(name))]
  const kinds = names.map((n): Model => {
    const { seat, look, gauge } = lifts.find((l) => name(l) === n)!
    const hand = Math.sign(gauge)
    if (seat === CABIN) {
      const kind = look.cabin ?? 'red',
        panes = new Shape()
      return { near: cabin(kind, true, true, panes, hand), far: cabin(kind, false, false, undefined, hand), panes }
    }
    const w = bench.e.jp_width(seat)
    const panes = look.hood === 'none' ? undefined : new Shape()
    return {
      near: chair(w, seat, true, look.hood, panes, hand),
      far: chair(w, seat, false, look.hood, undefined, hand),
      panes,
    }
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
