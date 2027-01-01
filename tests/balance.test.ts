// Reconstruct the mass point independently from the matrices sent to WebGL.
import { expect, test } from 'bun:test'
import { BACK, FRONT, JUMP, M, RIDING, RUN, SPIN_RIGHT, TRAINING, U } from '../src/engine/module'
import { clamp, loadGame, start } from './ride'

const game = await loadGame()
function sample() {
  const u = game.uni
  function pose(b: number, x: number, y: number, z: number) {
    return [0, 1, 2].map((k) => {
      const at = U.rider + b * 12 + k * 4
      return u[U.org + k] + x * u[at] + y * u[at + 1] + z * u[at + 2] + u[at + 3]
    })
  }
  const deck = pose(16, 0, 0, 0)
  const c = deck.map((x) => 0.06 * x)
  function add(w: number, p: number[]) {
    for (let i = 0; i < 3; i++) c[i] += w * p[i]
  }
  add(0.2, pose(0, 0, 0.893, 0))
  add(0.28, pose(1, 0, 1.105, 0))
  add(0.08, pose(2, 0, 1.55, -0.01))
  for (const s of [1, -1]) {
    const back = 1 - s
    add(0.045, pose(7 + back, 0.09 * s, 0.843, 0))
    add(0.07, pose(8 + back, 0.2419 * s, 0.4842, 0.1571))
    add(0.025, pose(8 + back, 0.26 * s, 0.133, -0.02))
    add(0.0135, pose(3 + back, 0.185 * s, 1.338, 0))
    add(0.025, pose(4 + back, 0.401 * s, 1.131, 0.015))
    add(0.0115, pose(4 + back, 0.532 * s, 0.974, 0.178))
  }
  const p = game.motion()
  const origin = [p[M.x], p[M.y], p[M.z]]
  const rel = c.map((x, k) => x - origin[k])
  const base = deck.map((x, k) => x - origin[k])
  const centre = [p[M.com_x], p[M.com_y], p[M.com_z]]
  const board = [p[M.deck_x], p[M.deck_y], p[M.deck_z]]
  return { rel, base, air: p[M.air], massError: gap(c, centre), boardError: gap(board, deck) }
}

function gap(u: number[], v: number[]) {
  return Math.hypot(...u.map((x, k) => x - v[k]))
}

for (const [name, flag, lip] of [
  ['neutral', 0, false],
  ['switch', SPIN_RIGHT, false],
  ['grab', 0, false],
  ['short', BACK, false],
  ['coast', 0, true],
  ['back', BACK, true],
  ['forward', FRONT, true],
] as const) {
  test('the board moves around the centre of mass in the air, ' + name, () => {
    // At more than 15 m/s the game can take two steps between 120 Hz pictures.
    // Read every step across takeoff so the last pose is the one still in contact.
    const rate = lip ? 240 : 120,
      step = 1 / rate
    start(game, 4242, TRAINING + RUN + RIDING)
    let last: ReturnType<typeof sample> | undefined
    let at: number[] = []
    let agreement = 0,
      err = 0,
      steps = 0,
      deck = 0,
      touch = 0
    for (let i = 0; i < rate * 13; i++) {
      game.build(3)
      game.build(3)
      const hold = name === 'grab' && steps > 0 ? 1 : 0
      const input = lip && i > 0 ? clamp(game.aim(13, true) * 3.2) : 0
      const flags = lip ? (i === 2406 ? flag : 0) : i === 344 ? JUMP | flag : 0
      game.frame(step, input, hold, flags, 1.6, 330, 1)
      if (i < (lip ? 2200 : 320)) continue
      const p = sample()
      agreement = Math.max(agreement, p.massError, p.boardError)
      if (p.air > 0 && last) {
        if (!steps) at = last.rel
        err = Math.max(err, gap(at, p.rel))
        deck = Math.max(deck, gap(p.base, last.base))
        steps++
      } else if (steps > 0 && last) {
        touch = gap(p.base, last.base)
        break
      }
      last = p
    }
    expect(steps).toBeGreaterThan(30)
    expect(agreement).toBeLessThan(0.001)
    expect(err).toBeLessThan(0.001)
    expect(deck).toBeLessThan(0.14)
    expect(touch).toBeLessThan(0.14)
  })
}
