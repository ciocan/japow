// Compare a long pull with the B key and replay the recorded run.
import { expect, test } from 'bun:test'
import { GRAB, M, E, RIDING, OVER } from '../src/engine/module'
import { RANKED, RULES } from '../src/engine/mode'
import { Recorder, pack, unpack } from '../src/engine/recording'
import { loadGame, start } from './ride'
import { controller } from './thumb'

const g = await loadGame(),
  controls = controller(g),
  tape = new Recorder(g)
const judge = await loadGame()
for (const hz of [30, 60, 90, 120]) {
  test('B and a long pull set the same edge at ' + hz + ' Hz', () => {
    const p = controls.pointer(
      [
        [0, 84, 155],
        [1, 84, 245],
        [4000, 84, 245],
      ],
      hz,
      0.55,
      false,
    )
    controls.reset()
    controls.key('b')
    const one = controls.read(1 / hz)
    expect(one).toEqual({ steer: 0, hold: 2, flags: GRAB })
    expect(p.frames.length).toBeGreaterThan(hz * 4)
    expect(p.frames.slice(0, hz * 4).every(([, s, h, f]) => s === one.steer && h === one.hold && f === one.flags)).toBe(
      true,
    )
    controls.key('b', false)
    expect(controls.read(1 / hz)).toEqual({ steer: 0, hold: 0, flags: 0 })
  })
  test('a stop and release score the same on the page and the judge at ' + hz + ' Hz', async () => {
    const seed = 4242
    start(g, seed, RANKED)
    controls.reset()
    tape.reset()
    let work = 0,
      bite = 0,
      stopped = 0,
      frames = 0
    for (let i = 0; i < hz * 55; i++) {
      if (i === 2 * hz) {
        controls.key('B')
        controls.key(hz < 70 ? 'ArrowLeft' : 'ArrowRight')
      }
      if (i === 3 * hz) {
        controls.key('ArrowLeft', false)
        controls.key('ArrowRight', false)
      }
      if (i === 6 * hz) controls.key('B', false)
      if (i === 9 * hz) controls.key('ArrowRight')
      const c = controls.read(1 / hz)
      g.prepare()
      g.frame(1 / hz, c.steer, c.hold, c.flags, 0.46, 185, 0.45, tape.at)
      frames++
      if (i === 3 * hz) bite = Math.abs(g.motion()[M.roll])
      if (i === 6 * hz - 1) {
        stopped = g.hud.speed
        work = g.motion()[M.brake]
      }
      if (g.hud.mode === OVER && g.hud.clock > 0.75) break
    }
    expect(bite).toBeGreaterThan(0.3)
    expect(work).toBeGreaterThan(30)
    expect(stopped).toBeLessThan(0.1)
    expect(g.hud.mode).toBe(OVER)
    const { score, metres, how, best } = g.hud
    const moves = await unpack(judge, await pack(g, tape.moves!))
    expect(judge.replay(seed, RANKED, moves)).toEqual({ score, metres, how, flock: best, frames, ended: true })
  })
}
for (const mode of ['practice', 'play', 'old', 'edge', 'ask', 'course', 'run'] as const) {
  test('hold the brake without a press or a trick in ' + mode, () => {
    start(g, 4242, RIDING + RULES[mode].flag)
    tape.reset()
    controls.reset()
    let peak = 0,
      active = false,
      tricks = 0
    for (let i = 0; i < 510; i++) {
      if (i === 126) controls.key('b')
      if (i === 410) controls.key('b', false)
      const c = controls.read(1 / 60)
      g.prepare()
      g.frame(1 / 60, c.steer, c.hold, c.flags, 1.8, 320, 1, tape.at)
      if (i >= 126 && i < 410) {
        const m = g.motion()
        peak = Math.max(peak, Math.abs(m[M.roll]))
        if (m[M.brake] > 0) active = true
        if (g.events.some(([e]) => e === E.butter || e === E.trick || e === E.pop)) tricks++
      }
      if (i === 409) expect(g.hud.speed).toBeLessThan(0.26)
    }
    console.log(mode, peak, active, g.hud.speed, tricks)
    expect(tricks).toBe(0)
    expect(active).toBe(true)
    expect(peak).toBeGreaterThan(0.3)
    expect(g.hud.speed).toBeGreaterThan(1.0)
  })
}
