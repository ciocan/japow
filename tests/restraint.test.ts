// Measure the glove and the helmet relative to the moving chair.
import { expect, test } from 'bun:test'
import { U, type Game } from '../src/engine/module'
import { BOARD_M } from '../src/engine/layout.gen'
import { CABIN, SINGLE } from '../src/engine/resort'
import { chairs, mountain, rusutsu, toward } from './hill'

type Point = [number, number, number]
const length = (p: Point) => Math.hypot(...p)
const add = (a: Point, b: Point, k: number): Point => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const unit = (a: Point) => a.map((v) => v / length(a)) as Point
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Point inside the closed fingers in the glove's rest frame.
const wrist: Point = [-0.532, 0.974, 0.178]
const fingers = unit(add(wrist, [-0.401, 1.131, 0.015], -1))
const hint: Point = [0.8, -0.5, 0.1]
const palm = unit(add(hint, fingers, -dot(hint, fingers)))
const centre = add(add(wrist, fingers, 0.078), palm, 0.052)

function relative(g: Game, seat: { x: number; y: number; z: number; dir: number }) {
  const u = g.uni,
    c = Math.cos(seat.dir),
    s = Math.sin(seat.dir)
  return (bone: number, [x, y, z]: Point): Point => {
    const j = U.rider + 12 * bone
    const a = (k: number) => u[k] * x + u[k + 1] * y + u[k + 2] * z + u[k + 3]
    const dx = a(j) + u[U.org] - seat.x,
      dz = a(j + 8) + u[U.org + 2] - seat.z
    return [dx * c + dz * s, a(j + 4) + u[U.org + 1] - seat.y + 3.74, dz * c - dx * s]
  }
}

for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  for (const [id, l] of resort.lifts.entries()) {
    if (l.seat === CABIN) continue
    test(l.name + ' keeps the glove on its grip and clears the helmet', () => {
      const single = l.seat === SINGLE
      const { line, gauge } = l
      const dir = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
      const x = line[0] + (Math.cos(dir) * gauge) / 2,
        z = line[2] + (Math.sin(dir) * gauge) / 2
      const walk = toward(x + 24 * Math.sin(dir), z - 24 * Math.cos(dir))
      g.startHill(x - 2 * Math.sin(dir), z + 2 * Math.cos(dir), dir)
      g.setLifts(0, true)
      const hz = 60
      let start = -1,
        frames = 0,
        grip = 0,
        helmet = Infinity,
        knee = Infinity,
        push = 0,
        lift = 0,
        speed = 0,
        elbow = 0,
        held = 0
      let prev: [Point, Point] | undefined
      let skip = false,
        last = single ? 0 : 1.22
      for (let i = 0; i < hz * 68; i++) {
        const [steer, brake] = start < 0 ? walk(g.hud) : ([0, false] as const)
        g.fillHill()
        g.frame(1 / hz, steer, brake ? 2 : 0, 0, 390 / 844, 300, 1)
        if (start < 0 && g.hud.chair >= 0) start = i
        if (start < 0) continue
        if (g.hud.chair < 0) break
        const t = g.aboard - BOARD_M / l.creep
        const seat = chairs(g, id, g.uni[U.misc + 3], g.hud.chair).find((c) => c.own)!
        const at = relative(g, seat)
        const hand = at(15, centre),
          arm = at(6, [-0.401, 1.131, 0.015]),
          cap = at(2, [0, 1.605, -0.01])
        if (prev) {
          const s = hz * length(add(hand, prev[0], -1))
          speed = Math.max(speed, s)
          elbow = Math.max(elbow, hz * length(add(arm, prev[1], -1)))
        }
        prev = [hand, arm]
        const a = seat.angle
        if (!single) {
          const y = 0.84 - 0.04 * Math.cos(a) + 0.854 * Math.sin(a),
            z = 0.55 - 0.04 * Math.sin(a) - 0.854 * Math.cos(a)
          const joint = at(10, [-0.2419, 0.4842, 0.1571])
          // Allow 18 cm for the helmet and tube, 14.8 cm for a knee and its padding.
          helmet = Math.min(helmet, Math.hypot(y - cap[1], z - cap[2]) - 0.18)
          knee = Math.min(knee, Math.hypot(y - joint[1], z - joint[2]) - 0.148)
          if (a > 0.001 && a < 1.219) {
            if (skip) lift++
            else push++
            grip = Math.max(grip, length(add(hand, [0.238, y, z], -1)))
          }
        } else if (!skip && t > 6.1) {
          held++
          grip = Math.max(grip, length(add(hand, [0.347, 0.861, 0], -1)))
        }
        last = a
        frames++
        if (!skip && t > 9) {
          g.skipLift()
          skip = true
          prev = undefined
        }
      }
      expect(skip).toBe(true)
      expect(g.hud.chair).toBeLessThan(0)
      expect(frames).toBeGreaterThan(hz * 9)
      expect(grip).toBeLessThan(0.005)
      expect(helmet).toBeGreaterThan(0.005)
      expect(knee).toBeGreaterThan(0.02)
      expect(speed).toBeLessThan(5)
      expect(elbow).toBeLessThan(5)
      if (single) expect(held).toBeGreaterThan(hz * 2)
      else {
        expect(push).toBeGreaterThan(hz)
        expect(lift).toBeGreaterThan(hz)
        expect(last).toBeCloseTo(1.22, 3)
      }
    })
  }
}
