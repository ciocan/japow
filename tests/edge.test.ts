// Step 1 of docs/greybox.md: the edge on its own. Checks that the edge limit behaves as docs/game-design.md says.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { E, FALL, LAB, OVER, RIDING, type Readout } from '../src/engine/module'
import { loadGame, quantile, seedOf, start } from './ride'

setDefaultTimeout(60_000)
const DT = 1 / 120,
  MOUNTAINS = [1, 2, 3, 4, 5, 6, 7, 8]
const g = await loadGame()

/** What a rider can remember between moments. */
interface Mind {
  side: number
  at: number
}
type Rider = (h: Readout, t: number, m: Mind) => number

interface Ride {
  end: Readout
  secs: number
  speeds: number[]
  events: { code: number; t: number; h: Readout }[]
}

/** Ride the greybox mountain until a fall or the time runs out. */
function ride(mountain: number, seconds: number, steer: Rider): Ride {
  start(g, seedOf(mountain), RIDING + LAB)
  // The readout is the last ride's until the first frame.
  g.observe(DT, 0, 0, 0, 0.46, 'none')
  const m: Mind = { side: 1, at: 0 },
    out: Ride = { end: g.hud, secs: 0, speeds: [], events: [] }
  for (let t = 0; t < seconds; t += DT) {
    const s = steer(g.hud, t, m)
    g.build(2)
    g.observe(DT, s, 0, 0, 0.46, 'none')
    out.end = g.hud
    out.secs = t
    out.speeds.push(out.end.speed)
    for (const [code] of g.events) out.events.push({ code, t, h: out.end })
    if (out.end.mode === OVER) break
  }
  return out
}
const first = (r: Ride, code: number) => r.events.find((e) => e.code === code)
const count = (r: Ride, code: number) => r.events.filter((e) => e.code === code).length

/** Where to point to come back to the middle of the piste. */
const home = (h: Readout) => Math.max(-0.8, Math.min(0.8, -h.u * 0.06))
/** Weaves down the piste at one depth of thumb, swapping edges `wide` radians either side of home. */
const weave =
  (depth: number, wide: number): Rider =>
  (h, t, m) => {
    const turned = (h.dir - home(h)) * m.side > wide && t - m.at > 0.3
    if (turned || (h.wear > 0.7 && h.lean * m.side > 0.5)) {
      m.side = -m.side
      m.at = t
    }
    return depth * m.side
  }
/** Links full-lock carves, and swaps before the edge gives out. */
const linker = weave(1, 0.6)
/** Rides straight, then holds full lock from `from` seconds and does as `then` says once the board skids. */
const holder =
  (from: number, then: (since: number, side: number) => number): Rider =>
  (h, t, m) => {
    if (t < from) {
      m.side = h.u > 0 ? -1 : 1
      return Math.max(-0.5, Math.min(0.5, (home(h) - h.dir) * 2))
    }
    if (h.skid > 0 && !m.at) m.at = t
    return m.at ? then(t - m.at, m.side) : m.side
  }

test('a gentle rider never skids and settles near 17 m/s', () => {
  const settled: number[] = []
  for (const n of MOUNTAINS) {
    const r = ride(n, 60, weave(0.55, 0.4))
    expect(count(r, E.skid)).toBe(0)
    expect(r.end.mode).toBe(RIDING)
    settled.push(...r.speeds.slice(20 / DT))
  }
  console.log(`gentle: median ${quantile(settled).toFixed(1)} m/s, p90 ${quantile(settled, 0.9).toFixed(1)}`)
  expect(quantile(settled)).toBeGreaterThan(15.5)
  expect(quantile(settled)).toBeLessThan(18.5)
})

test('full lock holds about 1.2 s at cruising speed, then skids', () => {
  const held = MOUNTAINS.map(
    (n) =>
      (first(
        ride(
          n,
          14,
          holder(10, (_s, side) => side),
        ),
        E.skid,
      )?.t ?? 99) - 10,
  )
  console.log(`cruising: skid after ${quantile(held).toFixed(2)} s of full lock`)
  for (const s of held) {
    expect(s).toBeGreaterThan(1.0)
    expect(s).toBeLessThan(1.45)
  }
})

test('holding on through a skid washes out about 0.4 s later', () => {
  for (const n of MOUNTAINS) {
    const r = ride(
      n,
      14,
      holder(10, (_s, side) => side),
    )
    expect(r.end.mode).toBe(OVER)
    expect(r.end.how).toBe(FALL.wash)
    expect(Math.abs(r.secs - first(r, E.skid)!.t - 0.4)).toBeLessThan(0.05)
  }
})

