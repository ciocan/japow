import { expect, test } from 'bun:test'
import { FORWARD_STANCE, PRACTICE, RIDER_FLOATS, RIGHT_FOOT, RUN, TRAINING, U } from '../src/engine/module'
import { skin } from '../tools/browser/skin'
import { loadGame, start } from './ride'

const g = await loadGame()
const { v, ix } = g.body(0)

// Cut a loop through the triangles where both bones carry half of the sleeve.
function section(arm: number) {
  type Cut = [a: number, b: number, t: number]
  const segments: [Cut, Cut][] = []
  for (let i = 0; i < ix.length; i += 3) {
    if (v[ix[i] * RIDER_FLOATS + 10] !== arm) continue
    const ends: Cut[] = []
    for (let j = 0; j < 3; j++) {
      const a = ix[i + j] * RIDER_FLOATS,
        b = ix[i + ((j + 1) % 3)] * RIDER_FLOATS
      const u = v[a + 14],
        w = v[b + 14]
      if (u < 0.5 !== w < 0.5) ends[Number(u < w)] = [a, b, (0.5 - u) / (w - u)]
    }
    if (ends.length) segments.push([ends[0], ends[1]])
  }
  expect(segments.length).toBeGreaterThan(30)
  // Each segment and the origin make a triangle. Add their signed areas
  // as vectors so the loop can turn in any direction.
  function area(bones?: Float32Array) {
    const point = (j: number, k: number) => (bones ? skin(bones, v, j, k * 4) : v[j + k])
    const end = ([a, b, t]: Cut) => [0, 1, 2].map((k) => point(a, k) * (1 - t) + point(b, k) * t)
    let x = 0,
      y = 0,
      z = 0
    for (const [a, b] of segments) {
      const p = end(a),
        q = end(b)
      x += p[1] * q[2] - p[2] * q[1]
      y += p[2] * q[0] - p[0] * q[2]
      z += p[0] * q[1] - p[1] * q[0]
    }
    return Math.hypot(x, y, z) / 2
  }
  const rest = area()
  expect(rest).toBeGreaterThan(0.01)
  return (bones: Float32Array) => area(bones) / rest
}

test('the sleeves stay round through deep turns with either foot first and either stance', () => {
  const arms = [section(3), section(5)]
  let worst = 0
  for (const setup of [0, RIGHT_FOOT, FORWARD_STANCE, RIGHT_FOOT + FORWARD_STANCE])
    for (const side of [-1, 1]) {
      start(g, 4242, TRAINING + RUN + PRACTICE + setup)
      for (let i = 0; i <= 185; i++) {
        g.prepare()
        g.observe(1 / 60, i < 129 ? 0 : (side * 108) / 127, 0, 0, 0.46, 'none')
        if (i < 139) continue
        for (const area of arms) worst = Math.max(worst, Math.abs(1 - area(g.uni.subarray(U.rider))))
      }
    }
  expect(worst).toBeLessThan(0.01)
})
