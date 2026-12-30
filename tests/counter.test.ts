// Match the pose under a held thumb to the same jump with no steer.
// Use the drawn joints, independently of the angles in the solver.
import { test, expect } from 'bun:test'
import { E, GRAB, M, U, TRAINING, RIDING, RUN } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { loadGame, start, clamp } from './ride'
const g = await loadGame(),
  tape = new Recorder(g)
function relative(a: number, b: number) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b))
}
const angle = (a: number[], b: number[]) => Math.atan2(a[0] - b[0], b[2] - a[2])
function read() {
  const u = g.uni
  function point(b: number, x: number, y: number, z: number) {
    const n = U.rider + b * 12
    return [0, 4, 8].map((i) => x * u[n + i] + y * u[n + i + 1] + z * u[n + i + 2] + u[n + i + 3])
  }
  const pair = (b: number, inc: number, x: number, y: number, z: number) =>
    angle(point(b, x, y, z), point(b + inc, -x, y, z))
  const board = pair(16, 0, 0.6, 0, 0),
    chest = pair(1, 0, 0.185, 1.338, 0)
  const hands = pair(14, 1, 0.532, 0.974, 0.178)
  const core = point(1, 0, 1.32, 0)
  const front = angle(point(14, 0.532, 0.974, 0.178), core),
    back = angle(core, point(15, -0.532, 0.974, 0.178))
  return [board, chest, hands, front, back]
}
function trace(steer: number, hold: number, hz: number) {
  start(g, 4242, TRAINING + RIDING + RUN)
  tape.reset()
  const frames = []
  let name = 0
  let seen = false
  for (let i = 0; i < hz * 15; i++) {
    const h = g.hud,
      air = h.air
    const high = h.metres > 131 && air > 0
    g.build(9)
    const reach = high && air > 0.15 && air < 1.1 && hold ? 1 : 0
    const target = high
      ? air > 0.17
        ? air < 0.84
          ? steer
          : air < 1.21
            ? -steer
            : 0
        : 0
      : clamp(g.aim(13, true) * 3.2)
    g.frame(1 / hz, target, reach, reach && air > 0.21 && hold === 5 ? GRAB : 0, 1.6, 330, 1, tape.at)
    if (g.hud.metres > 131 && g.hud.air > 0) {
      const m = g.motion()
      seen = true
      frames.push({
        t: g.hud.air,
        pose: read(),
        twist: m[M.twist],
        amount: m[M.grab],
        pos: [m[M.x], m[M.y], m[M.z], m[M.com_x], m[M.com_y], m[M.com_z]],
        yaw: m[M.yaw_l],
        waist: m[M.waist],
        sweep: m[M.sweep],
      })
    } else if (seen) {
      for (const [e, , b] of g.events) if (e === E.trick) name = b
      break
    }
  }
  expect(g.hud.mode).toBe(RIDING)
  expect(g.hud.skid).toBe(0)
  expect(tape.moves).toBeNull()
  expect(name).toBe(hold)
  expect(frames.length).toBeGreaterThan(hz * 1.35)
  return frames
}
for (const [hold, name] of [
  [0, 'a shifty'],
  [1, 'an Indy'],
  [5, 'a Japan'],
] as const) {
  test('the free arms oppose the board in ' + name + ' and follow a quick reversal', () => {
    for (const hz of [30, 120]) {
      const line = trace(0, hold, hz)
      for (const turn of [-1, 1]) {
        const attempt = trace(turn, hold, hz)
        expect(attempt.length).toBe(line.length)
        let residual = 0,
          offset = 0,
          posed = 0
        for (const [i, p] of attempt.entries()) {
          // The first three fields are the path. The rest are the centre
          // measured from the bones. Allow for moving the origin in float32.
          const ref = line[i]
          expect(p.pos.slice(0, 3)).toEqual(ref.pos.slice(0, 3))
          offset = Math.max(offset, ...p.pos.slice(3).map((v, k) => Math.abs(v - ref.pos[k + 3])))
          expect(p.yaw).toBe(0)
          const arms = 0.015 * (2 - p.amount)
          const chest = p.twist - p.waist
          residual = Math.max(residual, Math.abs(0.039 * p.twist + (0.071 - arms) * chest + arms * (chest + p.sweep)))
          if (!hold) {
            // The slow return of the wrists can look right on the way in
            // and wrong on the way out. Check the moving silhouette too.
            const [b, c, w] = p.pose.map((v, k) => relative(v, ref.pose[k]))
            posed = Math.max(posed, Math.abs(0.039 * b + 0.041 * c + 0.03 * w) / 0.11)
          }
        }
        expect(residual).toBeLessThan(1e-7)
        expect(offset).toBeLessThan(0.0001)
        // An error of 0.1 rad moves the far end of this board about one wrist width.
        expect(posed).toBeLessThan(0.1)
        expect(Math.abs(attempt.at(-1)!.twist)).toBeLessThan(0.002)
        for (const t of [0.72, 1.055]) {
          const i = attempt.findIndex((p) => p.t >= t)
          const sign = t < 0.84 ? turn : -turn
          const [board, chest, hands, front, back] = attempt[i].pose.map((v, k) => sign * relative(v, line[i].pose[k]))
          if (!hold) {
            expect(board).toBeGreaterThan(0.5)
            expect(chest).toBeLessThan(0)
            expect(hands).toBeLessThan(chest)
          } else {
            // With the grasping hand pinned, only a small turn is possible.
            expect(board).toBeGreaterThan(0)
            expect(board).toBeLessThan(0.15)
            expect(hold === 5 ? back : front).toBeLessThan(-0.16)
          }
        }
      }
    }
  })
}
