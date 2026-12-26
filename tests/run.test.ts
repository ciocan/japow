// Step 3 of docs/greybox.md: all eight chunks in waves, with jumps and landings that can go wrong.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { BACK, E, FALL, JUMP, OVER, RUN } from '../src/engine/module'
import { brave, careful, run, type Run } from './course'
import { MANY, ridden, score, secs } from './people'
import { quantile } from './ride'

setDefaultTimeout(30_000)
const NAMES = ['open', 'twin', 'bend', 'slalom', 'kicker', 'trees', 'rail', 'drop']

type Act = (air: number) => [hold: number, flags: number]

/** Ride the risky line to the first good flight off a kicker or a drop, do `act` in the air, and say what came of it. */
function landing(n: number, act: Act) {
  const steer = brave(n)
  let from = 0
  const back = (r: Run) => r.events.find((e) => from > 0 && e.code === E.land && e.b > 0.3 && e.h.world > from)
  const r = run(
    n,
    40,
    (h) => {
      const s = steer(h),
        off = h.metres % 60
      if (h.air === 0) return s
      if (!from && off > 26 && off < 36 && h.speed > 18 && (h.chunk === 4 || h.chunk === 7)) from = h.world
      return from ? [s, ...act(h.air)] : s
    },
    RUN,
    (so) => !!back(so),
  )
  const at = back(r)
  if (!at) return null
  const now = r.events.filter((e) => e.h.world === at.h.world)
  return {
    air: at.b,
    fell: now.some((e) => e.code === E.crash),
    skid: now.some((e) => e.code === E.skid),
    trick: now.some((e) => e.code === E.trick),
  }
}
type Landing = NonNullable<ReturnType<typeof landing>>
/** One such flight on every mountain. Each gets its own `act`, which may remember what it has done. */
const flights = (act: () => Act) => MANY.map((n) => landing(n, act())).filter((x) => x !== null)
const share = (of: Landing[], what: (x: Landing) => boolean) => of.filter(what).length / of.length

/** Flick for one backflip, `at` seconds after leaving the snow. */
function flickAt(at: number): Act {
  let done = false
  return (air) => {
    if (done || air < at) return [0, 0]
    done = true
    return [0, BACK]
  }
}

test('a flip lands if there is air enough for it, and only then', () => {
  const thrown = [0, 0.2, 0.4, 0.55].flatMap((at) =>
    flights(() => flickAt(at)).map((x) => ({ left: x.air - at, clean: x.trick && !x.fell && !x.skid })),
  )
  const of = (lo: number, hi: number) => thrown.filter((x) => x.left >= lo && x.left < hi)
  const landed = (some: typeof thrown) => some.filter((x) => x.clean).length
  const plenty = of(0.85, 9),
    tight = of(0.6, 0.85),
    hopeless = of(0, 0.6)
  console.log(
    `flips landed clean with 0.85 s of air left or more: ${landed(plenty)} of ${plenty.length}, with 0.6 to 0.85 s: ${landed(tight)} of ${tight.length}, with less: ${landed(hopeless)} of ${hopeless.length}`,
  )
  expect(plenty.length).toBeGreaterThan(8)
  expect(hopeless.length).toBeGreaterThan(8)
  expect(landed(plenty)).toBe(plenty.length)
  expect(landed(hopeless)).toBe(0)
})

test('a flip off the flat has no time to finish', () => {
  let fell = 0
  for (const n of MANY) {
    const r = run(
      n,
      8,
      (h, t) => [careful(h, t) as number, 0, t > 4 && h.air === 0 && h.metres % 60 < 20 ? JUMP | BACK : 0],
      RUN,
    )
    if (r.end.how === FALL.landing) fell++
  }
  expect(fell).toBeGreaterThanOrEqual(MANY.length - 1)
})

test('a grab let go in time scores, and one held into the snow skids', () => {
  const held = flights(() => (air) => [air > 0.1 ? 1 : 0, 0]),
    let_go = flights(() => (air) => [air > 0.1 && air < 0.5 ? 1 : 0, 0])
  console.log(
    `grabs held to the snow: ${(100 * share(held, (x) => x.skid)).toFixed(0)}% skid; let go: ${(100 * share(let_go, (x) => x.skid)).toFixed(0)}% skid, ${(100 * share(let_go, (x) => x.trick)).toFixed(0)}% score`,
  )
  expect(share(held, (x) => x.skid)).toBeGreaterThan(0.9)
  expect(share(let_go, (x) => x.skid)).toBeLessThan(0.1)
  expect(share(let_go, (x) => x.trick)).toBeGreaterThan(0.9)
})

