// What every lift of a real mountain has to do.

import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { Chairs } from '../src/engine/lift'
import { U } from '../src/engine/module'
import { heightAt } from '../src/engine/resort'
import { toward, turn, type Mountain } from './hill'

setDefaultTimeout(60_000)

export type Rides = [name: string, least: number, most: number][]
/** The shortest and the longest that each ride at Rusutsu may take, in seconds. */
export const RIDES: Rides = [
  // Timed by a rider at 7 min 20 s.
  ['No.1 Quad', 396, 484],
  ['No.2 Quad', 350, 420],
  // Riders and lists say six and a half to seven and three quarter minutes.
  ['No.3 Quad', 385, 465],
  ['No.4 Quad', 225, 285],
  ['No.5 Pair', 195, 235],
  // Timed at 12 min 30 s.
  ['Isola Gondola', 675, 825],
  // Timed at 8 min 40 s.
  ['East Gondola 2', 468, 572],
  ['East Quad', 345, 420],
  ['East No.1 Pair', 405, 495],
  ['East No.2 Pair', 317, 387],
  ['Across No.1 Pair', 60, 90],
  ['Across No.2 Pair', 245, 310],
  // Timed at 6 min 30 s.
  ['Gondola 1 to East', 351, 429],
  ['Gondola 1 to West', 351, 429],
  ['Tower Pair to East', 300, 360],
  ['Tower Pair to the Westin', 300, 360],
  // Nobody has timed these. Their published lengths and speeds give 290, 170, 240 and 200.
  ['West Gondola', 270, 320],
  ['West No.1 Quad', 155, 190],
  ['West No.2 Quad', 220, 265],
  ['West Tiger Pair', 185, 220],
]
const FLAT = /^Gondola 1|^Tower Pair/ // both of their ends are on level ground

/** Every test of the lifts whose names fit. They take a while, so files share them and run side by side. */
export const testLifts = ({ made, resort, ride, put, go }: Mountain, rides: Rides, which = /./) =>
  describe.skipIf(!made).each(rides.filter(([name]) => which.test(name)))('the lift %s', (name, least, most) => {
    const lift = made ? resort.lifts.find((l) => l.name === name)! : null
    const { line, gauge, full } = lift ?? { line: new Float32Array(6), gauge: 0, full: 0 },
      n = line.length / 3
    const [ax, az, bx, bz] = [line[0], line[2], line[n * 3 - 3], line[n * 3 - 1]],
      way = Math.atan2(bx - ax, az - bz)
    /** A place beside the lift: metres along it from the bottom, and to the right of its middle. */
    const beside = (s: number, right: number) => [
      ax + Math.sin(way) * s + Math.cos(way) * right,
      az - Math.cos(way) * s + Math.sin(way) * right,
    ]
    const UP = gauge / 2 // people go up on the right, or on the left where the gauge is less than 0

    function board() {
      const [x, z] = beside(-2, UP),
        [tx, tz] = beside(24, UP)
      put(x, z, way)
      go(1, toward(tx, tz))
      for (let i = 0; i < 40 && ride.hud.chair < 0; i++) go(1, toward(tx, tz))
      return ride.hud.chair >= 0 && resort.lifts[ride.hud.lift].name === name
    }

    test('takes as long as the real one and leaves the rider ready to go', () => {
      expect(board()).toBe(true)
      const chairs = new Chairs(lift!)
      let secs = 0,
        high = 0
      while (ride.hud.chair >= 0 && secs < 1000) {
        const h = go(1, () => [0])
        if (h.chair > 0.1 && h.chair < 0.9) high = Math.max(high, h.speed)
        // The page draws the chairs from the clock, and the rider has to be sitting on one of them.
        if (h.chair >= 0) {
          const near = chairs.at(ride.uni[U.misc + 3], h.chair).filter((c) => c.own)
          expect(near.length).toBe(1)
          expect(Math.hypot(near[0].x - h.x, near[0].z - h.z)).toBeLessThan(0.2)
        }
        secs++
      }
      expect(secs).toBeGreaterThan(least)
      expect(secs).toBeLessThan(most)
      expect(Math.abs(high - full)).toBeLessThan(full * 0.1)
      const h = go(6, () => [0])
      expect(h.chair).toBe(-1)
      expect(h.tumble).toBeLessThanOrEqual(0)
      expect(Math.hypot(h.x - bx, h.z - bz)).toBeLessThan(60)
      expect(Math.abs(h.ground - heightAt(resort, bx, bz))).toBeLessThan(12)
      expect(h.speed).toBeGreaterThan(0.5)
    })

    test('sends a rider who does nothing out of the station, round it and down', () => {
      const [, top] = lift!.sheds
      const inside = (x: number, z: number) => {
        const s = (x - top.x) * Math.sin(way) - (z - top.z) * Math.cos(way),
          off = (x - top.x) * Math.cos(way) + (z - top.z) * Math.sin(way)
        return Math.abs(s) < top.long / 2 && Math.abs(off) < top.wide / 2
      }
      expect(board()).toBe(true)
      ride.skipLift()
      while (ride.hud.chair >= 0) go(1, () => [0])
      let out = Infinity,
        high = 0
      const h = go(
        75,
        () => [0],
        (q) => {
          high = Math.max(high, q.ground)
          if (inside(q.x, q.z)) expect(out).toBe(Infinity)
          else out = Math.min(out, q.clock)
          expect(q.chair).toBe(-1)
        },
      )
      expect(out).toBeLessThan(Infinity)
      expect(Math.hypot(h.x - top.x, h.z - top.z)).toBeGreaterThan(FLAT.test(name) ? 25 : 60)
      if (!FLAT.test(name)) expect(h.ground).toBeLessThan(high - 5)
    })

    test('lets the rider skip to the top', () => {
      expect(board()).toBe(true)
      go(3, () => [0])
      ride.skipLift()
      let secs = 0
      while (ride.hud.chair >= 0 && secs++ < 60) go(1, () => [0])
      expect(secs).toBeLessThan(50)
      expect(Math.hypot(ride.hud.x - bx, ride.hud.z - bz)).toBeLessThan(60)
    })

    test('leaves alone whoever comes the wrong way', () => {
      const [x, z] = beside(60, UP),
        [tx, tz] = beside(-60, UP)
      put(x, z, way + Math.PI)
      go(
        25,
        (h) => [Math.max(-1, Math.min(1, turn(Math.atan2(tx - h.x, h.z - tz) - h.dir) * 2))],
        (h) => {
          expect(h.chair).toBe(-1)
        },
      )
    })

    test('hangs clear of the trees', () => {
      const long = Math.hypot(bx - ax, bz - az)
      const { x, z, tall } = resort.trees
      for (let i = 0; i < x.length; i++) {
        const s = (x[i] - ax) * Math.sin(way) - (z[i] - az) * Math.cos(way),
          off = Math.abs((x[i] - ax) * Math.cos(way) + (z[i] - az) * Math.sin(way))
        // A chair is 2.4 m wide, and a birch reaches out by 0.35 of its height.
        if (s > 0 && s < long && off < 20) expect(off - tall[i] * 0.35).toBeGreaterThan(Math.abs(gauge) / 2 + 1.2)
      }
    })
  })
