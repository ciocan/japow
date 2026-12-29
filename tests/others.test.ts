// The other riders as this page shows them, with a clock and messages that are made up.

import { describe, expect, test } from 'bun:test'
import { places } from '../src/engine/lift'
import { LIFT_DAY } from '../src/engine/module'
import { along, Others, SITTING } from '../src/engine/others'
import { BONES, pack, PARTS, stand } from '../src/engine/pose'
import { CABIN, PAIR, QUAD, SINGLE, SIX } from '../src/engine/resort'
import { low, MOVED, type Message, type Moved } from '../src/engine/wire'
import { chairs, resort, made, ride as game } from './hill'
import { dice } from './ride'

type Frame = Extract<Message, { type: 'frame' }>
const START = 1798416000000 + 10_000 // ten seconds into the lifts' day
const STAND = (() => {
  const bones = new Float32Array(BONES)
  stand(SITTING, 0, 0, 0, bones)
  return pack(bones)
})()

const frame = (time: number, part: Partial<Frame>): Frame => ({
  type: 'frame',
  time: low(time),
  gone: [],
  new: [],
  moves: [],
  chairs: [],
  ...part,
})
const moved = (age: number, at: number[], flags = 0, id = 7): Moved => ({
  id,
  age,
  flags,
  at,
  pose: STAND,
})
const come = (id = 7) => ({ id, colour: 3, name: 'Aki' })

const clock = (now: number) => (now % LIFT_DAY) / 1000

/** Somebody who carves: 15 m/s along turns of 12 m, as real riders do. */
const path = (t: number) => {
  const a = Math.sin(t / 900)
  return [Math.sin(a) * 8 + t * 0.002, 100 - t * 0.004, -t * 0.0135 + Math.cos(a * 2)]
}

/** Send that rider's poses the way the server does, and draw 60 pictures a second. */
function ride(
  seconds: number,
  late: (n: number) => number,
  each: (r: { x: number; y: number; z: number; t: number; delay: number; shown: boolean }, now: number) => void,
) {
  const o = new Others(resort, game),
    mail: { at: number; m: Frame }[] = []
  for (let n = 0; n * 200 < seconds * 1000; n++) {
    // Two poses every 200 ms, the older one 100 ms old when they leave, and then the way to here.
    const sent = START + n * 200 + 100,
      at = sent + late(n)
    mail.push({
      at,
      m: frame(at, {
        new: n ? [] : [come()],
        moves: [moved(at - sent + 100, path(sent - 100 - START)), moved(at - sent, path(sent - START))],
      }),
    })
  }
  mail.sort((a, b) => a.at - b.at)
  for (let i = 0; i < seconds * 60; i++) {
    const now = START + (i * 1000) / 60
    while (mail.length && mail[0].at <= now) o.frame(mail.shift()!.m, now)
    // What the browser says is a little off.
    o.step(now + Math.sin(i * 7) * 1.2, 1000 / 60, 10, null)
    const r = o.all.get(7)
    if (r)
      each(
        { x: r.at[0], y: r.at[1], z: r.at[2], t: o.time - r.delay - START, delay: r.delay, shown: r.here },
        now - START,
      )
  }
  return o
}