test('easing off in time saves it and costs about 5 m/s', () => {
  const cost: number[] = []
  for (const n of MOUNTAINS) {
    const r = ride(
      n,
      14,
      holder(10, (since, side) => (since < 0.25 ? side : 0)),
    )
    expect(r.end.mode).toBe(RIDING)
    expect(count(r, E.save)).toBe(1)
    const at = first(r, E.skid)!
    cost.push(at.h.speed - Math.min(...r.speeds.slice(Math.round(at.t / DT), Math.round((at.t + 1) / DT))))
  }
  console.log(`a skid held for 0.25 s and saved costs ${quantile(cost).toFixed(1)} m/s`)
  expect(quantile(cost)).toBeGreaterThan(3.5)
  expect(quantile(cost)).toBeLessThan(6.5)
})

/** A thumb crosses in a tenth of a second. Keys swing round at the rate engine/input.ts eases them. */
const YANKS = [
  (since: number, side: number) => side * Math.max(-1, 1 - Math.max(since, 0) * 20),
  (since: number, side: number) => side * (2 * Math.exp(-11 * Math.max(since, 0)) - 1),
]

test('yanking to the other edge in a skid catches it, on glass and on keys', () => {
  for (const n of MOUNTAINS)
    for (const yank of YANKS) {
      // Nobody answers a skid sooner than this.
      const r = ride(
        n,
        14,
        holder(10, (since, side) => yank(since - 0.14, side)),
      )
      expect(r.end.mode).toBe(OVER)
      expect(r.end.how).toBe(FALL.edge)
    }
})

test('a swap that was already on its way when the board let go is safe', () => {
  for (const n of MOUNTAINS)
    // Slow thumbs too: this one takes a quarter of a second to cross.
    for (const yank of [...YANKS, (since: number, side: number) => side * Math.max(-1, 1 - Math.max(since, 0) * 8)]) {
      const last = first(
        ride(
          n,
          14,
          holder(10, (_s, side) => side),
        ),
        E.skid,
      )!.t
      for (let early = 0; early < 0.12; early += 0.01) {
        const r = ride(n, last + 0.5, (h, t, m) =>
          t < last - early
            ? holder(10, (_s, side) => side)(h, t, {
                ...m,
                side: (m.side = t < 10 ? (h.u > 0 ? -1 : 1) : m.side),
                at: 0,
              })
            : yank(t - last + early, m.side),
        )
        expect(r.end.how).toBe(0)
      }
    }
})

test('linking clean carves builds speed without a fall', () => {
  const top: number[] = []
  for (const n of MOUNTAINS) {
    const r = ride(n, 60, linker)
    expect(r.end.mode).toBe(RIDING)
    expect(count(r, E.skid)).toBe(0)
    top.push(...r.speeds.slice(30 / DT))
  }
  console.log(`linked carves: median ${quantile(top).toFixed(1)} m/s after 30 s`)
  expect(quantile(top)).toBeGreaterThan(24)
  expect(quantile(top)).toBeLessThan(28.5)
})

test('the faster the ride, the sooner full lock gives out', () => {
  const held: number[] = []
  for (const n of MOUNTAINS) {
    let began = 0
    const r = ride(n, 70, (h, t, m) => {
      // Once fast, wait for a fresh edge on a swap and then hold it.
      if (began) return m.side
      const was = m.side,
        s = linker(h, t, m)
      if (t > 30 && h.speed > 25.5 && m.side !== was) began = t
      return s
    })
    const at = first(r, E.skid)
    if (at && began) held.push(at.t - began)
    expect(r.end.how).toBe(FALL.wash)
  }
  console.log(`fast: skid ${quantile(held).toFixed(2)} s after swapping on to full lock (n ${held.length})`)
  expect(held.length).toBeGreaterThanOrEqual(6)
  expect(quantile(held)).toBeGreaterThan(0.45)
  // A swap crosses from the other edge first, which takes about 0.2 s longer than leaning in from upright.
  expect(quantile(held)).toBeLessThan(0.95)
})

test('there is nothing on the greybox mountain but the piste', () => {
  for (const n of MOUNTAINS) {
    const r = ride(n, 60, linker)
    for (const code of [E.gate, E.bird, E.foxIn, E.pop, E.trick, E.butter]) expect(count(r, code)).toBe(0)
    expect(r.end.zone).toBe(6)
    expect(r.end.flock).toBe(0)
  }
})
