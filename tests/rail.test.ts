import { expect, test } from 'bun:test'
import { POWDER_BOARD } from '../src/engine/mode'
import { E, FALL, FORWARD_STANCE, M, RAIL_LINE, RIGHT_FOOT, RUN, RIDING, U } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { baseOf, snowAt } from './deck'
import { approaches, clearance, fullApproach, pipeClearance, recordRail, type Slide } from './rail'
import { boardAt, loadGame, start } from './ride'

const game = await loadGame()
const tape = new Recorder(game)
const ride = (name: Slide, hz: number) => recordRail(game, tape, name, hz)
const rates = [30, 60, 90, 120, 144, 240]

test('a straight slide starts above the rail and keeps the base flat right to the end', () => {
  for (const hz of rates) {
    const { frames, marks, paid, awards, length, span } = ride('straight', hz)
    const on = frames.filter((f) => f.grind > 0)
    expect(on.length / hz).toBeGreaterThan(0.6)
    expect(on[0].along).toBeGreaterThanOrEqual(-0.001)
    expect(on[0].along).toBeLessThan(0.45)
    expect(on.at(-1)!.along).toBeGreaterThan(8.5)
    expect(Math.max(...on.map((f) => Math.abs(f.gap)))).toBeLessThan(0.002)
    expect(Math.max(...on.map((f) => Math.abs(f.base)))).toBeLessThan(0.006)
    expect(Math.min(...on.map((f) => f.normal))).toBeGreaterThan(0.9999)
    expect(Math.max(...on.map((f) => Math.abs(f.centre)))).toBeLessThan(0.055)
    expect(Math.max(...on.map((f) => Math.abs(f.angle)))).toBeLessThan(0.04)
    expect(Math.abs(frames[marks.exit].into)).toBeLessThan(0.36)
    expect(marks.land).toBeGreaterThan(marks.exit)
    expect([paid, awards, frames.at(-1)!.fall]).toEqual([10, 1, 0])
    expect(length).toBeCloseTo(span, 1)
    expect(tape.moves).toBeNull()
  }
})

test('the first mark after a rail follows the board between the boots and the tips', () => {
  for (const name of ['straight', 'across', 'pop'] as const) {
    for (const hz of [60, 120]) {
      let seen = -1
      const { marks } = recordRail(game, tape, name, hz, (_, i) => {
        if (!game.events.some(([code, weight, time]) => code === E.land && time > 0.2 && weight > 0.12)) return
        const [x, , z] = boardAt(game)
        const o = U.rider + 16 * 12
        const dx = game.uni[o],
          dz = game.uni[o + 8]
        const cut = (along: number, across: number) => {
          const a = x + along * dx - across * dz
          const b = z + along * dz + across * dx
          return snowAt(game, a, b, false) - snowAt(game, a, b, true)
        }
        // Both boot beds compress the snow. The corduroy beside
        // the board should still stand at its original height.
        expect(cut(0, 0.3)).toBeGreaterThanOrEqual(-0.015)
        expect(cut(0, 0.3)).toBeLessThan(0.001)
        expect(cut(0, -0.3)).toBeLessThan(0.001)
        expect(cut(-0.42, 0)).toBeGreaterThan(0.005)
        expect(cut(0.32, 0)).toBeGreaterThan(0.005)
        expect(cut(0, 0)).toBeLessThan(0.035)
        seen = i
      })
      expect(marks.land).toBeGreaterThan(marks.exit)
      expect(seen).toBe(marks.land)
    }
  }
})

test('a board riding past the side of the ramp stays off the rail', () => {
  for (const hz of rates) {
    const { frames, marks, awards } = ride('miss', hz)
    const first = frames.find((f) => f.along >= -0.75)!
    expect(Math.abs(first.across)).toBeGreaterThan(0.4)
    expect(Math.abs(first.across)).toBeLessThan(0.95)
    expect(marks.entry).toBeUndefined()
    expect(awards).toBe(0)
    expect(frames.at(-1)!.fall).toBe(0)
  }
})

