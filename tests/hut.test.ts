// The corner of the fenced lane can be less than a metre from
// the hut. A map start needs room for a board on both sides.
import { expect, test } from 'bun:test'
import { U, RIDER_BONES } from '../src/engine/layout.gen'
import { platform } from '../src/engine/resort'
import { liftAxes, mountain, rusutsu } from './hill'

const hirafu = await mountain('hirafu')
for (const { resort, made, ride: g } of [rusutsu, hirafu]) {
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

// A phone has little room between the helmet and either edge
// when the lens has had to draw in beside a building.
function atEdge(g: typeof rusutsu.ride, dressed: Float32Array) {
  const u = g.uni
  dressed.set(u.subarray(U.rider, U.rider + dressed.length))
  if (g.onFoot) g.onBench(dressed)
  let edge = 0
  for (const [bone, x, y, z] of [
    [16, 0.81, 0, 0],
    [16, -0.81, 0, 0],
    [2, 0, 1.708, -0.01],
  ]) {
    const p = [0, 4, 8].map((row) => {
      const i = bone * 12 + row
      return dressed[i] * x + dressed[i + 1] * y + dressed[i + 2] * z + dressed[i + 3]
    })
    const axis = (i: number) => p.reduce((t, v, k) => t + v * u[U.view + 4 * k + i], u[U.view + 12 + i])
    const depth = axis(3)
    if (depth <= 0) throw Error('The board or helmet passed the camera')
    edge = Math.max(edge, Math.abs(axis(0) / depth))
  }
  return edge
}

// Approach the Across pair from the other queue. The rider
// enters sideways. The view has to follow almost half a turn.
for (const hz of [30, 60, 120]) {
  test.skipIf(!rusutsu.made)('keep both tips in view turning into Across No.2 at ' + hz + ' Hz', () => {
    const { ride: g, resort } = rusutsu
    const l = resort.lifts[11],
      { at } = liftAxes(l, 0),
      [a, b] = platform(l, 0).hut
    g.startHill(...at(a + 3.35, b, Math.PI * 0.5 + 3.1))
    g.setLifts(0, true)
    const dressed = new Float32Array(RIDER_BONES * 12)
    let edge = 0,
      steps = 0
    for (let j = 0; j < hz * 9; j++) {
      g.fillHill()
      const steer = j * 60 >= hz * 58 && j * 60 < hz * 125 ? 0.66 : 0
      g.frame(1 / hz, steer, 0, 0, 390 / 844, 300, 1)
      if (g.onFoot) steps++
      edge = Math.max(edge, atEdge(g, dressed))
    }
    expect(steps).toBeGreaterThan(hz)
    expect(edge).toBeLessThan(0.86)
  })
}

test.skipIf(!hirafu.made)('keep the helmet clear of the edge in a fall near King Holiday', () => {
  const { ride: g, resort } = hirafu
  const l = resort.lifts[1],
    { at } = liftAxes(l, 0),
    [a, b] = platform(l, 0).hut
  g.startHill(...at(a - 3.35, b, (Math.PI * 5) / 6 - 0.038))
  g.setLifts(0, true)
  const dressed = new Float32Array(RIDER_BONES * 12)
  let edge = 0,
    fall = false
  for (let i = 0; i < 600; i++) {
    g.fillHill()
    g.frame(1 / 60, i < 58 || i > 124 ? 0 : -0.66, 0, 0, 390 / 844, 300, 1)
    if (g.hud.tumble > 0) fall = true
    edge = Math.max(edge, atEdge(g, dressed))
  }
  expect(fall).toBe(true)
  expect(edge).toBeLessThan(0.86)
})
