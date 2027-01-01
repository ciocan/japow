// Diagnostic steering sweeps. The real on-wire recordings have a separate parity check.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { load, PRACTICE, RUN, U, type Game } from '../../src/engine/module'
import { boardAt, clamp, start } from '../../tests/ride'

const [baseline] = Bun.argv.slice(2)
const before = await load(await Bun.file(baseline).arrayBuffer())
const after = await load(await Bun.file('src/engine/japow.wasm').arrayBuffer())
const specimens = [
  ...[30, 262].flatMap((m) =>
    [0.5, 0.65, 0.75, 0.8, 0.85, 0.9, 1].map((turn) => ({
      series: 'surface',
      seed: 4242,
      m,
      hz: 60,
      turn,
      hold: 57,
      exit: 58,
    })),
  ),
  ...[4242, 125, 1337, 987, 256].flatMap((seed) =>
    [0.85, 1].flatMap((turn) =>
      [36, 60, 90, 114].map((hold) => ({ series: 'duration', seed, m: 30, hz: 120, turn, hold, exit: 50 })),
    ),
  ),
]
const data = [
  [
    'series',
    'seed',
    'start_after_m',
    'sample_hz',
    'steering_fraction',
    'hold_samples',
    'hold_s',
    'groom_at_sample51_or_duration_series_min',
    'laid_at_hold_end',
    'count_laid_over_0.70_in_hold',
    'samples_to_negative_lean',
    'ms_to_negative_lean',
    'pelvis_above_board_at_hold_end_m',
    'pelvis_above_board_at_first_negative_lean_m',
    'any_skid_fall_or_air',
  ].join(','),
]
const trace = [
  'trial,step,steer,speed,lean,laid,reference_hip,candidate_hip,reference_neck,candidate_neck,reference_elbow_width,candidate_elbow_width',
]
const recipes = []
let largest = 0

function sample(game: Game) {
  const view = game.uni
  // In game/rider.blood the joint coordinates are expressed in the model's rest pose.
  const at = (bone: number, x: number, y: number, z: number) =>
    [0, 4, 8].map((row) => {
      const f = U.rider + bone * 12 + row
      return view[f] * x + view[f + 1] * y + view[f + 2] * z + view[f + 3]
    })
  const deck = at(16, 0, 0, 0)
  const hip = at(0, 0, 0.893, 0)[1] - deck[1]
  const neck = at(2, 0, 1.44, -0.01)[1] - deck[1]
  const front = at(4, 0.401, 1.131, 0.015),
    back = at(6, -0.401, 1.131, 0.015)
  const span = Math.hypot(...front.map((v, k) => v - back[k]))
  assert([hip, neck, span].every(Number.isFinite))
  return [hip, neck, span]
}

for (const [id, trial] of specimens.entries()) {
  const { series, seed, m, hz, turn, hold, exit } = trial
  const dt = 1 / hz
  const input: number[] = []
  function step(game: Game, steer: number) {
    game.build(3)
    game.build(3)
    game.frame(dt, steer, 0, 0, 1.6, 330, 1)
  }
  for (const game of [before, after]) {
    start(game, seed, RUN + PRACTICE)
    game.frame(dt, 0, 0, 0, 1.6, 330, 1)
  }
  // Choose the approach on the frozen original only. Copy the very same samples to the candidate.
  while (!(before.hud.metres > m && before.hud.air === 0 && before.hud.tumble <= 0)) {
    assert(input.length < hz * 50, 'Approach never arrived in trial ' + id)
    const s = clamp(before.aim(13, true) * 3.2)
    input.push(s)
    step(before, s)
  }
  for (const s of input) step(after, s)
  const frames = []
  for (let i = 0; i < hold + exit; i++) {
    const s = i < hold ? turn : -turn
    input.push(s)
    step(before, s)
    step(after, s)
    for (const key of [
      'speed',
      'lean',
      'laid',
      'wear',
      'groom',
      'air',
      'skid',
      'tumble',
      'score',
      'dir',
      'metres',
    ] as const) {
      assert(Number.isFinite(before.hud[key]))
      assert.equal(
        after.hud[key],
        before.hud[key],
        'Unexpected ' + key + ' change in trial ' + id + ' step ' + i,
      )
    }
    assert.deepEqual(boardAt(after), boardAt(before), 'Board path changed')
    const a = sample(before),
      b = sample(after)
    largest = Math.max(largest, Math.abs(a[0] - b[0]))
    const h = before.hud
    frames.push({
      lean: h.lean,
      laid: h.laid,
      groom: h.groom,
      hip: a[0],
      issue: !!(h.tumble || h.air || h.skid),
    })
    trace.push([id, i, s, h.speed, h.lean, h.laid, a[0], b[0], a[1], b[1], a[2], b[2]].join(','))
  }
  const last = frames[hold - 1],
    reverse = frames.slice(hold).findIndex((f) => f.lean < 0) + 1
  assert(reverse > 0, 'Missing edge change in trial ' + id)
  const groom = series === 'surface' ? frames[50].groom : Math.min(...frames.map((x) => x.groom))
  const issue = frames.some((x) => x.issue)
  assert(!issue, 'Unexpected skid, fall or airtime in trial ' + id)
  data.push(
    [
      series,
      seed,
      m,
      hz,
      turn,
      hold,
      hold / hz,
      groom.toFixed(2),
      last.laid.toFixed(2),
      frames.slice(0, hold).filter((x) => x.laid > 0.7).length,
      reverse,
      ((reverse / hz) * 1000).toFixed(2).replace(/0$/, ''),
      last.hip.toFixed(2),
      frames[hold + reverse - 1].hip.toFixed(2),
      issue,
    ].join(','),
  )
  recipes.push({ ...trial, input })
}
assert.equal(recipes.length, 54)
writeFileSync('tools/shots/turn-reference.csv', data.join('\n') + '\n')
writeFileSync('tools/shots/turn-trace.csv', trace.join('\n') + '\n')
writeFileSync('tools/shots/turn-inputs.json', JSON.stringify(recipes) + '\n')
console.log(
  '54 paired turns, ' +
    (trace.length - 1) +
    ' matched motion samples. Largest pelvis height change in metres = ' +
    largest,
)
