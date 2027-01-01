// The boots must stay between the knees and the board even if the whole rider turns upside down.
import { expect, test } from 'bun:test'
import {
  BACK,
  FRONT,
  CONTACT,
  FORWARD_STANCE,
  JUMP,
  SPIN_LEFT,
  M,
  LAB,
  PRACTICE,
  RIDING,
  RIGHT_FOOT,
  RUN,
  TRAINING,
  U,
} from '../src/engine/module'
import { clamp, loadGame, start } from './ride'

const game = await loadGame()

function axis(bone: number, col: number) {
  return [0, 4, 8].map((row) => game.uni[U.rider + 12 * bone + row + col])
}

function at(bone: number, x: number, y: number, z: number) {
  return [0, 4, 8].map((row) => {
    const b = U.rider + 12 * bone + row
    return game.uni[b] * x + game.uni[b + 1] * y + game.uni[b + 2] * z + game.uni[b + 3]
  })
}

const from = (a: number[], b: number[]) => a.map((v, i) => v - b[i])
const along = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0)

function step(hz: number, steer: number, action: number) {
  game.build(3)
  game.build(3)
  game.frame(1 / hz, steer, 0, action, 1.6, 330, 1)
}

// Distance to the slope along the snow normal, in metres.
function boardHeight() {
  const m = game.motion()
  const deck = at(16, 0, 0, 0).map((v, j) => v + game.uni[U.org + j])
  const offset = from(deck, [m[M.x], m[M.terrain], m[M.z]])
  return along(offset, [m[M.nx], m[M.ny], m[M.nz]])
}

for (const [name, hz, mode, flip] of [
  ['short flip', 120, TRAINING + PRACTICE + RUN, true],
  ['toe edge wash', 120, TRAINING + PRACTICE + LAB, false],
  ['right foot forward', 60, TRAINING + PRACTICE + RUN + RIGHT_FOOT, true],
  ['both boots forward', 60, TRAINING + PRACTICE + LAB + FORWARD_STANCE, false],
  ['scored run', 60, CONTACT + RIDING + RUN, true],
] as const) {
  test('both knees stay above the boots during a fall, ' + name, () => {
    start(game, 4242, mode)
    let falling = 0,
      rising = 0,
      shin = 1,
      seat = 1,
      back = 1,
      head = 2,
      thigh = 1
    for (let i = 0; i < 16 * hz; i++) {
      step(hz, !flip && i > 10 * hz ? 1 : 0, flip && i === (344 * hz) / 120 ? BACK | JUMP : 0)
      if (game.hud.tumble > 0) falling++
      else if (falling > 0) rising++
      else if (flip || game.hud.loose <= 0) continue
      const up = axis(16, 1),
        ahead = axis(0, 2),
        hips = axis(0, 1)
      for (const side of [1, -1]) {
        const leg = side > 0 ? 8 : 10
        const ankle = at(leg, 0.26 * side, 0.133, -0.02)
        const knee = at(leg, 0.2419 * side, 0.4842, 0.1571)
        const hip = at(leg - 1, 0.09 * side, 0.843, 0)
        shin = Math.min(shin, along(from(knee, ankle), up))
        seat = Math.min(seat, along(from(hip, ankle), up))
        back = Math.min(back, along(from(knee, hip), ahead))
        thigh = Math.min(thigh, along(from(hip, knee), hips))
        head = Math.min(head, Math.hypot(...from(at(2, 0, 1.55, -0.01), ankle)))
      }
      if (rising >= hz || falling > 3 * hz) break
    }
    expect(falling).toBeGreaterThan(hz)
    if (mode !== CONTACT + RIDING + RUN) expect(rising).toBe(hz)
    expect(shin).toBeGreaterThan(0.1)
    expect(seat).toBeGreaterThan(0.1)
    // A knee can come up to the chest or trail a little behind the hip.
    expect(back).toBeGreaterThan(-0.22)
    expect(thigh).toBeGreaterThan(-0.29)
    expect(head).toBeGreaterThan(0.32)
  })
}

