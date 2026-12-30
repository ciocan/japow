// The same mountain, input and board must give the same run in Practice and on the leaderboard.
// A new round of the leaderboard needs matching scores even when a wrist or a boot decides the points.
import { expect, test } from 'bun:test'
import {
  BACK,
  BANK_LINE,
  CONTACT,
  FORWARD_STANCE,
  FRONT,
  GRAB,
  JUMP,
  OVER,
  RAIL_LINE,
  RIDING,
  RIGHT_FOOT,
  RUN,
  SPIN_LEFT,
  SPIN_RIGHT,
  TRAINING,
} from '../src/engine/module'
import { pack, Recorder, unpack } from '../src/engine/recording'
import { dailySeed } from '../src/engine/records'
import { clamp, dice, loadGame, start } from './ride'

const page = await loadGame(),
  other = await loadGame(),
  server = await loadGame()
const tape = new Recorder(page),
  local = new Recorder(other)
const ranked = RIDING + RUN + CONTACT

test('only the stock ride can reach this leaderboard', () => {
  const move = new Uint8Array([166, 0, 0, 0])
  for (const extra of [TRAINING, BANK_LINE, RAIL_LINE, RIGHT_FOOT, FORWARD_STANCE])
    expect(server.replay(4242, ranked + extra, move).frames).toBe(0)
  expect(server.replay(4242, ranked, move).frames).toBe(1)
})

function ride(seed: number, hz: number, kind: number) {
  const rand = dice(seed + hz * 31),
    takeoff = [0, SPIN_LEFT, SPIN_RIGHT, BACK, FRONT][kind % 5]
  start(page, seed, ranked)
  start(other, seed, RIDING + RUN + TRAINING)
  tape.reset()
  local.reset()
  let moves = 0
  for (let i = 0; i < hz * 80; i++) {
    const h = page.hud
    const dt = (1 + 0.05 * (rand() - 0.5) + (rand() < 0.01 ? 1 : 0)) / hz
    const t = i / hz
    const turn = t > 12 ? 1 : clamp(page.aim(h.speed * 0.7, true) * 3 + (0.5 - rand()) * 0.04)
    const phase = t % 3
    const press = phase > 0.24 && phase < 0.66 ? (kind % 2 ? 2 : 3) : 0
    const flags =
      i % Math.round(hz * 3) === Math.round(hz * 0.65) ? JUMP | takeoff : h.air > 0 && kind % 3 === 0 ? GRAB : 0
    const hold = h.air > 0 ? 1 : press
    page.prepare()
    other.prepare()
    page.frame(dt, turn, hold, flags, 0.46, 185, 0.45, tape.at)
    other.frame(dt, turn, hold, flags, 2.1, 330, 1, local.at)
    moves++
    const a = page.hud,
      b = other.hud
    if (
      a.x !== b.x ||
      a.z !== b.z ||
      a.speed !== b.speed ||
      a.air !== b.air ||
      a.score !== b.score ||
      a.mode !== b.mode
    )
      throw Error('different rides at ' + [seed, hz, kind, i].join('/'))
    if (a.mode === OVER && a.clock > 0.75) break
  }
  expect(other.hud.mode).toBe(OVER)
  expect(local.moves).toBeNull()
  const bytes = tape.moves!
  expect(bytes.length).toBe(4 * moves)
  const { score, metres, how, best } = page.hud
  return { seed, bytes, end: { ended: true, frames: moves, score, metres, how, flock: best } }
}

for (const hz of [30, 60, 90, 120])
  test('record presses, spins, grabs and flips at ' + hz + ' Hz', async () => {
    const runs = Array.from({ length: 5 }, (_, i) =>
      ride(i % 2 === 0 ? 4242 + i : dailySeed(page, '2026-12-2' + i), hz, i),
    )
    const packed = await Promise.all(runs.map(({ bytes }) => pack(page, bytes)))
    const inputs = await Promise.all(packed.map((data) => unpack(server, data)))
    for (const [i, { seed, end }] of runs.entries()) {
      expect(server.replay(seed, ranked, inputs[i])).toEqual(end)
      // The judge may still have the previous season in memory.
      server.replay(seed, RUN + RIDING, inputs[i].subarray(0, 40))
      expect(server.replay(seed, ranked, inputs[i])).toEqual(end)
    }
    console.log(
      hz,
      'Hz,',
      runs.reduce((sum, r) => sum + r.end.frames, 0),
      'matching frames',
    )
  })
