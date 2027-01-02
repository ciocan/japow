import { describe, expect, test } from 'bun:test'
import { FOX_RUNS } from '../src/engine/isola'
import { solo as tour } from '../src/engine/fox-run'
import { LINES } from '../src/engine/fox-index'
import type { Records } from '../src/engine/fox-best'
import type { Resort } from '../src/engine/resort'
import { place, smooth } from '../src/engine/fox-line'
import { E } from '../src/engine/module'
import { heightAt } from '../src/engine/resort'
import { foxRider } from './fox'
import { made, resort } from './hill'

test('a long descent fits in the same 512 samples and still meets every bend', () => {
  const points: [number, number][] = Array.from({ length: 193 }, (_, i) => [i * 17, Math.sin(i) * 8])
  expect(() => smooth([])).toThrow()
  expect(() => smooth([...points, ...points, ...points])).toThrow()
  const line = smooth(points)
  expect(line.length / 2).toBeLessThanOrEqual(512)
  const stride = (line.length - 2) / (points.length - 1)
  expect(stride).toBeGreaterThanOrEqual(4)
  for (const [i, [x, z]] of points.entries()) {
    expect(line[i * stride]).toBe(x)
    expect(line[i * stride + 1]).toBe(Math.fround(z))
  }
})

// Exercise all the original paths as one named line.
function solo(name: string, map: Resort, storage: Records, random: () => number) {
  return tour(name, map, { storage, random, runs: FOX_RUNS, lines: LINES.filter((l) => l.id === 'isola') })
}

function memory() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      values.set(key, value)
    },
  }
}

describe.skipIf(!made)('choosing a line on Mount Isola', () => {
  test('each trip through the four lines is different even across a reload', () => {
    const saved = memory()
    expect(FOX_RUNS).toHaveLength(4)
    for (const random of [() => 0, () => 0.999]) {
      let last = 0
      for (let trip = 0; trip < 4; trip++) {
        const used = new Set<number>()
        for (const run of FOX_RUNS) {
          const fox = solo(run.resort, resort, saved, random)
          const line = fox.start()
          expect(fox.number).not.toBe(last)
          expect(line.start.x).toBe(FOX_RUNS[fox.number - 1].points[0][0])
          expect(fox.start(true).line).toEqual(line.line)
          last = fox.number
          used.add(last)
        }
        expect(used.size).toBe(4)
      }
    }
  })

  test('a broken list or a private window still gives a fresh line', () => {
    for (const invalid of ['null', '[]', '{}', 'oops', '["isola",1,"unknown","isola"]']) {
      const storage = {
        getItem: () => invalid,
        setItem() {
          throw Error('private')
        },
      }
      const fox = solo('rusutsu', resort, storage, () => 0)
      const seen = new Set()
      for (let i = 0; i < 4; i++) {
        expect(fox.start().line.length).toBeGreaterThan(0)
        seen.add(fox.number)
      }
      expect(seen.size).toBe(4)
    }
  })

  test('a fresh draw moves five jumps on the same line across visits, a retry keeps all of them', () => {
    const saved = memory()
    for (const run of FOX_RUNS) expect(new Set(run.rolls.map((rolls) => rolls.join())).size).toBe(12)
    const past = new Map<number, number[]>()
    for (let i = 0; i < 16; i++) {
      const fox = solo('rusutsu', resort, saved, () => 0)
      const route = fox.start()
      const current = fox.number
      expect(route.jumps).toHaveLength(5)
      expect(route.jumps).not.toEqual(past.get(current))
      expect(fox.jumps).toEqual(route.jumps)
      expect(fox.start(true).jumps).toEqual(route.jumps)
      past.set(current, route.jumps)
    }
  })

  test('the ghost uses the jumps on its best ride, even when another line has been drawn', () => {
    const saved = memory()
    let fox = solo('rusutsu', resort, saved, () => 0)
    const best = fox.start()
    const id = fox.number
    fox.finish(10, 0, 0, { points: [10, 0, 0, 0], sections: [10, 0, 0, 0], rolls: fox.rolls })
    fox = solo('rusutsu', resort, saved, () => 0)
    for (let i = 0; i < 4; i++) fox.start()
    expect(fox.number).toBe(id)
    expect(fox.jumps).not.toEqual(best.jumps)
    expect(fox.start(true, true).jumps).toEqual(best.jumps)
    expect(fox.start(true).jumps).toEqual(best.jumps)
  })

  test('the starting points and turns change with the draw', () => {
    const first = solo('rusutsu', resort, memory(), () => 0).start()
    const last = solo('rusutsu', resort, memory(), () => 0.99).start()
    expect(first.start.x).not.toBe(last.start.x)
    const runs = FOX_RUNS.map((run) => ({ run, line: smooth(run.points) }))
    for (const [i, a] of runs.entries())
      for (const b of runs.slice(i + 1)) {
        expect(a.run.points[0]).not.toEqual(b.run.points[0])
        expect(a.run.spots).not.toEqual(b.run.spots)
        let apart = 0
        for (let s = 380; s < 885; s += 5) {
          const [x, z] = place(a.line, s, 0)
          let nearest = Infinity
          for (let t = s - 60; t <= s + 60; t += 2) {
            const [u, v] = place(b.line, t, 0)
            nearest = Math.min(nearest, Math.hypot(u - x, v - z))
          }
          if (nearest > 4) apart += 5
        }
        expect(apart).toBeGreaterThan(180)
      }
  })
})

