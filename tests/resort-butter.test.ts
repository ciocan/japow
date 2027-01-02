import { expect, test } from 'bun:test'
import { prepare } from '../src/engine/fox-line'
import { FOX_RUNS } from '../src/engine/isola'
import { E, JUMP, LAYERS, SOUNDS, SPIN_LEFT } from '../src/engine/module'
import { rusutsu } from './hill'

const { ride: game, resort, made } = rusutsu
const music = game.reserve(game.e.jp_music_size()),
  out = game.reserve(SOUNDS * 8)

function start(fox: boolean) {
  const { line, start, birds, finish, jumps, splits } = prepare(FOX_RUNS[0], resort)
  game.startHill(start.x, start.z, start.dir)
  if (fox) game.foxRun(line, birds, finish, jumps, splits)
  game.e.jp_listen(music, 0)
}

function step(steer: number, hold: number, flags = 0) {
  game.fillHill()
  game.observe(1 / 60, steer, hold, flags, 390 / 844, 'none')
}

for (const fox of [true, false]) {
  for (const hold of [2, 3]) {
    const end = hold === 2 ? 'tail' : 'nose'
    test.skipIf(!made)(
      (fox ? 'fox run' : 'free ride') + ' saves a short turn on the ' + end + ' and lands a 180',
      () => {
        start(fox)
        const events: number[] = []
        let during = 0,
          after = 0
        for (let i = 0; i < 400; i++) {
          // Release after a third of a second of rotation. The first jump
          // is too early and must not fire when the edge takes hold again.
          const pressing = i >= 180 && i < 225
          const turning = pressing && i >= 204
          step(
            turning ? (hold === 2 ? 0.85 : -0.85) : 0,
            pressing ? hold : 0,
            i === 230 || i === 316 ? JUMP | SPIN_LEFT : 0,
          )
          for (const [e, turn] of game.events) {
            if (e === E.skid || e === E.save || e === E.pop || e === E.trick || e === E.butter || e === E.crash)
              events.push(e)
            if (e === E.pop) expect(i).toBeGreaterThanOrEqual(316)
            if (e === E.trick) expect(turn).toBe(-1)
          }
          game.mix(music, i / 60, out)
          const chatter = new Float64Array(game.e.memory.buffer, out, LAYERS)[8]
          if (game.hud.skid && i < 244) during = Math.max(during, chatter)
          if (i >= 284) after = Math.max(after, chatter)
        }
        expect(during).toBeGreaterThan(0)
        expect(after).toBe(0)
        expect(game.hud).toMatchObject({ skid: 0, wear: 0, loose: 0 })
        expect(events).toEqual([E.skid, E.save, E.pop, E.trick])
      },
    )
  }
}

test.skipIf(!made)('holding the turn through a crooked butter causes one fall and releases the board', () => {
  start(true)
  let falls = 0,
    jumps = 0
  for (let i = 0; i < 480; i++) {
    step(i >= 204 && i < 264 ? 0.85 : 0, i >= 180 && i < 225 ? 2 : 0, i === 360 ? JUMP : 0)
    for (const [e] of game.events) {
      if (e === E.crash) falls++
      if (e === E.pop) jumps++
    }
  }
  expect(game.hud).toMatchObject({ skids: 1, saves: 0, skid: 0, wear: 0, loose: 0 })
  expect([falls, jumps]).toEqual([1, 1])
})

test.skipIf(!made)('a long resort carve still has no edge limit', () => {
  start(false)
  let lean = 0
  for (let i = 0; i < 330; i++) {
    step(i >= 180 ? 1 : 0, 0)
    lean = Math.max(lean, game.hud.lean)
    expect(game.hud.wear).toBe(0)
  }
  expect(lean).toBeGreaterThan(0.7)
  expect(game.hud.skids).toBe(0)
})
