import { describe, expect, test } from 'bun:test'
import { FOX_RUNS } from '../src/engine/isola'
import { place } from '../src/engine/fox-line'
import { BACK, E, GRAB, JUMP, SPIN_RIGHT } from '../src/engine/module'
import { heightAt } from '../src/engine/resort'
import { made, resort, turn } from './hill'
import { foxRider } from './fox'

const riders = made ? await Promise.all(FOX_RUNS.map(foxRider)) : []
for (const [index, run] of FOX_RUNS.entries()) {
  const rider = riders[index]
  const jumps = run.rolls[0]
  describe.skipIf(!made)(run.id + ' jumps', () => {
    test('a late thumb can follow the leaps and stay above 30 km/h through the first turn without braking', () => {
      const down = rider.lateThumb(false)
      expect(down.reached).toBe(true)
      expect(down.falls).toBe(0)
      expect(down.low).toBeGreaterThan(30)
      if (index) expect(rider.lateThumb(true)).toMatchObject({ falls: 0, reached: true })
    })
    test('five natural rolls with a clear landing', () => {
      const { line } = rider
      const height = (s: number) => heightAt(resort, ...place(line, s, 0))
      for (const set of run.rolls) {
        expect(set).toHaveLength(5)
        for (let i = 1; i < set.length; i++) expect(set[i] - set[i - 1]).toBeGreaterThanOrEqual(80)
      }
      const { x, z } = resort.trees
      for (const lip of new Set(run.rolls.flat())) {
        const before = (height(lip - 7) - height(lip)) / 7
        const after = (height(lip) - height(lip + 11)) / 11
        expect(after - before).toBeGreaterThan(0.035)
        let close = Infinity
        for (let i = lip - 5; i <= lip + 22; i++) {
          const [a, b] = place(line, i, 0)
          for (let t = 0; t < x.length; t++)
            if (Math.abs(a - x[t]) < 9) close = Math.min(close, Math.hypot(a - x[t], b - z[t]))
        }
        expect(close).toBeGreaterThan(5)
      }
    })
    test('one full turn in the air at each roll without making the rider jump', () => {
      const { game, begin, follow } = rider
      begin()
      let prev = game.way.fox,
        leaps = 0,
        air = 0,
        turns = 0,
        top = 0,
        points = 0,
        back = 0
      const calls: number[] = []
      const result = follow(12.5, (s) => {
        const w = game.way,
          f = w.fox
        for (const [code, side, which] of game.events) {
          if (code === E.foxLeap) {
            calls.push(side)
            expect(which).toBe(calls.length)
            const at = jumps[calls.length - 1]
            // All four paws push against the snow on the last grounded frame.
            expect(Math.abs(prev.y + 0.1 - heightAt(resort, prev.x, prev.z))).toBeLessThan(0.08)
            expect(at - s).toBeGreaterThan(9)
            expect(at - s).toBeLessThan(30)
            expect(Math.abs(f.along - at)).toBeLessThan(0.5)
          }
          if (code === E.pop || code === E.trick) points++
        }
        if (f.along < prev.along) back++
        if (f.leap) {
          air++
          top = Math.max(top, f.y - heightAt(resort, f.x, f.z))
          turns += turn(f.dir - prev.dir)
        } else if (air > 0) {
          expect(air).toBeGreaterThan(50)
          expect(top).toBeGreaterThan(1.05)
          expect(Math.abs(turns - 2 * Math.PI * calls[leaps])).toBeLessThan(0.6)
          expect(Math.abs(f.y - heightAt(resort, f.x, f.z))).toBeLessThan(0.15)
          leaps++
          air = turns = top = 0
        }
        prev = f
        return [f.x, f.z]
      })
      expect(result).toMatchObject({ reached: true, falls: 0, brushes: 0 })
      expect(calls).toEqual([-1, 1, -1, 1, -1])
      expect(leaps).toBe(5)
      expect(points).toBe(0)
      expect(back).toBe(0)
      expect(game.foxScore().tricks).toBe(0)
    })

    // The last roll on draw 1 has little air. A quarter second to react
    // to the cue plus one frame to lift the thumb must still be in time.
    test.each([
      [16, 6, [4, 8, 0, 9][index]],
      [12.5, 16, 1],
    ])('a spin, flip and grab can land at %p with %p frames to react on draw %p', (speed, delay, draw) => {
      const { game, begin, line, drive } = rider
      const lips = run.rolls[draw]
      begin(undefined, undefined, undefined, lips)
      let next = 0,
        brake = false,
        last = -100,
        release = 0,
        grabs = 0,
        landed = 0,
        tricks = 0
      for (let i = 0; i < 60 * 200 && game.way.on && !game.way.home; i++) {
        const h = game.hud,
          s = game.way.along
        const [x, z] = place(line, s + 6 + 0.35 * h.speed, 0)
        const angle = turn(Math.atan2(x - h.x, h.z - z) - h.dir)
        const lip = lips[next] ?? Infinity
        // Ease off the brake first, then come off the edge.
        const flat = s >= lip - 5.5 || s - last < 1.5
        let flick = 0
        if (s >= lip) {
          flick = JUMP | SPIN_RIGHT | BACK
          release = Infinity
          last = lip
          next++
        }
        brake =
          s < lip - 9 &&
          h.air <= 0 &&
          s - last > 20 &&
          h.speed > (brake ? speed - 1.3 : speed) &&
          Math.abs(angle) < (brake ? 0.14 : 0.08)
        drive(flat ? 0 : Math.min(1, Math.max(-1, angle * 2.2)), brake ? 2 : i < release ? 1 : 0, brake ? GRAB : flick)
        for (const [code, spin, style, points] of game.events) {
          if (code === E.foxGrab) {
            grabs++
            release = i + delay
          }
          if (code === E.trick) {
            expect([spin, style]).toEqual([1, 13])
            expect(game.hud.combo).toBe(2)
            expect(points).toBeGreaterThan(550)
            tricks += points
            landed++
          }
          expect([E.crash, E.brush, E.foxMiss]).not.toContain(code)
        }
      }
      expect(game.way.home).toBe(true)
      expect(grabs).toBe(5)
      expect(landed).toBe(5)
      expect(game.foxScore().tricks).toBe(tricks)
    })

    // Cover every takeoff at least once, including a slow approach.
    test.each([
      [12.5, 0],
      [30, 0],
      [9, 4],
      [16, 8],
      [12.5, 9],
    ])('the rider can copy all five spins at %p on draw %p', (speed, set) => {
      const { game, begin, drive } = rider
      const lips = run.rolls[set]
      begin(undefined, undefined, undefined, lips)
      expect(game.foxJumps).toEqual(lips)
      const spins: number[] = []
      let next = 0,
        pops = 0,
        falls = 0,
        brushes = 0,
        brake = false,
        last = -100,
        earned = 0
      for (let i = 0; i < 60 * 200 && game.way.on && !game.way.home; i++) {
        const h = game.hud,
          w = game.way,
          s = w.along
        const angle = turn(Math.atan2(w.fox.x - h.x, h.z - w.fox.z) - h.dir)
        const lip = lips[next] ?? Infinity
        const flatten = s >= lip - 4.4 || s - last < 1.5
        let flick = 0
        if (s >= lip) {
          flick = next % 2 === 0 ? 9 : 17
          next++
          last = lip
        }
        brake =
          !flatten &&
          s - last > 20 &&
          h.air <= 0 &&
          h.speed > (brake ? speed - 1.3 : speed) &&
          Math.abs(angle) < (brake ? 0.14 : 0.08)
        drive(flatten ? 0 : Math.min(1, Math.max(-1, angle * 2.2)), brake ? 2 : 0, brake ? GRAB : flick)
        for (const [k, a, , points] of game.events) {
          if (k === E.pop) pops++
          if (k === E.trick) {
            spins.push(a)
            earned += points
          }
          if (k === E.crash) falls++
          if (k === E.brush) brushes++
        }
      }
      expect(game.way.home).toBe(true)
      expect(falls + brushes).toBe(0)
      expect(pops).toBe(5)
      expect(spins).toEqual([-1, 1, -1, 1, -1])
      expect(earned).toBeGreaterThan(125)
      expect(game.foxScore().tricks).toBe(earned)
    })
  })
}

