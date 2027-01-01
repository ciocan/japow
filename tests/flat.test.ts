import { expect, test } from 'bun:test'
import {
  E,
  FALL,
  M,
  POWDER_NOSE,
  TAPERED_TAIL,
  SET_BACK,
  DIRECTIONAL_FLEX,
  RIGHT_FOOT,
  FORWARD_STANCE,
  RIDING,
  RUN,
  TRAINING,
} from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { flatMove, pops, turns, turnMove } from './flat'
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
          expect(score).toBe(Math.floor(45 * Math.abs(duration) * (1 + h.flock)))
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
function jump(name: (typeof pops)[number], hz: number, seed = 4242, setup = 0) {
  start(game, seed, TRAINING + RUN + RIDING + setup)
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
  const sign = name === 'ollie' ? -1 : 1
  const arm = 0.295 + (setup & SET_BACK ? 0.018 * sign : 0)
  const angle = setup & DIRECTIONAL_FLEX ? 1.2 / (3 + (sign > 0 ? 0.76 : 1.14)) : 0.3
  expect(bent).toBeLessThanOrEqual(0.5 * 9.81 * arm * Math.sin(angle) + 0.00001)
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

test('with directional flex the tail puts more work back into the jump than the nose', () => {
  const board = POWDER_NOSE + TAPERED_TAIL + SET_BACK + DIRECTIONAL_FLEX
  const scores = []
  for (const hz of rates) {
    const flags =
      board +
      (hz === 30 || hz === 120 || hz === 144 ? RIGHT_FOOT : 0) +
      (hz === 60 || hz === 120 || hz === 240 ? FORWARD_STANCE : 0)
    const nose = jump('nollie', hz, 4242, flags)
    const tail = jump('ollie', hz, 4242, flags)
    const early = jump('early', hz, 4242, flags)
    expect(nose.end).toBe(1)
    expect(tail.end).toBe(-1)
    expect(early.back).toBe(0)
    expect(nose.back).toBeGreaterThan(0.28)
    expect(tail.back).toBeGreaterThan(nose.back + 0.01)
    scores.push({ hz, nose: nose.back, tail: tail.back, error: Math.max(nose.error, tail.error) })
  }
  console.log('directional rebound', scores)
})

test('press, butter, switch carve and next edge need one clean contact each', () => {
  for (const name of turns)
    for (const hz of rates) {
      start(game, 4242, TRAINING + RUN + RIDING)
      tape.reset()
      const moves: string[] = [],
        edges: number[] = []
      let switchAt = 0,
        fastest = 0,
        far = 0
      for (let i = 0; i < 6.12 * hz; i++) {
        const [steer, hold, flags] = turnMove(name, i, hz)
        game.build(6)
        game.frame(1 / hz, steer, hold, flags, 1.6, 330, 1, tape.at)
        const h = game.hud,
          p = game.motion()
        if (i / hz >= 2.4 && h.press > 0.95 && !moves.includes('press')) moves.push('press')
        if (i / hz > 3.7 && h.air) throw Error('butter jumped')
        for (const [code, a, b, pts] of game.events) {
          if (code === E.pop) {
            expect(a).toBe(1)
            moves.push('nollie')
          }
          if (code === E.skid) moves.push('skid')
          if (code === E.save) moves.push('save')
          if (code === E.butter) {
            expect(h.press).toBeLessThan(0.2)
            expect(p[M.normal]).toBeGreaterThan(0)
            expect(a).toBe(name === 'reverse' ? -1 : 1)
            expect(Math.abs(h.spin - a * Math.PI)).toBeLessThan(0.15)
            expect(Math.abs(p[M.spin_rate])).toBeLessThan(1.0)
            expect(pts).toBe(Math.floor((65 + Math.abs(b) * 45) * (1 + h.flock)))
            switchAt = i
            moves.push('butter')
          }
          if (code === E.carve && switchAt) {
            expect(b).toBeLessThan(-0.75)
            expect(Math.cos(h.spin)).toBeLessThan(-0.98)
            expect(pts).toBeGreaterThan(0)
            edges.push(Math.sign(h.lean))
            moves.push('switch ' + a)
          }
        }
        fastest = Math.max(fastest, p[M.speed])
        far = h.metres
        if (h.how) break
      }
      if (name === 'link' || name === 'reverse') {
        expect(moves).toEqual(['nollie', 'press', 'butter', 'switch 1', 'switch 2'])
        expect(edges[0]).toBe(-edges[1])
        expect(game.hud).toMatchObject({ skids: 0, how: 0 })
        expect(far).toBeGreaterThan(60)
        expect(fastest).toBeGreaterThan(10)
      } else if (name === 'rush') {
        expect(moves).toEqual(['nollie', 'press', 'skid'])
        expect(game.hud.how).toBe(FALL.wash)
      } else {
        expect(moves).toEqual(['nollie', 'press', 'skid', 'save'])
        expect(game.hud.how).toBe(0)
      }
      expect(tape.moves).toBeNull()
    }
})
