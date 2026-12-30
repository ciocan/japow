import { expect, test } from 'bun:test'
import { E, M, RIDING, RUN, TRAINING } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { flatMove, pops } from './flat'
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

// Work and the spring are both part of the balance. A return to motion
// cannot also count as work by the rider.
function jump(name: (typeof pops)[number], hz: number, seed = 4242) {
  start(game, seed, TRAINING + RUN + RIDING)
  tape.reset()
  let first = NaN,
    error = 0,
    flight = 0,
    peak = 0,
    bent = 0,
    left = 0,
    back = 0
  let popsSeen = 0,
    end = 0,
    kicker = 0,
    light = 0
  const stray: number[] = []
  for (let i = 0; i < 3.6 * hz; i++) {
    const [steer, hold, flags] = flatMove(name, i, hz)
    game.build(6)
    game.frame(1 / hz, steer, hold, flags, 1.6, 330, 1, tape.at)
    const h = game.hud,
      p = game.motion()
    const balance =
      p[M.kinetic] +
      p[M.potential] +
      p[M.stored] +
      p[M.damper] +
      p[M.wind] +
      p[M.snow] +
      p[M.brake] +
      p[M.impact] +
      p[M.brush] -
      p[M.work]
    if (!i) first = balance
    error = Math.max(error, Math.abs(balance - first))
    back = p[M.rebound]
    bent = Math.max(bent, p[M.coiled])
    if (h.air > 0) {
      left = Math.max(left, p[M.coiled], p[M.held], p[M.grab])
      flight = Math.max(flight, h.air)
      peak = Math.max(peak, p[M.y] - p[M.terrain])
    }
    for (const [code, a, b] of game.events) {
      if (code === E.pop) {
        popsSeen++
        end = a
        kicker = b
      } else if (code === E.butter || code === E.trick) stray.push(code)
    }
    if (p[M.normal] === 0 && p[M.pop] > 0) light++
  }
  expect(popsSeen).toBe(1)
  expect(kicker).toBeCloseTo(back, 5)
  expect(light).toBe(0)
  expect(stray).toEqual([])
  expect(error).toBeLessThan(0.02)
  expect(left).toBe(0)
  expect(back).toBeLessThanOrEqual(bent)
  expect(bent).toBeLessThanOrEqual(0.5 * 9.81 * 0.295 * Math.sin(0.3) + 0.00001)
  expect(game.hud).toMatchObject({ how: 0, skid: 0, air: 0 })
  expect(tape.moves).toBeNull()
  return { end, back, flight, peak, bent, error }
}

test('rebound is limited to one loaded release and distinguishes a nollie from an ollie', () => {
  let max = 0,
    low = Infinity,
    high = 0
  for (const hz of rates) {
    const base = jump('hop', hz)
    expect(base).toMatchObject({ end: 0, back: 0, bent: 0 })
    for (const name of pops) {
      if (name === 'hop') continue
      const result = jump(name, hz)
      max = Math.max(max, result.error)
      if (name === 'ollie' || name === 'nollie') {
        expect(result.end).toBe(name === 'nollie' ? 1 : -1)
        expect(result.back).toBeGreaterThan(0.3)
        expect(result.peak).toBeGreaterThan(base.peak + 0.03)
        expect(result.flight).toBeGreaterThan(base.flight)
        high = Math.max(high, result.peak)
        low = Math.min(low, result.peak)
      } else {
        expect(result.end).toBe(0)
        expect(result.back).toBe(0)
        if (name === 'early') expect(result.bent).toBeGreaterThan(0.3)
        if (name === 'late') expect(result).toEqual(base)
      }
    }
  }
  console.log('loaded jump', { low, high, error: max })
})
