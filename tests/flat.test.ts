import { expect, test } from 'bun:test'
import { E, M, RIDING, RUN, TRAINING } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { flatMove } from './flat'
import { loadGame, start } from './ride'

const game = await loadGame()
const tape = new Recorder(game)
const rates = [30, 60, 90, 120, 144, 240]

test('a change of feet goes through flat and a short load earns no press', () => {
  for (const [name, ends] of [
    ['glance', []],
    ['transfer', [-1, 1]],
    ['nose', [-1]],
    ['tail', [1]],
  ] as const)
    for (const hz of rates) {
      start(game, 4242, RIDING + RUN + TRAINING)
      tape.reset()
      const seen: number[] = []
      let unloaded = false,
        end = 0,
        flat = false
      for (let i = 0; i < 4.2 * hz; i++) {
        const [steer, hold, flags] = flatMove(name, i, hz)
        game.build(6)
        game.frame(1 / hz, steer, hold, flags, 1.6, 330, 1, tape.at)
        const h = game.hud,
          m = game.motion()
        if (h.press > 0.95) {
          const foot = Math.sign(m[M.centre])
          if (end && foot !== end) {
            expect(flat).toBe(true)
            unloaded = true
          }
          end = foot
          flat = false
        } else if (h.press < 0.03 && Math.abs(m[M.centre]) < 0.03) flat = true
        for (const [code, half, duration, score] of game.events) {
          if (code !== E.butter) continue
          expect(Math.abs(half)).toBe(0)
          expect(Math.abs(duration)).toBeGreaterThan(0.7)
          expect(score).toBeGreaterThan(0)
          seen.push(Math.sign(duration))
        }
      }
      expect(unloaded).toBe(name === 'transfer')
      expect(seen).toEqual([...ends])
      expect(game.hud.how).toBe(0)
      expect(tape.moves).toBeNull()
    }
})

test('practice buttons cannot press the board in a normal run', () => {
  start(game, 4242, RUN + RIDING)
  for (let i = 0; i < 240; i++) {
    game.build(6)
    game.frame(1 / 60, 0, i < 120 ? 2 : 3, 0, 1.6, 330, 1)
    expect(game.hud.press).toBe(0)
    expect(game.events.some(([code]) => code === E.butter)).toBe(false)
  }
})