describe.skipIf(!made)('somebody who carves', () => {
  test('is where they were, and moves evenly', () => {
    const roll = dice(3)
    let last: number[] | null = null,
      far = 0
    const steps: number[] = []
    const o = ride(
      30,
      () => 40 + roll() * 60,
      ({ x, y, z, t }, now) => {
        if (now < 1500) return
        const p = path(t)
        far = Math.max(far, Math.hypot(x - p[0], y - p[1], z - p[2]))
        if (last)
          steps.push(
            Math.hypot(x - last[0], y - last[1], z - last[2]) /
              Math.hypot(...path(t).map((v, i) => v - path(t - 1000 / 60)[i])),
          )
        last = [x, y, z]
      },
    )
    // In metres. The board is 0.27 m wide.
    expect(far).toBeLessThan(0.05)
    expect(Math.min(...steps)).toBeGreaterThan(0.9)
    expect(Math.max(...steps)).toBeLessThan(1.1)
    expect(o.all.get(7)!.cuts).toBe(0)
  })

  test('is shown further back when poses come too late, without a jump', () => {
    // From the tenth second on, everything takes 400 ms more, and from the 20th on it is quick again.
    const delays: number[] = [],
      jumps: number[] = []
    let last: number[] | null = null
    ride(
      80,
      (n) => (n > 50 && n < 100 ? 450 : 50),
      ({ x, y, z, delay }, now) => {
        if (now > 1500 && last) jumps.push(Math.hypot(x - last[0], y - last[1], z - last[2]))
        last = [x, y, z]
        delays.push(delay)
      },
    )
    const at = (s: number) => delays[Math.floor(s * 60)]
    expect(at(9)).toBeLessThan(351)
    expect(at(15)).toBeGreaterThan(600)
    // It comes back by 3% of the time that passes, so nobody sees it.
    expect(at(79)).toBeLessThan(at(20) - 300)
    // 16 m/s are 0.27 m in a picture.
    expect(Math.max(...jumps)).toBeLessThan(0.45)
  })
})

/** Two poses with a second between them, and where the rider is shown on the way. */
function between(to: number[], flags: number) {
  const o = new Others(resort, game),
    seen: number[] = []
  o.frame(frame(START, { new: [come()], moves: [moved(0, [0, 0, 0])] }), START)
  o.step(START, 16, 10, null)
  o.frame(frame(START + 10, { moves: [moved(-600, to, flags)] }), START + 10)
  for (let ms = 0; ms < 2000; ms += 20) {
    o.step(START + ms, 20, 10, null)
    seen.push(o.all.get(7)!.at[0])
  }
  return { seen, cuts: o.all.get(7)!.cuts }
}

describe.skipIf(!made)('from one place to the next', () => {
  test('they glide when it is near', () => {
    const { seen, cuts } = between([20, 0, 0], 0)
    expect(seen.filter((x) => x > 1 && x < 19).length).toBeGreaterThan(20)
    expect(seen.at(-1)).toBe(20)
    expect(cuts).toBe(0)
  })
  test('they do not glide where they were put, or over more than 30 m', () => {
    for (const { seen, cuts } of [between([20, 0, 0], MOVED), between([31, 0, 0], 0)]) {
      expect(new Set(seen).size).toBe(2)
      expect(cuts).toBe(1)
    }
  })
})

test.skipIf(!made)('they stay where they are when nothing comes any more, and go when the server says so', () => {
  const o = new Others(resort, game)
  o.frame(frame(START, { new: [come()], moves: [moved(100, [1, 2, 3]), moved(0, [2, 2, 3])] }), START)
  for (let ms = 0; ms < 60_000; ms += 100) o.step(START + ms, 100, 10, null)
  const r = o.all.get(7)!
  expect([r.here, ...r.at, ...r.v]).toEqual([true, 2, 2, 3, 0, 0, 0])
  o.frame(frame(START + 60_000, { gone: [7] }), START + 60_000)
  expect(o.all.size).toBe(0)
})

test.skipIf(!made)('random poses, places and times never put a broken number into the picture', () => {
  const o = new Others(resort, game),
    bones = new Float32Array(BONES),
    roll = dice(8)
  let now = START,
    shown = 0
  o.frame(frame(now, { new: Array.from({ length: 36 }, (_, i) => come(i)) }), now)
  for (let n = 0; n < 1500; n++) {
    now += 16 + (n % 100 === 0 ? 4000 : 0)
    const m = frame(now, {
      moves: Array.from({ length: 6 }, () => ({
        id: Math.floor(roll() * 40),
        age: Math.floor(roll() * 65536) - 32768,
        flags: Math.floor(roll() * 8),
        at: [0, 1, 2].map(() => (roll() - 0.5) * (roll() < 0.5 ? 50 : 65535)),
        pose: crypto.getRandomValues(new Uint8Array(80)),
      })),
      chairs:
        n % 20 === 0
          ? [{ id: n % 36, lift: Math.floor(roll() * 256), seat: Math.floor(roll() * 256), departed: roll() * 2 ** 32 }]
          : [],
    })
    // Most random pelvises are too far away, so help some of them.
    for (const p of m.moves) if (roll() < 0.8) p.pose.fill(1, 0, 6)
    o.frame(m, now)
    o.step(now, 16, (now % LIFT_DAY) / 1000, null)
    for (const r of o.all.values()) {
      if (!r.here) continue
      shown++
      stand(r.parts, r.at[0], r.at[1], r.at[2], bones)
      expect([...bones, ...r.v, ...r.at].every(Number.isFinite)).toBe(true)
      expect(Math.hypot(r.parts[0], r.parts[1], r.parts[2])).toBeLessThan(2.01)
    }
  }
  expect(shown).toBeGreaterThan(5000)
})