test('an early jump adds an impulse off the steel and only counts the distance ridden', () => {
  for (const hz of rates) {
    const { frames, marks, paid, awards, length, slope } = ride('pop', hz)
    const off = frames[marks.exit]
    expect(off.into).toBeGreaterThan(2)
    expect(off.into).toBeLessThan(3)
    expect(off.along).toBeLessThan(5.5)
    expect(Math.abs(length - off.along * slope)).toBeLessThan(0.5)
    expect(marks.land).toBeGreaterThan(marks.exit)
    expect([paid, awards, frames.at(-1)!.fall]).toEqual([10, 1, 0])
  }
})

test('a rail opening cannot be replayed as a score', () => {
  const moves = new Uint8Array([0, 4, 0, 0])
  expect(game.replay(4242, RAIL_LINE + RUN + RIDING, moves).frames).toBe(0)
})

test('both boardslides turn under the chest and unwind before the landing pays', () => {
  for (const hz of rates)
    for (const name of ['across', 'other'] as const) {
      const { frames, marks, paid, awards } = ride(name, hz)
      const on = frames.filter((f) => f.grind > 0)
      const across = on.filter((f) => f.angle * (name === 'across' ? 1 : -1) > 1.3)
      expect(across.length / hz).toBeGreaterThan(0.18)
      expect(Math.max(...on.map((f) => Math.abs(f.angle)))).toBeGreaterThan(1.5)
      expect(Math.max(...on.map((f) => Math.abs(f.base)))).toBeLessThan(0.006)
      expect(Math.max(...across.map((f) => Math.abs(f.centre)))).toBeLessThan(0.055)
      expect(Math.min(...across.map((f) => f.twist))).toBeGreaterThan(0.6)
      expect(Math.abs(frames[marks.land].angle)).toBeLessThan(0.2)
      expect(marks.paid).toBe(marks.land)
      expect([paid, awards, frames.at(-1)!.fall]).toEqual([11, 1, 0])
    }
})

test('holding a turn after leaving a rail cannot put the board on edge in the air', () => {
  for (const hz of [60, 120]) {
    const { moves, marks, seed, mode } = ride('hang', hz)
    for (const steer of [-1, 1]) {
      start(game, seed, mode)
      let free = 0
      for (const [i, [push, hold, flags, time]] of moves.entries()) {
        game.build(6)
        game.frame(time, i > marks.exit ? steer : push, hold, flags, 1.6, 330, 1)
        if (i < marks.exit) continue
        if (!game.hud.air) break
        const m = game.motion()
        expect(Math.abs(game.hud.lean)).toBeLessThan(0.001)
        expect(Math.abs(m[M.roll])).toBeLessThan(0.001)
        free += time
      }
      expect(free).toBeGreaterThan(0.3)
    }
  }
})

test('crossing the rail, holding the turn or stopping halfway cannot collect a slide', () => {
  for (const hz of rates) {
    const slip = ride('slip', hz)
    expect(slip.marks.entry).toBeLessThan(slip.marks.fall)
    expect(slip.frames[slip.marks.fall].along).toBeLessThan(4)
    expect([slip.awards, slip.frames.at(-1)!.fall]).toEqual([0, FALL.hit])
    const hang = ride('hang', hz)
    expect([hang.awards, hang.frames.at(-1)!.fall]).toEqual([0, FALL.landing])
    const part = ride('diagonal', hz)
    expect(part.awards).toBe(0)
    expect(part.frames.at(-1)!.fall).toBe(0)
  }
})

test('friction, contact and effort account for the change in energy on steel', () => {
  for (const hz of rates)
    for (const name of ['straight', 'pop', 'across'] as const) {
      const { frames, marks } = ride(name, hz)
      expect(marks.land).toBeGreaterThan(marks.entry)
      const row = frames.slice(marks.entry - 1, marks.land + 2).map((f) => f.energy)
      expect(Math.max(...row) - Math.min(...row)).toBeLessThan(0.02)
    }
})

