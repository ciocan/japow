import { expect, test } from 'bun:test'
import { FALL, RAIL_LINE, RUN, RIDING } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { baseOf } from './deck'
import { recordRail, type Slide } from './rail'
import { loadGame } from './ride'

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
        let gap = Infinity
        const points = base.points().map((p) => bar.at(p))
        for (const [a, b] of base.edges) {
          const left = points[a],
            right = points[b]
          if (left.across * right.across > 0 || left.across === right.across) continue
          const t = left.across / (left.across - right.across)
          const along = left.along + t * (right.along - left.along)
          if (along < 0 || along > bar.length) continue
          gap = Math.min(gap, left.gap + t * (right.gap - left.gap))
        }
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
