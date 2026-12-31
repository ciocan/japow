// Measure the cut before the pose and the wind move the cloth.
import { expect, test } from 'bun:test'
import { U, RUN, PRACTICE, TRAINING, CONTACT, RIGHT_FOOT, FORWARD_STANCE, RIDER_FLOATS } from '../src/engine/module'
import { loadGame, start } from './ride'

const game = await loadGame()
const { v } = game.body(0)
function span(piece: number, side: number, height: number, from: number, to: number) {
  let inside = Infinity,
    outside = -Infinity,
    front = -Infinity,
    back = Infinity
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    const x = v[i] * side,
      y = v[i + 1],
      z = v[i + 2]
    if (v[i + 6] !== piece || x < from || x > to || Math.abs(y - height) > 0.014) continue
    inside = Math.min(inside, x)
    outside = Math.max(outside, x)
    front = Math.max(front, z)
    back = Math.min(back, z)
  }
  expect(Number.isFinite(outside)).toBe(true)
  return { inside, outside, wide: outside - inside, deep: front - back }
}

test('the jacket hangs straight past the waist and drops over each shoulder', () => {
  for (const side of [-1, 1]) {
    const waist = span(0, side, 1.01, 0, 0.26)
    const hem = span(0, side, 0.781, 0, 0.26)
    const sleeve = span(0, side, 1.11, 0.295, 0.62)
    const shoulder = span(0, side, 1.315, 0.22, 0.46)
    expect(waist.outside).toBeGreaterThan(0.215)
    expect(waist.deep).toBeGreaterThan(0.315)
    expect(hem.outside).toBeGreaterThan(0.219)
    expect(Math.abs(hem.outside - waist.outside)).toBeLessThan(0.028)
    expect(shoulder.outside).toBeGreaterThan(0.35)
    expect(sleeve.deep).toBeGreaterThan(0.24)
    expect(waist.outside).toBeLessThan(sleeve.inside - 0.023)
  }
})
test('both legs drape from the cargo pocket over the boots with room between the knees', () => {
  for (const side of [-1, 1]) {
    const pocket = span(1, side, 0.63, 0, 0.45)
    const knee = span(1, side, 0.48, 0, 0.45)
    const shin = span(1, side, 0.32, 0, 0.45)
    const stack = span(1, side, 0.19, 0, 0.45)
    const opening = span(1, side, 0.109, 0, 0.45)
    expect(pocket.wide).toBeGreaterThan(0.266)
    expect(pocket.deep).toBeGreaterThan(0.244)
    expect(knee.wide).toBeGreaterThan(0.235)
    expect(knee.inside).toBeGreaterThan(0.073)
    expect(shin.wide).toBeGreaterThan(0.24)
    expect(stack.wide).toBeGreaterThan(0.258)
    expect(stack.deep).toBeGreaterThan(0.25)
    expect(opening.wide).toBeGreaterThan(0.218)
    expect(stack.wide - opening.wide).toBeGreaterThan(0.01)
    expect(stack.outside).toBeLessThan(0.425)
  }
})

function pose(bone: number, x: number, y: number, z: number) {
  return [0, 4, 8].map((row) => {
    const i = U.rider + 12 * bone + row,
      m = game.uni
    return x * m[i] + y * m[i + 1] + z * m[i + 2] + m[i + 3]
  })
}
// The tips can pass inside the cargo pocket even when the wrist clears it.
function gloveClearance() {
  const legs = [1, -1].map((s) => {
    const bone = s > 0 ? 8 : 10
    return [
      pose(bone - 1, 0.09 * s, 0.843, 0),
      pose(bone, 0.2419 * s, 0.4842, 0.1571),
      pose(bone, 0.26 * s, 0.133, -0.02),
    ]
  })
  let min = Infinity
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    // Only the palm and fingers are fully weighted to the hand.
    if (v[i + 6] !== 3 || v[i + 13] !== 1) continue
    const [x, y, z] = pose(v[i + 10], v[i], v[i + 1], v[i + 2])
    for (const leg of legs)
      for (let k = 0; k < 2; k++) {
        const [a, b, c] = leg[k],
          u = leg[k + 1]
        const dx = u[0] - a,
          dy = u[1] - b,
          dz = u[2] - c
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy + (z - c) * dz) / (dx * dx + dy * dy + dz * dz)))
        const d = (x - a - t * dx) ** 2 + (y - b - t * dy) ** 2 + (z - c - t * dz) ** 2
        min = Math.min(min, d)
      }
  }
  return Math.sqrt(min)
}
for (const mode of [
  0,
  CONTACT,
  TRAINING + RIGHT_FOOT,
  TRAINING + FORWARD_STANCE,
  TRAINING + FORWARD_STANCE + RIGHT_FOOT,
]) {
  test('both gloves stay clear of the cargo pockets at the deepest part of a turn ' + mode, () => {
    let closest = Infinity
    for (const s of [-1, 1]) {
      start(game, 4242, RUN + PRACTICE + mode)
      for (let i = 0; i <= 185; i++) {
        game.build(3)
        game.build(3)
        game.frame(1 / 60, i < 129 ? 0 : (s * 108) / 127, 0, 0, 0.46, 330, 1)
        if (i >= 157 && i % 4 === 1) closest = Math.min(closest, gloveClearance())
      }
    }
    // Leave the radius of a trouser leg on either side of the bone.
    expect(closest).toBeGreaterThan(0.13)
  })
}