test('the safe line never needs a jump and still reaches the great gate', () => {
  const runs = MANY.map((n) => run(n, 75, careful, RUN)),
    there = runs.filter((r) => r.great > 0)
  const flights = runs.flatMap((r) => r.events.filter((e) => e.code === E.land && e.b > 0.3))
  console.log(
    `careful: ${there.length} of ${runs.length} reach the great gate, in ${quantile(there.map((r) => r.great)).toFixed(0)} s; most birds ${Math.max(...runs.map((r) => r.best))}, flights ${flights.length}`,
  )
  expect(there.length).toBeGreaterThanOrEqual(runs.length - 2)
  expect(flights.length).toBeLessThan(runs.length / 4)
  for (const r of runs) {
    expect(r.end.skids).toBe(0)
    expect(r.best).toBeLessThanOrEqual(1)
  }
})

test('nobody can hold full lock, on any snow or at any speed', () => {
  const held: number[] = []
  for (const from of [30, 300, 540, 780, 1000, 1300])
    for (const side of [-1, 1])
      for (const n of MANY.slice(0, 6)) {
        let since = 0
        const r = run(
          n,
          120,
          (h, t) => {
            if (h.metres < from) return careful(h, t)
            since ||= t
            return side
          },
          RUN,
        )
        expect(r.end.mode).toBe(OVER)
        held.push(r.secs - since)
      }
  console.log(
    `full lock ends the run after ${quantile(held).toFixed(1)} s, and ${Math.max(...held).toFixed(1)} s at most`,
  )
  expect(Math.max(...held)).toBeLessThan(3)
})

test('powder is slower, and holds an edge for longer', () => {
  const speeds: Record<string, number[]> = { pressed: [], powder: [] },
    held: Record<string, number[]> = { pressed: [], powder: [] }
  for (const n of MANY.slice(0, 12)) {
    run(
      n,
      45,
      (h, t) => {
        // The second wave is powder and the third is pressed. Leave out where they meet.
        const m = h.metres % 240
        if (h.metres > 240 && h.metres < 720 && m > 60 && m < 220)
          speeds[h.groom < 0.5 ? 'powder' : 'pressed'].push(h.speed)
        return careful(h, t)
      },
      RUN,
    )
    // Full lock from the top of each wave's open slope until it skids.
    for (const [snow, from] of [
      ['powder', 246],
      ['pressed', 486],
    ] as const) {
      let since = 0,
        side = 0
      const r = run(
        n,
        45,
        (h, t) => {
          if (h.metres < from) return careful(h, t)
          since ||= t
          side ||= h.u > 0 ? -1 : 1
          return side
        },
        RUN,
        (so) => so.events.some((e) => e.code === E.skid),
      )
      if (r.events.some((e) => e.code === E.skid)) held[snow].push(r.secs - since)
    }
  }
  console.log(
    `careful riders do ${quantile(speeds.powder).toFixed(1)} m/s in powder and ${quantile(speeds.pressed).toFixed(1)} on pressed snow; full lock lasts ${quantile(held.powder).toFixed(2)} s and ${quantile(held.pressed).toFixed(2)} s`,
  )
  expect(quantile(speeds.powder)).toBeLessThan(quantile(speeds.pressed) - 1.5)
  expect(quantile(held.powder)).toBeGreaterThan(quantile(held.pressed) * 1.2)
})

test('daring pays, and every kind of fall happens', async () => {
  const [safe, bold, wild] = await Promise.all([
    ridden('careful', 120, RUN),
    ridden('showoff', 120, RUN),
    ridden('reckless', 120, RUN),
  ])
  for (const [name, runs] of [
    ['careful', safe],
    ['showoff', bold],
    ['reckless', wild],
  ] as const) {
    const lines = runs.flatMap((r) => r.lines),
      how = Object.entries(FALL).map(([what, f]) => `${what} ${runs.filter((r) => r.how === f).length}`)
    const took = NAMES.map((chunk, k) => {
      const of = lines.filter(([kind]) => kind === k)
      return `${chunk} ${((100 * of.filter(([, x]) => x).length) / Math.max(of.length, 1)).toFixed(0)}%`
    })
    console.log(
      `${name}: score p10 ${score(runs, 0.1).toFixed(0)} median ${score(runs).toFixed(0)} p90 ${score(runs, 0.9).toFixed(0)} over ${secs(runs).toFixed(0)} s, ${quantile(runs.map((r) => r.flock)).toFixed(1)} birds, ${quantile(runs.map((r) => r.tricks))} tricks, ${quantile(runs.map((r) => r.skids))} skids; ended by ${how.join(', ')}; risky ${took.join(', ')}`,
    )
  }
  expect(score(bold)).toBeGreaterThan(score(safe) * 2)
  const all = [...bold, ...wild]
  expect(all.some((r) => r.how === FALL.landing)).toBe(true)
  expect(all.some((r) => r.how === FALL.hit)).toBe(true)
  // Every chunk of the run gets ridden both ways.
  for (const kind of NAMES.keys()) {
    const of = all.flatMap((r) => r.lines).filter(([k]) => k === kind)
    expect(of.some(([, x]) => x)).toBe(true)
  }
})

test('a run ends once, and stays ended', () => {
  const r = run(1, 60, () => [1, 0, 0], RUN)
  expect(r.end.mode).toBe(OVER)
  expect(r.events.filter((e) => e.code === E.crash).length).toBe(1)
})
