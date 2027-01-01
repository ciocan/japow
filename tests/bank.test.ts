import { expect, test } from 'bun:test'
import { BANK_LINE, FALL, RUN, RIDING } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { recordBank } from './drills'
import { boardAt, loadGame, start } from './ride'

const game = await loadGame()
const tape = new Recorder(game)
test('a low line, a high line and the bypass can all reach the next gap', () => {
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    const run = (name: Parameters<typeof recordBank>[2]) => recordBank(game, tape, name, hz).summary
    const off = run('bypass'),
      low = run('low'),
      high = run('high'),
      miss = run('miss')
    for (const result of [off, low, high]) {
      expect(result).toMatchObject({ gates: 1, how: 0, skids: 0, air: 0 })
      expect(Math.abs(result.next)).toBeLessThan(4)
      expect(result.entry).toBeGreaterThan(10)
      expect(result.entry).toBeLessThan(13)
    }
    expect(off).toMatchObject({ flock: 0, above: 0 })
    expect(low.flock).toBe(1)
    expect(high.flock).toBe(3)
    expect(low.height).toBeGreaterThan(0.6)
    expect(low.height).toBeLessThan(1.2)
    expect(high.height).toBeGreaterThan(2.4)
    expect(high.above).toBeGreaterThan(low.above + 0.7)
    expect(high.climb).toBeGreaterThan(0.35)
    expect(low.bearing).toBeLessThan(-0.2)
    expect(high.bearing).toBeLessThan(-0.35)
    expect(miss).toMatchObject({ gates: 0, how: FALL.hit, skids: 0 })
    expect(miss.next).toBeGreaterThan(6)
    expect(tape.moves).toBeNull()
  }
})
test('the board stops against the bamboo without jumping back uphill', () => {
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    const { seed, mode, moves, marks } = recordBank(game, tape, 'miss', hz)
    start(game, seed, mode)
    let last = 0,
      uphill = 0
    for (const [i, [steer, hold, flags, dt]] of moves.entries()) {
      game.prepare()
      game.frame(dt, steer, hold, flags, 390 / 844, 330, 1)
      const z = boardAt(game)[2]
      if (i > marks.post - hz / 4) uphill = Math.max(uphill, (z - last) / dt)
      last = z
    }
    expect(game.hud.how).toBe(FALL.hit)
    // The rebound and the roll together should be slower than
    // half the approach speed, about 15 metres a second here.
    expect(uphill).toBeLessThan(7.5)
  }
})

test('the bank repeats on retry and the judge refuses its flag without a practice bit', () => {
  const high = recordBank(game, tape, 'high', 120)
  recordBank(game, tape, 'miss', 120)
  expect(recordBank(game, tape, 'high', 120)).toEqual(high)
  const moves = new Uint8Array([167, 0, 0, 0])
  expect(game.replay(4242, BANK_LINE + RUN + RIDING, moves).frames).toBe(0)
})
