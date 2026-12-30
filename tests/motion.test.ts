// Practice is local. The scoreboard only gets an ordinary run, including after a retry.
import { expect, test } from 'bun:test'
import {
  BANK_LINE,
  DIRECTIONAL_FLEX,
  FORWARD_STANCE,
  POWDER_NOSE,
  RAIL_LINE,
  RIGHT_FOOT,
  SET_BACK,
  TAPERED_TAIL,
  JUMP,
  M,
  MOTION,
  OVER,
  PRACTICE,
  RIDING,
  RUN,
  TRAINING,
} from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { loadGame, start } from './ride'

const game = await loadGame()
const tape = new Recorder(game)
const seed = 4242

function frame(i: number, steer = 0, flags = 0) {
  game.build(3)
  game.build(3)
  game.frame(i % 3 === 0 ? 1 / 75 : 1 / 60, steer, 0, flags, 1.6, 330, 1, tape.at)
}

test('a practice run cannot become a leaderboard recording on the way in or out', () => {
  tape.reset()
  start(game, seed, RUN + RIDING)
  frame(0)
  expect(tape.moves?.length).toBe(4)
  // Even if a caller reuses the recorder without resetting it, discard the whole run.
  start(game, seed, TRAINING + RUN + RIDING)
  for (let i = 0; i < 1800; i++) {
    frame(i)
    if (i === 0) expect(tape.moves).toBeNull()
    if (game.hud.mode === OVER && game.hud.clock > 0.75) break
  }
  expect(game.hud.mode).toBe(OVER)
  expect(game.hud.how).toBeGreaterThan(0)
  expect(tape.moves).toBeNull()
  tape.reset()
  start(game, seed, TRAINING + RUN + PRACTICE)
  frame(0)
  expect(tape.moves).toBeNull()
  start(game, seed, RUN + RIDING)
  tape.reset()
  for (let i = 0; i < 1800; i++) {
    frame(i)
    if (game.hud.mode === OVER && game.hud.clock > 0.75) break
  }
  const { mode, score, how } = game.hud
  expect(mode).toBe(OVER)
  const moves = tape.moves
  if (!moves) throw Error('Missing ranked recording')
  expect(game.replay(seed, RUN + RIDING, moves)).toMatchObject({ ended: true, frames: moves.length / 4, score, how })
  // Give the same valid recording to the local path immediately afterwards. No stale score.
  for (const flag of [
    TRAINING,
    BANK_LINE,
    RAIL_LINE,
    FORWARD_STANCE,
    RIGHT_FOOT,
    POWDER_NOSE,
    TAPERED_TAIL,
    SET_BACK,
    DIRECTIONAL_FLEX,
  ])
    expect(game.replay(seed, flag + RUN + RIDING, moves)).toEqual({
      ended: false,
      frames: 0,
      score: 0,
      how: 0,
      flock: 0,
      metres: 0,
    })
})

test('the force readout agrees with the rider and leaves the next frame alone', () => {
  expect(new Set(Object.values(M)).size).toBe(MOTION)
  start(game, seed, RUN + PRACTICE)
  tape.reset()
  const points: { h: typeof game.hud; events: typeof game.events }[] = []
  for (let i = 0; i < 300; i++) {
    frame(i, 0.54 * Math.sin(i / 34), i === 55 ? JUMP : 0)
    const p = game.motion(),
      h = game.hud
    expect(p.every(Number.isFinite)).toBe(true)
    expect(Math.hypot(p[M.nx], p[M.ny], p[M.nz])).toBeCloseTo(1, 5)
    expect(Math.hypot(p[M.vx], p[M.vz])).toBeCloseTo(h.speed, 4)
    expect(p[M.kinetic]).toBeCloseTo(0.5 * p[M.speed] ** 2, 3)
    expect(p[M.potential]).toBeCloseTo(9.81 * p[M.y], 3)
    expect(p[M.terrain]).toBe(h.ground)
    expect(p[M.air]).toBe(h.air)
    points.push({ h, events: game.events })
  }
  expect(points.some((p) => p.h.air > 0)).toBe(true)
  start(game, seed, RUN + PRACTICE)
  tape.reset()
  for (let i = 0; i < points.length; i++) {
    frame(i, 0.54 * Math.sin(i / 34), i === 55 ? JUMP : 0)
    expect({ h: game.hud, events: game.events }).toEqual(points[i])
  }
})