const others = FOX_RUNS.slice(1)
const riders = made ? await Promise.all(others.map(foxRider)) : []
for (const [index, run] of others.entries()) {
  const rider = riders[index]
  describe.skipIf(!made)(run.id, () => {
    test('a downhill line with room for all ten choices', () => {
      const { begin, distance, line, birds } = rider
      expect(begin()).toBe(30)
      const end = distance.at(-1)!
      const h = (s: number) => heightAt(resort, ...place(line, s, 0))
      expect(h(0) - h(50)).toBeGreaterThan(10)
      expect(h(0) - h(end)).toBeGreaterThan(390)
      let rise = 0
      for (let s = 0; s < end; s += 0.5) rise += Math.max(0, h(s + 0.5) - h(s))
      expect(rise).toBe(0)
      const { x, z } = resort.trees
      let close = Infinity
      for (let j = 0; j < birds.length; j += 3)
        for (let i = 0; i < x.length; i++) {
          if (Math.abs(x[i] - birds[j]) < 4) close = Math.min(close, Math.hypot(x[i] - birds[j], z[i] - birds[j + 2]))
        }
      expect(close).toBeGreaterThan(3)
    })
    test('the first bird is there after waiting eight seconds', () => {
      const { begin, game, step, follow } = rider
      begin()
      for (let i = 0; i < 480; i++) step()
      const ride = follow(
        12.5,
        (s) => {
          const { fox } = game.way
          return rider.singles(s) ?? [fox.x, fox.z]
        },
        5,
      )
      expect(game.way.along).toBeGreaterThan(run.spots[0][0])
      expect(ride).toMatchObject({ falls: 0, flock: 1 })
    })
    test.each([9, 12.5, 16, 30])('the fox and both birds are in reach at %p m/s', (speed) => {
      const { begin, game, choice, pairs, follow, distance } = rider
      for (const pair of [false, true]) {
        begin()
        let carves = 0,
          caught = 0
        const visible = run.spots.map(() => 0)
        let low = Infinity,
          finish = Infinity,
          last = Infinity,
          rise = 0,
          first = Infinity
        const ride = follow(speed, (s) => {
          const { x, z, speed: ms, clock } = game.hud
          for (const [k, , peak] of game.events) {
            if (k === E.carve && Math.abs(peak) > 0.75) carves++
            if (k === E.bird && !peak) caught++
          }
          if (ms * 3.6 >= 30) first = Math.min(first, clock)
          if (s >= 155 && s <= 380) {
            const h = heightAt(resort, x, z)
            rise += Math.max(0, h - last)
            last = h
            low = Math.min(low, ms * 3.6)
          }
          if (s > distance.at(-1)! - 130) finish = Math.min(finish, ms * 3.6)
          if (pair) return pairs(s)
          for (let i = 0; i < visible.length; i++) {
            const ahead = run.spots[i][0] - s
            if (ahead > 24 && ahead < 53 && choice(i)) visible[i]++
          }
          const { fox } = game.way
          return [fox.x, fox.z]
        })
        expect(ride).toMatchObject({ falls: 0, brushes: 0, boarded: false, reached: true })
        if (speed === 30) {
          expect(first).toBeLessThan(7)
          expect(low).toBeGreaterThan(30)
          expect(rise).toBe(0)
          if (!pair) {
            expect(finish).toBeGreaterThan(30)
            expect(carves).toBeGreaterThanOrEqual(5)
          }
        }
        if (pair) expect(caught).toBe(20)
        else {
          expect(caught).toBeGreaterThanOrEqual(4)
          expect(caught).toBeLessThan(9)
          if (speed !== 30) expect(Math.min(...visible)).toBeGreaterThanOrEqual(84)
        }
      }
    })
  })
}
