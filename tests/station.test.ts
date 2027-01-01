// Try to ride through the station without joining its queue.
import { expect, test } from 'bun:test'
import { JUMP, GRAB } from '../src/engine/module'
import { SKATE_CM, WALK_CM } from '../src/engine/layout.gen'
import { CABIN, lineup, platform } from '../src/engine/resort'
import { liftAxes, mountain, rusutsu } from './hill'

const hirafu = await mountain('hirafu')
for (const { resort, made, ride: g } of [rusutsu, hirafu]) {
  if (!made) continue
  for (const [id, l] of resort.lifts.entries()) {
    test('a map start can wait beside the moving seats on ' + l.name, () => {
      const { at, local } = liftAxes(l, 0)
      const place = lineup(
        resort,
        resort.names.find((p) => p.lift && p.text === l.name)!,
      )
      const lane = (l.seat === CABIN ? WALK_CM : SKATE_CM) / 100
      const side = Math.sign(l.gauge)
      const check = (x: number, z: number) => {
        const [u, v] = local(x, z)
        expect(Math.abs((u - l.gauge / 2) * side - lane)).toBeLessThan(0.01)
        expect(Math.abs(v - 7.35)).toBeLessThan(0.01)
      }
      check(place.x, place.z)
      for (const [offset, along, angle] of [
        [0, -2, 0],
        [0, 6, 0],
        [0, 12, 0],
        [-0.8, 8, 0.9],
        [2.64, 10, -0.9],
      ]) {
        g.startHill(...at(l.gauge / 2 + offset * side, along, angle))
        g.setLifts(0, true)
        for (let i = 0; i < 60; i++) {
          g.fillHill()
          g.frame(1 / 30, 0, 2, GRAB, 1, 300, 1)
        }
        check(g.hud.u, -g.hud.world)
        expect(g.hud.chair).toBe(-1)
        expect(g.hud.speed).toBeLessThan(0.01)
      }
    })
    test('enter the marked lane from outside ' + l.name, () => {
      const { at } = liftAxes(l, 0)
      const s = l.sheds[0],
        side = Math.sign(l.gauge)
      const closed = s.kind === 'hall' || s.kind === 'gable' || s.kind === 'none'
      const d = s.kind === 'none' ? 10.62 : s.wide / 2
      const u = (Math.abs(l.gauge) / 2 + 1.72) * side
      const start = closed ? at(side * (d + 2.4), l.way === 'both' ? 3.25 : 6.8, (-side * Math.PI) / 2) : at(u, -5.7, 0)
      g.startHill(...start)
      g.setLifts(0, true)
      let boots = 0
      for (let i = 0; i < 42 * 30 && (!i || g.hud.chair < 0); i++) {
        g.fillHill()
        g.frame(1 / 30, 0, 0, 0, 1.2, 300, 1)
        if (g.onFoot && g.hud.chair < 0) boots++
      }
      expect(boots).toBeGreaterThan(45)
      expect(g.hud.lift).toBe(id)
      expect(g.hud.chair).toBeGreaterThanOrEqual(0)
    })
    if (!platform(l, 0).gate) {
      test('choose whether to turn into the side opening at ' + l.name, () => {
        const { at } = liftAxes(l, 0)
        const side = Math.sign(l.gauge)
        // The rope has straightened the board. An inward turn at the
        // gap still lets us join this queue from another lift.
        for (const way of [0, 1, -1]) {
          g.startHill(...at(side * (platform(l, 0).reach + 0.96), 7.35, 0))
          g.setLifts(0, true)
          for (let i = 0; i < (way < 0 ? 40 : 1.6) * 30 && (!i || g.hud.chair < 0); i++) {
            g.fillHill()
            g.frame(1 / 30, i < 2 ? way * side * 0.75 : 0, 0, 0, 1.2, 300, 1)
          }
          if (way < 0) {
            expect(g.hud.lift).toBe(id)
            expect(g.hud.chair).toBeGreaterThanOrEqual(0)
          } else {
            expect(g.onFoot).toBe(false)
            expect(g.hud.chair).toBe(-1)
          }
        }
      })
    }
    for (const [k, hall] of l.sheds.entries()) {
      const { at, local } = liftAxes(l, k)
      const [, mid] = local(hall.x, hall.z)
      const side = Math.sign(l.gauge)
      if (['hall', 'gable', 'stilts'].includes(hall.kind)) {
        test('a solid side of ' + l.name + ' at ' + k + ' stops the board', () => {
          const turn = (k ? 1 : -1) * side
          // Aim at the part of the wall farthest from the passenger gate.
          const along = mid + (mid < 0 ? -1 : 1) * 0.34 * hall.long
          g.startHill(...at(turn * (hall.wide / 2 + 3.4), along, (-turn * Math.PI) / 2))
          let nearest = Infinity
          for (let i = 0; i < 180; i++) {
            g.fillHill()
            g.frame(1 / 60, 0, 0, i === 72 ? JUMP : 0, 1.8, 300, 1)
            const h = g.hud,
              [u, v] = local(h.x, h.z)
            if (Math.abs(v - mid) <= hall.long / 2) nearest = Math.min(nearest, turn * u - hall.wide / 2)
          }
          expect(Number.isFinite(nearest)).toBe(true)
          expect(nearest).toBeGreaterThan(0.78)
          expect(g.hud.chair).toBe(-1)
        })
      }
      if (k === 1 || l.way === 'back') continue
      test('a map start cannot land on the centre post of ' + l.name, () => {
        g.startHill(...at(0, 1.5, Math.PI))
        g.frame(1 / 60, 0, 0, 0, 1.8, 300, 1)
        const [u, v] = local(g.hud.x, g.hud.z)
        expect(Math.abs(u) > 2 || v < -2 || v > 13).toBe(true)
      })
      test('no entry up the return line on ' + l.name, () => {
        g.startHill(...at(-l.gauge / 2, 1.4, 0))
        let safe = Infinity
        for (let i = 0; i < 120; i++) {
          g.fillHill()
          g.frame(1 / 60, 0, 0, 0, 1, 300, 1)
          const [u, v] = local(g.hud.x, g.hud.z)
          if (v > -1 && v < 13) safe = Math.min(safe, Math.abs(u + l.gauge / 2))
          if (g.onFoot || g.hud.chair >= 0) throw Error('boarded from the return rope')
        }
        expect(safe).toBeGreaterThan(1.7)
      })
    }
  }
}
for (const { resort, made } of [rusutsu, hirafu]) {
  if (!made) continue
  test('the pass readers and their approaches stand clear of the forest', () => {
    const { x, z } = resort.trees
    for (const l of resort.lifts) {
      const { at } = liftAxes(l, 0),
        p = platform(l, 0)
      const side = Math.sign(l.gauge)
      const entries = [at((p.reach + 2.25) * side, p.gate || 7.35, 0)]
      if (!p.gate) entries.push(at(p.readers[0], p.rear - 2.0, 0))
      let gap = Infinity
      for (const [a, b] of entries)
        for (let i = 0; i < x.length; i++) {
          if (Math.abs(x[i] - a) > 10 || Math.abs(z[i] - b) > 10) continue
          gap = Math.min(gap, Math.hypot(x[i] - a, z[i] - b))
        }
      expect(gap).toBeGreaterThan(3.1)
    }
  })
}

