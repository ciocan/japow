// A quick link brings the legs under the rider. A long arc leaves time to stand up.
import { expect, test } from 'bun:test'
import { PRACTICE, RUN, U } from '../src/engine/module'
import { clamp, loadGame, quantile, start } from './ride'

const game = await loadGame()

// Transform a rest joint with the same three rows the skin uses.
function joint(bone: number, x: number, y: number, z: number) {
  const b = game.uni
  return [0, 4, 8].map((row) => {
    const i = U.rider + 12 * bone + row
    return b[i] * x + b[i + 1] * y + b[i + 2] * z + b[i + 3]
  })
}

function change(seed: number, steer: number, ticks: number) {
  start(game, seed, RUN + PRACTICE)
  const step = (s: number) => {
    game.build(3)
    game.build(3)
    game.frame(1 / 120, s, 0, 0, 1.6, 330, 1)
  }
  game.frame(1 / 120, 0, 0, 0, 1.6, 330, 1)
  for (let i = 0; i < 6000 && !(game.hud.metres > 30 && !game.hud.air && game.hud.tumble <= 0); i++) {
    step(clamp(game.aim(13, true) * 3.2))
  }
  expect(game.hud.metres).toBeGreaterThan(30)
  // The approach can arrive with an edge already loaded. Start both holds from flat.
  for (let i = 0; i < 120 && Math.abs(game.hud.lean) > 0.05; i++) step(0)
  expect(Math.abs(game.hud.lean)).toBeLessThanOrEqual(0.05)
  for (let i = 0; i < ticks; i++) step(steer)
  expect(game.hud.lean * Math.sign(steer)).toBeGreaterThan(0.5)
  let after = 0
  while (after < 60 && game.hud.lean * steer >= 0) {
    step(-steer)
    after++
  }
  expect(after).toBeLessThan(60)
  expect(game.hud.air + game.hud.skid + game.hud.tumble).toBe(0)
  const deck = joint(16, 0, 0, 0)
  const front = joint(4, 0.401, 1.131, 0.015)
  const rear = joint(6, -0.401, 1.131, 0.015)
  return {
    hip: joint(0, 0, 0.893, 0)[1] - deck[1],
    neck: joint(2, 0, 1.44, -0.01)[1] - deck[1],
    elbows: Math.hypot(...front.map((v, k) => v - rear[k])),
    after,
  }
}

const median = (rows: ReturnType<typeof change>[], key: keyof ReturnType<typeof change>) =>
  quantile(rows.map((sample) => sample[key]))

for (const direction of [1, -1]) {
  const edge = direction > 0 ? 'toe' : 'heel'
  test(`releasing the ${edge} edge keeps a short link lower than a long one`, () => {
    const quick = [],
      long = []
    for (const seed of [4242, 125, 1337, 987, 256]) {
      for (const amount of [0.85, 1]) {
        quick.push(change(seed, direction * amount, 36))
        long.push(change(seed, direction * amount, 114))
      }
    }
    const compact = median(quick, 'hip'),
      tall = median(long, 'hip')
    const width = median(quick, 'elbows')
    console.log(
      `${edge} release in cm, hips ${Math.round(compact * 100)} short and ${Math.round(tall * 100)} long, elbows ${Math.round(width * 100)} apart`,
    )
    // Four centimetres read as about five pixels on a 220 px rider.
    expect(tall - compact).toBeGreaterThan(0.04)
    expect(median(long, 'neck') - median(quick, 'neck')).toBeGreaterThan(0.03)
    expect(compact).toBeGreaterThan(0.48)
    // The elbows clear the 37 cm shoulders, including the bulk of both sleeves.
    expect(width).toBeGreaterThan(0.46)
  })
}