test('a late release comes down in a skid and gives the rider a chance to save it', () => {
  for (const hz of rates) {
    const { frames, marks, awards } = ride('late', hz)
    expect(frames[marks.land].skid).toBeGreaterThan(0)
    expect(frames.at(-1)!.skid).toBe(0)
    expect(frames.at(-1)!.fall).toBe(0)
    expect(awards).toBe(0)
  }
})

test('there is no raised end cap to catch the board', () => {
  const bar = game.prop(9, 0)
  let highest = -1
  for (let i = 0; i < bar.verts * 10; i += 10) highest = Math.max(highest, bar.v[i + 1])
  expect(highest).toBeLessThanOrEqual(0.501)
  expect(highest).toBeGreaterThan(0.495)
})

test('the board keeps moving as it rolls off the side of the pipe', () => {
  const { frames, marks } = ride('slip', 120)
  const forward = frames[marks.fall].deck.along - frames[marks.fall - 1].deck.along
  expect(forward).toBeGreaterThan(0.05)
})

// Intersect each bottom triangle with the vertical plane through the pipe.
// Measure the tail too, after the centre of the board is off the end.
test('the drawn base clears the ends and lies on top for the entire slide', () => {
  const base = baseOf(game)
  for (const name of ['straight', 'across', 'other', 'pop'] as const)
    for (const hz of rates) {
      let cut = 0,
        daylight = 0,
        count = 0
      recordRail(game, tape, name, hz, (bar) => {
        const h = game.hud
        if (h.metres < 25 || h.metres > 39) return
        const gap = clearance(base, bar)
        cut = Math.min(cut, gap)
        if (h.grind) {
          count++
          daylight = Math.max(daylight, gap)
        }
      })
      expect(count / hz).toBeGreaterThan(0.3)
      expect(daylight).toBeLessThan(0.005)
      expect(cut).toBeGreaterThan(-0.005)
    }
})

function checkApproach(r: ReturnType<typeof fullApproach>, hz: number) {
  const { frames, marks, paid, span } = r
  const near = frames.filter((f) => f.along >= -2 && f.along <= 1)
  const change = near.slice(1).map((f, i) => Math.abs(f.across - near[i].across))
  expect(near.length).toBeGreaterThan(hz * 0.09)
  expect(Math.max(...change) * hz).toBeLessThan(1.2)
  expect(marks.entry).toBeGreaterThan(marks.approach)
  expect(marks.land).toBeGreaterThan(marks.exit)
  expect(marks.paid).toBe(marks.land)
  expect(r.how).toBe(0)
  expect(paid).toBeCloseTo(span, 1)
  expect(frames[0].groom).toBeGreaterThan(0)
  expect(frames.find((f) => f.grind > 0)?.groom).toBeGreaterThan(0.97)
  expect(Math.min(...frames.map((f) => f.low))).toBeGreaterThan(-0.005)
  expect(Math.max(...frames.filter((f) => f.grind > 0).map((f) => f.low))).toBeLessThan(0.005)
  expect(tape.moves).toBeNull()
}

for (const hz of rates)
  test('a straight approach in deep snow on the full mountain at ' + hz + ' Hz', () => {
    checkApproach(fullApproach(game, tape, 4242, 41, 5, 807.2, hz), hz)
  })

for (const [seed, k, first, second] of approaches.slice(1))
  test('reach both ends of a rail on a bend, mountain ' + seed, () => {
    checkApproach(fullApproach(game, tape, seed, first, second, (k - 1) * 60 + 27.2), 60)
  })

test('ride the packed approach with the right foot forward on a powder board', () => {
  const gear = POWDER_BOARD + RIGHT_FOOT + FORWARD_STANCE
  checkApproach(fullApproach(game, tape, 4242, 41, 5, 807.2, 60, gear), 60)
})