// Wait outside the path of a moving chair. A brake holds the
// rider in the lane. A jump cannot turn into a hop on release.
for (const { resort, made, ride: g } of [rusutsu, hirafu]) {
  if (!made) continue
  for (const [id, l] of resort.lifts.entries()) {
    test('hold the brake in the queue at ' + l.name, () => {
      const { at } = liftAxes(l, 0),
        p = platform(l, 0)
      const side = Math.sign(l.gauge),
        hz = 30
      g.startHill(
        ...(p.gate ? at(side * (p.reach + 2.42), p.gate, (-side * Math.PI) / 2) : at(p.readers[0], p.rear - 2.45, 0)),
      )
      g.setLifts(0, true)
      let held = 0,
        drift = 0,
        x = 0,
        z = 0,
        high = 0
      const slow = l.seat === CABIN ? 90 : 54
      for (let i = 0; i < hz * 55; i++) {
        const brake = i >= slow && i < slow + hz * 5
        g.fillHill()
        g.frame(1 / hz, 0, brake ? 2 : 0, brake ? GRAB | JUMP : 0, 1.3, 300, 1)
        const h = g.hud
        if (brake && i >= slow + hz) {
          if (!held) {
            x = h.u
            z = h.world
          }
          if (g.onFoot) held++
          drift = Math.max(drift, Math.hypot(h.u - x, h.world - z))
        }
        high = Math.max(high, h.air)
        if (h.chair >= 0) break
      }
      expect(drift).toBeLessThan(0.02)
      expect(held).toBe(hz * 4)
      expect(high).toBe(0)
      expect(g.hud.lift).toBe(id)
    })
  }
}
