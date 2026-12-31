// The corner of the fenced lane can be less than a metre from
// the hut. A map start needs room for a board on both sides.
import { expect, test } from 'bun:test'
import { U } from '../src/engine/layout.gen'
import { platform } from '../src/engine/resort'
import { liftAxes, mountain, rusutsu } from './hill'

for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  for (const l of resort.lifts) {
    if (l.way === 'back') continue
    for (const k of [0, 1]) {
      const p = platform(l, k),
        [cu, cv] = p.hut
      if (!cu) continue
      const { at, local } = liftAxes(l, k)
      test('room on both sides at the staff hut of ' + l.name + ' at end ' + k, () => {
        let room = Infinity,
          jump = 0,
          rides = 0
        const [, , half, length] = p.walls
        const gap = (x: number, z: number) =>
          Math.min(
            Math.max(p.left - x, x - p.right, p.rear - z, z - p.front),
            Math.max(Math.abs(x - cu) - half, Math.abs(z - cv) - length),
          )
        for (const [dx, dz] of [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 0.5],
          [-1, 0.5],
          [1, -0.5],
          [-1, -0.5],
        ]) {
          const u = cu + dx * 3.35,
            v = cv + dz * 3.28
          const yaw = k ? (Math.sign(cu) * Math.PI) / 2 : Math.PI
          g.startHill(...at(u, v, yaw))
          g.setLifts(0, true)
          // Let the board slide for a second, then turn.
          let x = 0,
            z = 0
          for (let j = 0; j < 125; j++) {
            g.fillHill()
            g.frame(1 / 60, j < 58 ? 0 : -0.66, 0, 0, 390 / 844, 300, 1)
            const h = g.hud
            if (g.onFoot || h.chair >= 0) break
            const [a, b] = local(h.u, -h.world)
            if (!j) {
              rides++
              if (gap(u, v) > 0.95) expect(Math.hypot(u - a, v - b)).toBeLessThan(0.01)
            } else jump = Math.max(jump, Math.hypot(x - a, z - b))
            x = a
            z = b
            room = Math.min(room, gap(a, b))
          }
        }
        expect(rides).toBe(9)
        expect(room).toBeGreaterThan(0.93)
        expect(jump).toBeLessThan(0.2)
      })
    }
  }
}

// East No.1 and the next lift share a patch of snow. Looking
// down the queue can put the camera behind the other hut.
for (const [w, h] of [
  [390, 844],
  [844, 390],
  [1440, 900],
]) {
  test.skipIf(!rusutsu.made)('keep the next hut out of the way on foot at ' + w + ' by ' + h, () => {
    const { ride: g, resort } = rusutsu
    const l = resort.lifts[8],
      { at, local } = liftAxes(l, 0),
      p = platform(l, 0),
      [a, b, half, length] = p.walls
    g.startHill(...at(a - 3.35, b, -Math.PI / 2))
    g.setLifts(0, true)
    let room = Infinity,
      feet = 0,
      step = 0
    let previous: number[] | undefined
    for (let i = 0; i < 320; i++) {
      g.fillHill()
      g.frame(1 / 60, i < 58 || i > 124 ? 0 : -0.66, 0, 0, w / h, 300, 1)
      if (g.onFoot) feet++
      const u = g.uni,
        eye = [0, 1, 2].map((k) => u[U.org + k] + u[U.eye + k])
      const [x, z] = local(eye[0], eye[2])
      room = Math.min(room, Math.max(Math.abs(x - a) - half, Math.abs(z - b) - length))
      const q = previous
      if (q) step = Math.max(step, Math.hypot(...eye.map((v, k) => v - q[k])))
      previous = eye
    }
    expect(feet).toBeGreaterThan(180)
    expect(room).toBeGreaterThan(0.36)
    expect(step).toBeLessThan(0.2)
  })
}