describe.skipIf(!made)('on a lift', () => {
  const which = 0,
    { every, seat } = made ? resort.lifts[which] : { every: 6, seat: 0 },
    // A chair that left a minute ago. The lifts' day began ten seconds before START.
    departed = START - 10_000 - every * 1000 * 8,
    up = (START - departed) / 1000
  const sits = (id: number, at: number) => ({ id, lift: which, seat: at, departed: low(departed) })

  test('they sit on the chair that the page draws, also after days', () => {
    for (const days of [0, 1, 700]) {
      const o = new Others(resort, game),
        now = START + days * LIFT_DAY
      o.frame(
        frame(now, { new: [come()], chairs: [{ ...sits(7, 0), departed: low(departed + days * LIFT_DAY) }] }),
        now,
      )
      // The clock on the screen is still 0.4 s behind.
      const shown = clock(now) - 0.4
      o.step(now, 16, shown, null)
      const r = o.all.get(7)!,
        on = game.riding(which, up - 0.4)!
      expect([r.here, r.seated]).toEqual([true, true])
      expect(Math.hypot(r.at[0] - on.x, r.at[2] - on.z)).toBeLessThan(0.3)
      expect(on.y - r.at[1]).toBeCloseTo(3.74, 1)
      expect(chairs(game, which, shown, -1).some((c) => Math.hypot(c.x - on.x, c.z - on.z) < 0.01)).toBe(true)
    }
  })

  test('each has a place, and nobody sits in a place that the chair does not have', () => {
    const o = new Others(resort, game),
      n = places(seat, false).length
    o.frame(
      frame(START, {
        new: Array.from({ length: 9 }, (_, i) => come(i)),
        chairs: Array.from({ length: 9 }, (_, i) => sits(i, i)),
      }),
      START,
    )
    o.step(START, 16, clock(START), null)
    const there = [...o.all.values()].filter((r) => r.here)
    expect(there.map((r) => r.id)).toEqual([0, 1, 2, 3])
    expect(n).toBe(4)
    for (const a of there)
      for (const b of there) if (a !== b) expect(Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2])).toBeGreaterThan(0.5)
  })

  test('the others leave the middle of the chair to the player', () => {
    const o = new Others(resort, game)
    // The server gave the player the first place, so the others have the next ones.
    o.frame(frame(START, { new: [come(1), come(2), come(3)], chairs: [sits(1, 1), sits(2, 2), sits(3, 3)] }), START)
    o.step(START, 16, clock(START), { lift: which, t: up })
    const on = game.riding(which, up)!,
      there = [...o.all.values()].filter((r) => r.here)
    expect(there.length).toBe(2)
    for (const r of there) expect(Math.hypot(r.at[0] - on.x, r.at[2] - on.z)).toBeGreaterThan(0.6)
  })

  test('they are gone after the top until there is news, and a pose says that they got off', () => {
    const o = new Others(resort, game)
    o.frame(frame(START, { new: [come()], chairs: [sits(7, 0)] }), START)
    let now = START
    const run = (seconds: number) => {
      for (const end = now + seconds * 1000; now < end; now += 50) o.step(now, 50, clock(now), null)
      return o.all.get(7)!
    }
    expect(run(200).here).toBe(true)
    expect(run(300).here).toBe(false)
    const top = resort.lifts[which].line.slice(-3)
    o.frame(frame(now, { moves: [moved(0, [...top])] }), now)
    const r = run(1)
    expect([r.here, r.seated]).toEqual([true, false])
    expect(r.at[0]).toBeCloseTo(top[0], 3)
  })

  test('they stand at the lift until they sit down, and go on from the top without a gap', () => {
    const o = new Others(resort, game),
      line = resort.lifts[which].line,
      left = START - 10_000 + 6 * every * 1000 // a chair that sets off in a moment
    let now = left + 5000
    o.frame(frame(now, { new: [come()], moves: [moved(0, [line[0], line[1] - 4, line[2]])] }), now)
    const step = () => {
      now += 1000 / 60
      o.step(now, 1000 / 60, clock(now), null)
      return o.all.get(7)!
    }
    for (let i = 0; i < 60; i++) step()
    o.frame(frame(now, { chairs: [{ id: 7, lift: which, seat: 0, departed: low(left) }] }), now)
    let last = [...step().at],
      most = 0
    for (let i = 0; i < 600; i++) {
      const r = step()
      expect(r.here).toBe(true)
      most = Math.max(most, Math.hypot(r.at[0] - last[0], r.at[1] - last[1], r.at[2] - last[2]))
      last = [...r.at]
    }
    expect(o.all.get(7)!.seated).toBe(true)
    // Nobody is thrown on to a chair: at most 24 m/s for the half second that it takes.
    expect(most).toBeLessThan(0.4)
  })
})

