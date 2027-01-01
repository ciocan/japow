// Fill a real seat with local chair messages on the shared clock.
// The server names a place. This page puts the body there.
import { describe, expect, test } from 'bun:test'
import { places } from '../src/engine/lift'
import { LIFT_DAY } from '../src/engine/module'
import { Others } from '../src/engine/others'
import { CABIN } from '../src/engine/resort'
import { Workspace } from '../src/engine/resort-module'
import { low } from '../src/engine/wire'
import { mountain, rusutsu } from './hill'

const gap = (a: number[], b: number[]) => Math.hypot(...a.map((v, j) => v - b[j]))
const work = new Workspace()
const now = 1798416000000 + 10000
const make = (id: number) => ({ id, colour: id % 16, name: '' })
function at(bones: Float32Array, bone: number, x: number, y: number, z: number) {
  return [0, 4, 8].map((row) => {
    const j = bone * 12 + row
    return bones[j] * x + bones[j + 1] * y + bones[j + 2] * z + bones[j + 3]
  })
}

for (const { ride: g, resort, made } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  describe.each(resort.lifts.map((l, i) => ({ ...l, i })))('$name', ({ seat, every, i }) => {
    for (const own of [false, true]) {
      test(own ? 'fits beside the player' : 'fills just the available places', () => {
        const o = new Others(resort, g)
        const left = now - (now % (every * 1000)) - every * 1000 * 7
        const elapsed = (now - left) / 1000,
          chair = g.riding(i, elapsed)!
        const riders = Array.from({ length: 11 }, (_, id) => make(id))
        o.frame(
          {
            type: 'frame',
            time: low(now),
            gone: [],
            moves: [],
            new: riders,
            chairs: riders.map(({ id }) => ({ id, lift: i, seat: id, departed: low(left) })),
          },
          now,
        )
        o.step(now, 16, (now % LIFT_DAY) / 1000, own ? { lift: i, t: elapsed } : null)
        const visible = [...o.all.values()].filter((r) => r.here)
        expect(visible.length).toBe(places(seat, own).length)
        if (!own && seat === CABIN) {
          expect(visible.every((r) => r.inside)).toBe(true)
          return
        }
        const cabin = seat === CABIN
        const c = Math.cos(chair.dir),
          s = Math.sin(chair.dir)
        const local = ([x, y, z]: number[]) => [x * c + z * s, y, x * s - z * c]
        const width = cabin ? 0.84 : work.e.jp_width(seat)
        // The player stays at the centre, even on a pair.
        const occupied = own ? [[0, 0, cabin ? -0.61 : -0.21]] : []
        const boards: number[][] = []
        for (const rider of visible) {
          expect(rider.inside).toBe(false)
          const b = rider.bones(chair.x, chair.y - chair.drop, chair.z)
          expect(rider.kit).toBe(cabin ? 2 : 1)
          const centre = local(at(b, 16, 0, 0, 0)),
            across = local(at(b, 16, 0, 0, 1))
          // On a chair, project the distance between two boards
          // across the deck. Both halves of the board must fit.
          if (cabin) {
            expect(Math.abs(centre[0])).toBeLessThan(0.008)
            expect(centre[1]).toBeGreaterThan(0.013)
            expect(centre[1]).toBeLessThan(0.238)
          }
          for (const other of boards) {
            if (cabin) expect(gap(centre, other)).toBeGreaterThan(0.09)
            else {
              const between = centre.reduce((v, p, j) => v + (other[j] - p) * (across[j] - p), 0)
              expect(Math.abs(between)).toBeGreaterThan(0.3)
            }
          }
          boards.push(centre)
          const hips = local(at(b, 0, 0, 0.893, 0)),
            eyes = local(at(b, 2, 0, 1.44, 0.99))
          const facing = cabin && hips[2] > 0 ? -1 : 1
          expect((eyes[2] - hips[2]) * facing).toBeGreaterThan(0.7)
          expect(Math.abs(hips[2] * facing + (cabin ? 0.61 : 0.21))).toBeLessThan(0.075)
          expect(Math.abs(hips[1] - (cabin ? 0.608 : 0.538))).toBeLessThan(0.034)
          expect(Math.abs(hips[0]) + 0.245).toBeLessThan(width)
          for (const guest of occupied) {
            expect(Math.hypot(hips[0] - guest[0], hips[2] - guest[2])).toBeGreaterThan(0.52)
          }
          occupied.push(hips)
          for (const j of [0, 1]) {
            const k = j === 0 ? 1 : -1
            const knee = local(at(b, 8 + 2 * j, k * 0.2419, 0.4842, 0.1571))
            const ankle = local(at(b, 11 + j, k * 0.254858389, 0.133, -0.0193278))
            const hip = local(at(b, 7 + 2 * j, k * 0.09, 0.843, 0))
            expect(gap(ankle, knee)).toBeCloseTo(0.393, 3)
            expect(gap(hip, knee)).toBeCloseTo(0.419, 3)
            const heel = local(at(b, 11 + j, k * 0.26, 0, 0))
            const plate = local(at(b, 16, k * 0.26, 0, 0))
            if (cabin || j === 1) expect(gap(heel, plate)).toBeGreaterThan(0.22)
            else expect(gap(heel, plate)).toBeLessThan(0.001)
            const hand = local(at(b, 14 + j, k * 0.532, 0.974, 0.178))
            expect((knee[2] - hips[2]) * facing).toBeGreaterThan(0.335)
            expect(hand[1] - knee[1]).toBeGreaterThan(0.09)
            expect(Math.abs(hand[0] - hips[0])).toBeLessThan(0.247)
          }
        }
      })
    }
  })
}
