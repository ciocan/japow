import { describe, expect, test } from 'bun:test'
import { FoxBest } from '../src/engine/fox-best'
import { FOX_RUNS } from '../src/engine/isola'
import { place } from '../src/engine/fox-line'
import { E } from '../src/engine/module'
import { foxRider } from './fox'
import { made } from './hill'

describe.skipIf(!made)('points along the fox run', () => {
  test('the board has to hold the middle for three seconds before it pays extra', async () => {
    const { game, begin, line, follow } = await foxRider(FOX_RUNS[0])
    begin()
    let last = 0,
      calls = 0,
      banked = 0,
      began = 0,
      tooSoon = false
    const down = follow(12.5, (s) => {
      const h = game.hud
      const clock = game.foxHold
      if (last === 0 && clock > 0) began = h.clock
      if (clock === 1 && last < 1) {
        if (h.clock - began < 2.95) tooSoon = true
        expect(game.events.filter(([code]) => code === E.foxHold)).toHaveLength(1)
      }
      for (const [code, seconds, , points] of game.events) {
        if (code !== E.foxHold) continue
        expect(seconds).toBe(3)
        expect(clock).toBe(1)
        expect(points).toBeGreaterThan(20)
        banked += points
        calls++
      }
      last = clock
      return place(line, s + 6 + 0.35 * h.speed, 0)
    })
    expect(down.reached).toBe(true)
    expect(tooSoon).toBe(false)
    expect(calls).toBeGreaterThan(0)
    expect(game.foxScore().centre).toBeGreaterThan(banked)
    expect(game.foxScore().tracks).toBeGreaterThan(game.foxScore().centre)
    begin()
    expect(game.foxScore().centre).toBe(0)
    expect(game.foxHold).toBe(0)
  })

  test('a shorter line gives every quarter its own points', async () => {
    const { game, begin, follow } = await foxRider({
      ...FOX_RUNS[0],
      points: FOX_RUNS[0].points.slice(0, 38),
      rolls: [[0, 0, 0, 0, 0]],
      spots: [],
      splits: undefined,
    })
    begin()
    expect(follow(12.5).reached).toBe(true)
    const { sections } = game.foxScore()
    expect(sections.every((n) => n > 0)).toBe(true)
    expect(sections.reduce((a, b) => a + b, 0)).toBe(game.hud.score)
  })

  for (const [index, run] of FOX_RUNS.entries()) {
    test(`line ${index + 1} keeps the points at the lift, trees and clearing`, async () => {
      const { game, begin, follow } = await foxRider(run)
      begin()
      const passed: number[] = []
      const { reached } = follow(12.5, () => {
        const { along, fox } = game.way
        const part = along < 360 ? 0 : along < 860 ? 1 : along < 1300 ? 2 : 3
        if (part > passed.length) {
          const { sections } = game.foxScore()
          expect(sections.slice(0, passed.length)).toEqual(passed)
          expect(sections.slice(part + 1).every((n) => n === 0)).toBe(true)
          expect(sections.reduce((a, b) => a + b, 0)).toBe(game.hud.score)
          passed.push(sections[part - 1])
        }
        return [fox.x, fox.z]
      })
      expect(reached).toBe(true)
      const { distance, tracks, carves, tricks, sections } = game.foxScore()
      expect(passed).toHaveLength(3)
      expect(sections.slice(0, 3)).toEqual(passed)
      expect(sections.every((n) => n > 0)).toBe(true)
      expect(sections.reduce((a, b) => a + b, 0)).toBe(game.hud.score)
      expect(distance + tracks + carves + tricks).toBe(game.hud.score)
      begin()
      expect(game.foxScore().sections.slice(1)).toEqual([0, 0, 0])
    })
  }
})

const first = { points: [30, 55, 10, 5], sections: [30, 20, 35, 15] }
const next = { points: [30, 50, 20, 20], sections: [20, 30, 55, 15] }
function memory() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v)
    },
  }
}

test('a new best compares with the old ride, including after a visit to a different line', () => {
  const store = memory()
  function ride(id: string, score: number, card: typeof first) {
    const best = new FoxBest(store)
    best.begin(id, false)
    return best.finish(score, card)
  }
  expect(ride('one', 100, first)).toMatchObject({ previous: 0, record: true })
  expect(ride('two', 120, next).prior).toBeUndefined()
  expect(ride('one', 120, next)).toMatchObject({ previous: 100, record: true, prior: first })
  const tie = { points: next.points.toReversed(), sections: next.sections.toReversed() }
  expect(ride('one', 120, tie)).toMatchObject({ previous: 120, record: false, prior: next })
  expect(ride('one', 100, first)).toMatchObject({ previous: 120, record: false, prior: next })
})

test('a saved fall can cost a section more than the rider earned there', () => {
  const store = memory()
  const card = { points: [120, 470, 10, 20], sections: [360, 160, -460, 60], lost: 500 }
  const before = new FoxBest(store)
  before.begin('one', false)
  before.finish(120, card)
  const after = new FoxBest(store)
  after.begin('one', false)
  expect(after.finish(100, first).prior).toEqual(card)
})

test('old scores and broken cards can give a difference only for the total', () => {
  const store = memory()
  store.setItem('japow-fox-score', JSON.stringify({ one: 120 }))
  for (const card of [
    undefined,
    [],
    { ...next, points: [-2, 2, 70, 50] },
    { ...next, lost: -1 },
    { ...next, lost: 500 },
    { ...next, lost: 0.5 },
    { ...next, sections: [180, -60, 0, 0] },
    { ...next, sections: [120] },
    { ...next, sections: [30, 20, 50, 5] },
    first,
  ]) {
    store.setItem('japow-fox-ride-v1-one', JSON.stringify({ score: 120, card, frames: '?' }))
    const best = new FoxBest(store)
    best.begin('one', true)
    const result = best.finish(100, first)
    expect(result.previous).toBe(120)
    expect(result.prior).toBeUndefined()
    expect(best.ghost.ready).toBe(false)
  }
})

function blocked(): never {
  throw new Error('private')
}

test('a private page can still compare runs after a restart', () => {
  const best = new FoxBest({ getItem: blocked, setItem: blocked })
  best.begin('one', false)
  best.finish(100, first)
  best.begin('one', false)
  best.leave()
  best.begin('one', false)
  expect(best.finish(120, next)).toMatchObject({ previous: 100, prior: first, best: 120 })
})