test('every kind of chair has room for the others beside the player', () => {
  expect([QUAD, PAIR, SIX, SINGLE].map((s) => [places(s, false).length, places(s, true).length])).toEqual([
    [4, 2],
    [2, 1],
    [6, 4],
    [1, 0],
  ])
  expect(places(CABIN, true).length).toBe(4)
})

const one = (time: number, at: [number, number, number]) => ({ time, at, flags: 0, parts: new Float32Array(PARTS) })
test('the way between two poses starts and ends at them', () => {
  const way = {
      a: one(0, [1, 2, 3]),
      b: one(100, [2, 2, 5]),
      out: [0.01, 0, 0] as [number, number, number],
      into: [0, 0, 0.02] as [number, number, number],
    },
    at: [number, number, number] = [0, 0, 0],
    v: [number, number, number] = [0, 0, 0]
  along(way, 0, at, v)
  expect([...at, ...v].map((n) => Math.round(n * 1000) / 1000)).toEqual([1, 2, 3, 10, 0, 0])
  along(way, 1, at, v)
  expect([...at, ...v].map((n) => Math.round(n * 1000) / 1000)).toEqual([2, 2, 5, 0, 0, 20])
})

test.skipIf(!made)('a reused slot has a new pose and the same bones serve the name and model', () => {
  const others = new Others(resort, game)
  const ids = Array.from({ length: 36 }, (_, i) => i)
  others.frame(frame(START, { new: ids.map(come), moves: ids.map((i) => moved(0, [i, 20, 30], 0, i)) }), START)
  others.step(START + 250, 16, 10, null)
  const old = others.all.get(7)!
  const cached = old.bones(5, 6, 7)
  expect(old.bones(5, 6, 7)).toBe(cached)
  const expected = new Float32Array(BONES)
  stand(old.parts, 2, 14, 23, expected)
  expect(cached).toEqual(expected)
  others.frame(frame(START + 500, { gone: [7], new: [come(44)] }), START + 500)
  others.step(START + 750, 16, 10, null)
  expect(others.all.get(44)!.here).toBe(false)
  expect(others.all.get(8)!.at[0]).toBe(8)
  others.frame(frame(START + 800, { moves: [moved(0, [2, 3, 4], 0, 44)] }), START + 800)
  others.step(START + 1100, 16, 10, null)
  const fresh = others.all.get(44)!
  expect(fresh.at).toEqual([2, 3, 4])
  stand(fresh.parts, 2, 3, 4, expected)
  expect(fresh.bones(0, 0, 0)).toEqual(expected)
})
