// Resizing a canvas discards its pixels, even when the ride is paused.
import { expect, test } from 'bun:test'
import { JUMP, TRAINING, RUN, RIDING, U } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { loadGame, start } from './ride'

for (const extra of [0, TRAINING]) {
  test(`reframe a paused jump without moving it or changing the next recording (${extra})`, async () => {
    const [a, b] = await Promise.all([loadGame(), loadGame()])
    const tapes = [new Recorder(a), new Recorder(b)]
    for (const g of [a, b]) start(g, 4242, RIDING + RUN + extra)
    const advance = (n: number) => {
      for (let i = 0; i < n; i++) {
        for (const [k, g] of [a, b].entries()) {
          g.build(6)
          g.frame(1 / 60, 0.27, 0, i === 5 ? JUMP : 0, 390 / 844, 330, 1, tapes[k].at)
        }
      }
    }
    advance(18)
    expect(a.hud.air).toBeGreaterThan(0)
    const before = a.uni.slice()
    const moves = tapes[0].moves
    for (const aspect of [844 / 390, 844 / 280, 390 / 699, 1440 / 900, 390 / 844]) {
      a.frame(0, 0, 0, 0, aspect, 330, 1)
      expect(a.uni[U.basis + 7]).toBeCloseTo(aspect, 5)
      expect(a.hud).toEqual(b.hud)
      expect(a.motion()).toEqual(b.motion())
      expect(tapes[0].moves).toEqual(moves)
      expect(a.uni.every(Number.isFinite)).toBe(true)
    }
    expect(a.uni).toEqual(before)
    advance(77)
    expect(a.uni).toEqual(b.uni)
    expect(a.draws).toEqual(b.draws)
    expect(tapes[0].moves).toEqual(tapes[1].moves)
  })
}