describe.skipIf(!made)('taking off on a fox run', () => {
  test('a broken list of jumps leaves the board free to ride', () => {
    const { game, start, line, birds, finish } = riders[0]
    game.startHill(start.x, start.z, start.dir)
    const bad: (typeof FOX_RUNS)[number]['rolls'] = [
      [0, 0, 0, 0, 300],
      [1, 200, 600, 800, 1400],
      [70, 72, 88, 800, 1400],
      [95, 530, 521, 820, 1010],
      [97, 400, 540, Infinity, 1390],
      [85, NaN, 1024, 1170, 1490],
      [118, 730, 875, 1000, 1590],
    ]
    for (const jumps of bad) {
      expect(game.foxRun(line, birds, finish, jumps)).toBe(0)
      expect(game.way.on).toBe(false)
    }
  })
  test('the fox lands after the rider brakes and leaves no prints in the air', () => {
    const { game, begin, step } = riders[0]
    begin()
    const lip = FOX_RUNS[0].rolls[0][0]
    for (let i = 0; i < 60 * 25 && !game.way.fox.leap; i++) {
      const { x, z, dir } = game.hud,
        f = game.way.fox
      const angle = turn(Math.atan2(f.x - x, z - f.z) - dir)
      step(Math.min(1, Math.max(-1, angle * 2.2)))
    }
    expect(game.way.fox.leap).toBe(-1)
    let frames = 0,
      last = lip
    for (let i = 0; i < 120 && game.way.fox.leap; i++) {
      step(0, true)
      const now = game.way.fox.along
      expect(now).toBeGreaterThan(last)
      last = now
      frames++
    }
    expect(frames).toBeGreaterThan(70)
    expect(frames).toBeLessThan(90)
    expect(game.way.fox.leap).toBe(0)
    const n = game.foxTracks()
    let count = 0
    for (let j = 0; j < n * 6; j += 12) {
      const s = game.stage[j + 4]
      if (s > lip + 1 && s < last - 1) {
        expect(game.stage[j + 5]).toBe(0)
        count++
      }
    }
    expect(count).toBeGreaterThan(12)
    for (let i = 0; i < 120; i++) step(0, true)
    expect(game.way.fox.along).toBeGreaterThanOrEqual(last)
    expect(game.foxScore().tricks).toBe(0)
  })
})