for (const [seed, k, p, q] of [
  [4242, 14, 43, 1],
  [4242, 14, 40, 6],
  [4242, 14, 41, -10],
  [4242, 14, 41, 7],
  [4242, 14, 43, -12],
  [3233423, 17, -34, 9],
  [123472, 17, 54, -22],
  [123472, 17, 54, -23],
  [254661, 16, 66, -14],
  [1581985, 14, -51, 31],
  [254661, 16, 64, 3],
  [3233423, 17, -34, 2],
]) {
  test('brush the side without locking or jumping sideways at ' + p + ', ' + q, () => {
    const r = fullApproach(game, tape, seed, p, q, (k - 1) * 60 + 27.2)
    const { frames, marks } = r
    const near = frames.filter((f) => f.along >= -1 && f.along < 11)
    expect(near.length).toBeGreaterThan(20)
    expect(Math.abs(near.find((f) => f.along >= 0)!.across)).toBeGreaterThan(0.108)
    expect(marks.entry).toBeUndefined()
    expect(r.how).toBe(0)
    expect(r.paid).toBe(0)
    const steps = near.slice(1).map((f, i) => Math.abs(f.across - near[i].across))
    expect(Math.max(...steps)).toBeLessThan(0.025)
    // As the mass drops past the side the knees fold, then release.
    // The board may move at most 2.7 m/s relative to the rider.
    const fold = near.filter((f) => f.along < 4).map((f) => f.deck.gap - f.gap)
    expect(Math.max(...fold.slice(1).map((v, i) => Math.abs(v - fold[i])))).toBeLessThan(0.045)
    expect(Math.min(...near.map((f) => f.rim))).toBeGreaterThan(-0.005)
    expect(Math.max(...near.map((f) => Math.abs(f.energy - near[0].energy)))).toBeLessThan(0.02)
  })
}

test('a fall to the side of a bent rail keeps the board out of the tube', () => {
  const r = fullApproach(game, tape, 285529, -21, 50, 567.2)
  expect(r.marks.fall).toBeGreaterThan(r.marks.entry)
  expect(r.how).toBe(FALL.hit)
  expect(r.paid).toBe(0)
  const fall = r.frames.filter((f) => f.i >= r.marks.fall)
  expect(fall.length).toBeGreaterThan(10)
  expect(Math.min(...fall.map((f) => f.rim))).toBeGreaterThan(-0.005)
})

// A fourth of a second after slipping, the feet can still cross the
// pipe. Keep contact until they clear, whatever the binding angles.
for (const hz of [60, 120, 240])
  test('carry the balanced pose into the fall at ' + hz + ' Hz', () => {
    let pipe: Parameters<typeof pipeClearance>[1] | undefined
    const { seed, mode, moves, marks } = recordRail(game, tape, 'slip', hz, (bar) => {
      pipe = bar
    })
    if (!pipe) throw Error('no pipe')
    for (const stance of [0, FORWARD_STANCE])
      for (const foot of [0, RIGHT_FOOT])
        for (const board of [0, POWDER_BOARD]) {
          start(game, seed, mode + stance + foot + board)
          const base = baseOf(game)
          let previous: number | undefined
          let step = 0,
            rim = Infinity
          for (const [i, [push, hold, flags, time]] of moves.entries()) {
            game.build(6)
            game.frame(time, push, hold, flags, 1.6, 330, 1)
            if (i < marks.fall - 3) continue
            const u = game.uni
            const neck = pipe.at(
              [0, 1, 2].map((k) => {
                const b = U.rider + 24 + 4 * k
                return u[b + 3] + 1.44 * u[b + 1] - 0.01 * u[b + 2] + u[U.org + k]
              }),
            ).across
            if (previous !== undefined && i <= marks.fall + 2) step = Math.max(step, Math.abs(neck - previous))
            previous = neck
            rim = Math.min(rim, pipeClearance(base, pipe))
          }
          expect(game.hud.how).toBe(FALL.hit)
          expect(rim).toBeGreaterThan(-0.005)
          expect(step * hz).toBeLessThan(9)
        }
  })