for (const [seed, hz, jump] of [
  [81412, 60, 144],
  [4242, 240, 560],
] as const) {
  test('the board settles near the snow after a spinning flip at ' + hz + ' Hz', () => {
    start(game, seed, CONTACT + RIDING + RUN)
    let frames = 0,
      height = 0
    for (let i = 0; i < hz * 7.5; i++) {
      step(hz, 0, i === jump ? JUMP | SPIN_LEFT | BACK : 0)
      if (i < hz * 6.5 || game.hud.tumble <= 0) continue
      height = Math.max(height, boardHeight())
      frames++
    }
    expect(frames).toBe(hz)
    expect(height).toBeLessThan(0.6)
  })
}

for (const [seed, hz, jump, trick] of [
  [4242, 60, 144, FRONT],
  [256, 90, 258, BACK],
] as const) {
  test('the sleeves stay outside the jacket as a scored fall settles at ' + hz + ' Hz', () => {
    start(game, seed, CONTACT + RIDING + RUN)
    let frames = 0,
      room = 1
    for (let i = 0; i < jump + hz * 3; i++) {
      step(hz, 0, i === jump ? JUMP | trick : 0)
      if (i < jump + hz || game.hud.tumble <= 0) continue
      for (const side of [1, -1]) {
        const elbow = at(side > 0 ? 4 : 6, 0.401 * side, 1.131, 0.015)
        const wrist = at(side > 0 ? 14 : 15, 0.532 * side, 0.974, 0.178)
        const shoulder = at(1, 0, 1.338, -0.01)
        const hips = at(0, 0, 0.893, 0)
        const spine = from(shoulder, hips)
        for (const point of [elbow, wrist, elbow.map((v, k) => (v + wrist[k]) * 0.5)]) {
          const arm = from(point, hips)
          const t = clamp(along(arm, spine) / along(spine, spine), 0, 1)
          room = Math.min(room, Math.hypot(...arm.map((v, k) => v - t * spine[k])))
        }
      }
      frames++
    }
    expect(frames).toBe(hz * 2)
    expect(room).toBeGreaterThan(0.18)
  })
}

test('the rider does not kick back into the air after coming to rest on an edge', () => {
  start(game, 19676, LAB + RIDING + TRAINING + FORWARD_STANCE + RIGHT_FOOT)
  let frames = 0,
    height = 0,
    fastest = 0
  let before: number[] | undefined
  for (let i = 0; i < 1160; i++) {
    step(60, i > 614 ? 1 : 0, 0)
    if (i < 940 || game.hud.tumble <= 0) continue
    height = Math.max(height, boardHeight())
    const head = from(at(2, 0, 1.55, -0.01), at(16, 0, 0, 0))
    if (before) fastest = Math.max(fastest, Math.hypot(...from(head, before)) * 60)
    before = head
    frames++
  }
  expect(frames).toBe(220)
  expect(fastest).toBeLessThan(1.0)
  expect(height).toBeLessThan(0.6)
})

test('the head follows the board through a missed spinning flip without a snap', () => {
  start(game, 22731211, CONTACT + RIDING + RUN)
  let frames = 0,
    fastest = 0
  let before: number[] | undefined
  for (let i = 0; i < 420; i++) {
    step(90, 0, i === 225 ? JUMP | SPIN_LEFT | BACK : 0)
    const head = from(at(2, 0, 1.55, -0.01), at(16, 0, 0, 0))
    if (before && game.hud.tumble > 0) {
      fastest = Math.max(fastest, Math.hypot(...from(head, before)) * 90)
      frames++
    }
    before = head
  }
  expect(frames).toBeGreaterThan(90)
  // Half a shin per simulation step, the same limit as the recovery.
  expect(fastest).toBeLessThan(0.393 * 120 * 0.5)
})
