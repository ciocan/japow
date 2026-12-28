// The lifts run by one clock on every page, so that people see each other on the same chairs.

import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { Chairs } from '../src/engine/lift'
import { LIFT_DAY, U } from '../src/engine/module'
import { mountain, rusutsu, toward, type Mountain } from './hill'
import { dice } from './ride'

setDefaultTimeout(60_000)

const NOW = 1798416000123, // any time will do
  sites = [
    ['Rusutsu', rusutsu, 20],
    ['Hirafu', await mountain('hirafu'), 9],
  ] as const,
  second = { Rusutsu: await mountain('rusutsu'), Hirafu: await mountain('hirafu') }

const clockOf = (m: Mountain) => m.ride.uni[U.misc + 3]
/** Seconds between two times of the lifts' day. */
const apart = (a: number, b: number) => {
  const day = LIFT_DAY / 1000,
    d = Math.abs(a - b) % day
  return Math.min(d, day - d)
}

function board({ ride, resort, put, go }: Mountain, which: number, each = () => {}) {
  const { line, gauge } = resort.lifts[which],
    n = line.length,
    way = Math.atan2(line[n - 3] - line[0], line[2] - line[n - 1]),
    beside = (s: number) =>
      [
        line[0] + Math.sin(way) * s + (Math.cos(way) * gauge) / 2,
        line[2] - Math.cos(way) * s + (Math.sin(way) * gauge) / 2,
      ] as const
  put(...beside(-2), way)
  go(1, toward(...beside(24)), each)
  for (let i = 0; i < 60 && ride.hud.chair < 0; i++) go(1, toward(...beside(24)), each)
  return ride.hud.chair >= 0 && ride.hud.lift === which
}

describe.each(sites)('the lifts of %s', (name, one, count) => {
  test.skipIf(!one.made)('have their chairs in the same places on two pages', () => {
    const two = second[name],
      roll = dice(99)
    expect(one.resort.lifts.length).toBe(count)
    one.put(one.resort.start.x, one.resort.start.z, 0)
    two.put(two.resort.start.x + 40, two.resort.start.z, 1)
    // The second page opened later, draws 37 pictures a second, and stands still for a moment now and then.
    one.ride.setLifts(NOW, true)
    for (let t = 0; t < 7; t += 1 / 60) one.go(1 / 60, () => [0])
    two.ride.setLifts(NOW + 7000, true)
    for (let t = 7; t < 27; t += 1 / 60) {
      one.ride.setLifts(NOW + t * 1000)
      one.go(1 / 60, () => [0])
    }
    for (let t = 7, left; t < 27; t += left) {
      left = roll() < 0.004 ? 0.2 : 1 / 37
      two.ride.setLifts(NOW + t * 1000)
      two.ride.fillHill()
      two.ride.frame(Math.min(left, 0.05), 0, 0, 0, 0.46, 300, 1)
    }
    expect(apart(clockOf(one), clockOf(two))).toBeLessThan(0.15)
    // And after a few quiet seconds they are the same.
    for (let t = 27; t < 40; t += 1 / 60)
      for (const m of [one, two]) {
        m.ride.setLifts(NOW + t * 1000)
        m.go(1 / 60, () => [0])
      }
    expect(apart(clockOf(one), ((NOW + 40_000) % LIFT_DAY) / 1000)).toBeLessThan(0.02)
    for (const lift of one.resort.lifts) {
      const a = new Chairs(lift).at(clockOf(one), -1),
        b = new Chairs(lift).at(clockOf(two), -1)
      expect(a.length).toBe(b.length)
      a.forEach((c, i) => expect(Math.hypot(c.x - b[i].x, c.y - b[i].y, c.z - b[i].z)).toBeLessThan(0.05))
    }
  })

  test.skipIf(!one.made)('keep a rider on a chair when their clock jumps', () => {
    const { ride, resort, go } = one,
      which = 0,
      { every, full } = resort.lifts[which],
      roll = dice(5)
    ride.setLifts(NOW, true)
    expect(board(one, which)).toBe(true)
    go(40, () => [0])
    for (let i = 0; i < 40; i++) {
      const before = ride.hud
      ride.setLifts(NOW + roll() * 1e9, true)
      go(1 / 60, () => [0])
      const h = ride.hud
      expect(h.chair).toBeGreaterThanOrEqual(0)
      expect(h.lift).toBe(which)
      // At most half the way to the next chair, and what one frame moves.
      expect(Math.hypot(h.x - before.x, h.z - before.z)).toBeLessThan((every * full) / 2 + 0.2)
      const own = new Chairs(resort.lifts[which]).at(clockOf(one), h.chair).filter((c) => c.own)
      expect(own.length).toBe(1)
      expect(Math.hypot(own[0].x - h.x, own[0].z - h.z)).toBeLessThan(0.2)
    }
  })

  test.skipIf(!one.made)('still pick up everybody who waits while the clock is put right', () => {
    // The clock runs up to a second late or early all the time, so it never stops being put right.
    for (const off of [-900, 900]) {
      let t = 0
      const { ride } = one,
        waits: number[] = []
      for (const which of [0, 1, 2]) {
        ride.setLifts(NOW, true)
        const from = t
        expect(
          board(one, which, () => {
            t += 1 / 60
            ride.setLifts(NOW + clockOf(one) * 1000 - (NOW % LIFT_DAY) + off)
          }),
        ).toBe(true)
        waits.push(t - from)
      }
      // The next chair takes them, or the one after it if they came as one left.
      expect(Math.max(...waits)).toBeLessThan(2 * 12 + 12)
    }
  })
})
