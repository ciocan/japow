import { describe, expect, test } from 'bun:test'
import { FOX_RUNS } from '../src/engine/isola'
import { keepBest } from '../src/engine/fox-best'
import { perches, place, smooth } from '../src/engine/fox-line'
import { RULES, resortMode } from '../src/engine/mode'
import { heightAt, padRadius, platform, pressedAt } from '../src/engine/resort'
import { D, E, U, GRAB, PRACTICE, CONTACT } from '../src/engine/module'
import { liftAxes, made, resort, turn, toward } from './hill'
import { foxRider } from './fox'
import { forest } from './fox-woods'

const run = FOX_RUNS[0]
const line = smooth(run.points)
const rider = made ? await foxRider(run) : null

test('the fox follows the curve through both ends and every point in between', () => {
  expect(line.length).toBe(2 * (1 + 5 * (run.points.length - 1)))
  expect(place(line, 0, 0)).toEqual(run.points[0])
  expect(place(line, Infinity, 0)).toEqual(run.points.at(-1)!)
  for (let i = 0; i < run.points.length; i++) {
    expect(line[i * 10]).toBeCloseTo(run.points[i][0], 3)
    expect(line[i * 10 + 1]).toBeCloseTo(run.points[i][1], 3)
  }
  for (const sign of [-1, 1]) {
    const points = smooth([
      [1, 0],
      [1, sign * 60],
    ])
    expect(place(points, 30, 5)).toEqual([1 - sign * 5, sign * 30])
  }
})

describe.skipIf(!made)('the downhill line on Mount Isola', () => {
  test('the board gets going on the first pitch and carries speed across the finish', () => {
    const { game, begin, follow, distance } = rider!
    const length = distance.at(-1)!
    begin()
    let clean = 0,
      first = Infinity,
      slowest = Infinity
    const down = follow(30, (s) => {
      const { speed, clock } = game.hud
      for (const [event, , peak] of game.events) if (event === E.carve && Math.abs(peak) > 0.75) clean++
      if (speed * 3.6 >= 30) first = Math.min(first, clock)
      if (s > length - 130) slowest = Math.min(slowest, speed * 3.6)
      const { fox } = game.way
      return [fox.x, fox.z]
    })
    expect(down).toMatchObject({ falls: 0, reached: true, brushes: 0, boarded: false })
    expect(first).toBeLessThan(7)
    expect(clean).toBeGreaterThanOrEqual(5)
    expect(slowest).toBeGreaterThan(30)
    expect(game.hud.speed * 3.6).toBeGreaterThan(30)
  })

  test.each(['fox', 'pairs'])('the board keeps speed past the first lift when aiming for the %s', (aim) => {
    const { game, begin, follow, pairs } = rider!
    begin()
    let last = Infinity,
      rise = 0,
      low = Infinity
    const down = follow(30, (s) => {
      const { x, z, speed } = game.hud
      if (s >= 150 && s <= 380) {
        const height = heightAt(resort, x, z)
        rise += Math.max(0, height - last)
        last = height
        low = Math.min(low, speed * 3.6)
      }
      const { fox } = game.way
      return aim === 'pairs' ? pairs(s) : [fox.x, fox.z]
    })
    expect(down).toMatchObject({ falls: 0, reached: true, brushes: 0, boarded: false })
    expect(last).toBeFinite()
    expect(low).toBeGreaterThan(30)
    expect(rise).toBe(0)
  })

  test.each([9, 12.5, 16, 30])('taking a tight line through the prints still clears the trees at %p', (speed) => {
    const { game, begin, follow } = rider!
    begin()
    const result = follow(speed, (s) => place(line, s + 6 + 0.35 * game.hud.speed, 0))
    expect(result).toMatchObject({ falls: 0, reached: true, brushes: 0, boarded: false })
  })

  test('every metre goes downhill, from a steep start to an open finish above the lift', () => {
    const { distance, finish, line } = rider!
    const length = distance.at(-1)!
    const height = (s: number) => heightAt(resort, ...place(line, s, 0))
    let rise = 0
    for (let i = 0; i < length; i++) rise += Math.max(0, height(i + 1) - height(i))
    expect(rise).toBe(0)
    expect(height(0) - height(50)).toBeGreaterThan(10)
    const lift = resort.names.find((n) => n.text === run.to && n.lift)!.from
    expect(Math.hypot(finish[0] - lift.x, finish[1] - lift.z)).toBeGreaterThan(80)
  })

  test('several stretches take the fox between the trunks', () => {
    const { woods, visits } = forest(resort)(line)
    expect(woods).toBeGreaterThan(360)
    expect(visits).toBeGreaterThanOrEqual(3)
  })

  test('the line crosses powder and groomed snow and stays clear of the lift machinery', () => {
    let powder = 0
    const points = rider!.distance
    const length = points.at(-1)!
    expect(length).toBeGreaterThan(1600)
    expect(length).toBeLessThan(1610)
    expect(heightAt(resort, ...run.points[0]) - heightAt(resort, ...run.points.at(-1)!)).toBeGreaterThan(390)
    const ends = resort.lifts.flatMap((l) => [0, 1].map((k) => ({ p: platform(l, k), local: liftAxes(l, k).local })))
    let room = Infinity
    // A tower or a hut can be between two of the fox's steps.
    for (let s = 0; s <= length; s += 0.5) {
      const [x, z] = place(line, s, 0)
      if (pressedAt(resort, x, z) < 0.4) powder += 0.5
      for (const { p, local } of ends) {
        const [u, v] = local(x, z)
        room = Math.min(room, Math.max(p.left - u, u - p.right, p.rear - v, v - p.front))
        if (p.hut[0])
          room = Math.min(room, Math.max(Math.abs(u - p.hut[0]) - p.walls[2], Math.abs(v - p.hut[1]) - p.walls[3]))
      }
      for (const l of resort.lifts) {
        for (const t of l.towers) room = Math.min(room, Math.hypot(x - t.x, z - t.z) - padRadius(l))
      }
    }
    expect(room).toBeGreaterThan(3)
    expect(powder).toBeGreaterThan(470)
    expect(length - powder).toBeGreaterThan(1100)
  })

  test('both choices have room for a board and sit just above the snow', () => {
    const birds = perches(run, resort)
    expect(birds.length).toBe(30 * 3)
    const { x, z } = resort.trees
    let close = Infinity
    for (let i = 0; i < birds.length; i += 3) {
      const [a, y, b] = birds.subarray(i, i + 3)
      expect(y - heightAt(resort, a, b)).toBeCloseTo(1.15, 2)
      for (let k = 0; k < x.length; k++) {
        if (Math.abs(x[k] - a) > 10) continue
        close = Math.min(close, Math.hypot(a - x[k], b - z[k]))
      }
    }
    expect(close).toBeGreaterThan(3)
  })

  test.each([9, 12.5, 16])('reaches the open finish, braking above %p m/s on the straights', (most) => {
    rider!.begin()
    const result = rider!.follow(most)
    expect(result).toMatchObject({ falls: 0, reached: true, brushes: 0, boarded: false })
    expect(result.off).toBeLessThan(6)
    expect(result.seconds).toBeLessThan(260)
  })
})

describe.skipIf(!made)('birds on a fox run', () => {
  test('a broken line or an incomplete bird cannot start a run or leave birds behind', () => {
    const { game, birds, finish, start } = rider!
    game.startHill(start.x, start.z, start.dir)
    for (const bad of [
      line.slice(0, 2),
      line.slice(0, 5),
      new Float32Array(1026),
      line.with(2, NaN),
      new Float32Array(4),
    ]) {
      expect(game.foxRun(bad, birds, finish)).toBe(0)
    }
    for (const bad of [birds.slice(1), birds.with(3, Infinity), new Float32Array(49 * 3)])
      expect(game.foxRun(line, bad, finish)).toBe(0)
    expect(game.foxRun(line, birds, [NaN, 0])).toBe(0)
    expect(game.way.on).toBe(false)
    expect(game.foxRun(line, birds, finish)).toBe(30)
    expect(game.foxRun(line, birds, finish)).toBe(0)
    expect(game.way.long).toBeCloseTo(rider!.distance.at(-1)!, 2)
  })

  test('they wait even if the mountain bends back to the south', () => {
    const { game, begin, follow } = rider!
    expect(begin()).toBe(30)
    expect(game.way.waiting).toBe(30)
    expect(follow(12.5, rider!.singles).flock).toBe(10)
    expect(game.foxScore().distance).toBeGreaterThan(1500)
  })

  test.each([9, 12.5, 16, 30])('a detour for each pair gathers all twenty birds at %p', (speed) => {
    const { game, begin, follow, pairs } = rider!
    begin()
    let caught = 0,
      earned = 0
    const result = follow(speed, (s) => {
      for (const [k, , clean] of game.events) {
        if (k === E.bird && !clean) caught++
        if (k === E.bird && clean) earned++
      }
      return pairs(s)
    })
    expect(result).toMatchObject({ falls: 0, reached: true, brushes: 0 })
    expect(caught).toBe(20)
    expect(result.flock).toBe(caught + earned)
    expect(game.foxScore().tracks).toBeGreaterThan(0)
  })

  test('the flock stops at forty while the rest keep waiting', () => {
    const { game, birds, begin, step } = rider!
    const crowd = new Float32Array(48 * 3)
    for (let i = 0; i < 48; i++) crowd.set(birds.subarray(0, 3), 3 * i)
    expect(begin(undefined, crowd)).toBe(48)
    for (let i = 0; i < 20 * 60 && game.hud.flock < 40; i++) {
      const h = game.hud
      const dir = Math.atan2(birds[0] - h.x, h.z - birds[2])
      step(Math.sin(dir - h.dir) * 2)
    }
    expect(game.hud.flock).toBe(40)
    expect(game.way.waiting).toBe(8)
    expect(game.e.jp_fox_bonus(game.hud.flock)).toBe(80)
  })

  test('a bird waits beside a stationary rider', () => {
    const { game, birds, begin, step, start } = rider!
    begin({ x: birds[0], z: birds[2], dir: start.dir })
    for (let i = 0; i < 180; i++) step(0, true)
    expect(game.hud.speed).toBeLessThan(4)
    expect(game.hud.flock).toBe(0)
    expect(game.way.waiting).toBe(30)
  })

  test('waiting birds face the rider on bends that run back up the map', () => {
    const { game, from, begin } = rider!
    for (const [at] of run.spots) {
      begin(from(at - 30))
      game.frame(0, 0, 0, 0, 390 / 844, 300, 1)
      const first = game.draws.slice(D.counts, D.counts + 21).reduce((a, b) => a + b, 0)
      let visible = 0
      for (let i = first; i < first + game.draws[D.counts + 21]; i++) {
        const [x, , z, , yaw, waiting] = game.inst.subarray(i * 8, i * 8 + 8)
        const dx = game.hud.x - game.uni[U.org] - x,
          dz = game.hud.z - game.uni[U.org + 2] - z,
          d = Math.hypot(dx, dz)
        if (!waiting || d > 40) continue
        // The beak points along -Z before the turn in the vertex shader.
        expect((-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d).toBeGreaterThan(0.82)
        visible++
      }
      expect(visible).toBe(3)
    }
  })

  test('a free ride clears the run and the valley cannot start it', () => {
    const { game, begin, step, birds, finish } = rider!
    begin()
    game.startHill()
    step()
    expect(game.way.on).toBe(false)
    expect(game.way.waiting).toBe(0)
    expect(game.hud.flock).toBe(0)
    game.start(1, PRACTICE + CONTACT)
    expect(game.foxRun(line, birds, finish)).toBe(0)
    expect(game.way.on).toBe(false)
  })
})

describe.skipIf(!made)('losing birds and earning them back', () => {
  test.each([1, 5, 6, 40])('a fall with %p birds loses half, rounded up, and they wait ahead', (n) => {
    const { game, hit, step, nearest } = rider!
    const { before, after, lost, along } = hit(169, n, [-329.5, 65])
    expect(before).toBe(n)
    expect(lost).toBe(Math.ceil(n / 2))
    expect(after).toBe(n - lost)
    expect(game.way.waiting).toBe(0)
    for (let i = 0; i < 60; i++) step()
    expect(game.way.waiting).toBe(0)
    for (let i = 0; i < 60; i++) step()
    const landed = game.foxBirds().filter((b) => b.state === 1)
    expect(landed).toHaveLength(lost)
    expect(game.hud.flock).toBe(after)
    expect(new Set(landed.map((b) => b.x + ',' + b.z)).size).toBe(lost)
    for (const { x, y, z } of landed) {
      const p = nearest(x, z)
      expect(p.along - along).toBeGreaterThan(35)
      expect(p.along - along).toBeLessThan(100)
      expect(p.d).toBeLessThan(2.05)
      expect(y - heightAt(resort, x, z)).toBeCloseTo(1.15, 1)
    }
  })

  test.each([12, 370, 1310])('a missed flip at %p costs points once, even without birds', (takeoff) => {
    const { game, begin, drive } = rider!
    begin()
    let brake = false,
      jumped = false,
      crashes = 0,
      cost = 0
    for (let i = 0; i < 180 * 60 && game.way.on && game.way.along < takeoff + 35; i++) {
      const h = game.hud,
        { along, fox } = game.way
      const angle = turn(Math.atan2(fox.x - h.x, h.z - fox.z) - h.dir)
      const flat = along >= takeoff - 5 && along <= takeoff + 22
      brake = !flat && h.speed > (brake ? 11.2 : 12.5) && Math.abs(angle) < (brake ? 0.14 : 0.08)
      const flick = !jumped && along >= takeoff
      if (flick) jumped = true
      drive(flat ? 0 : Math.min(1, Math.max(-1, angle * 2.2)), brake ? 2 : 0, brake ? GRAB : flick ? 3 : 0)
      for (const [k, lost, , points] of game.events) {
        if (k !== E.crash) continue
        crashes++
        const net = game.hud.score
        const score = game.foxScore()
        const before = score.distance + score.tracks + score.carves + score.tricks
        cost = Math.min(before, Math.max(500, Math.ceil((before * 15) / 100)))
        expect(points).toBe(-cost)
        expect(net).toBe(before - cost)
        expect(game.foxHold).toBe(0)
        expect(score.sections.reduce((a, b) => a + b, 0)).toBe(net)
        expect(lost).toBe(Math.ceil(h.flock / 2))
        if (takeoff === 12) {
          expect(lost).toBe(0)
          expect(net).toBe(0)
        } else if (takeoff === 370) {
          expect(cost).toBe(500)
          expect(score.sections[1]).toBeLessThan(0)
        } else {
          expect(cost).toBeGreaterThan(750)
          expect(score.sections[3]).toBeLessThan(0)
        }
      }
    }
    expect(crashes).toBe(1)
    expect(game.foxScore().lost).toBe(cost)
    begin()
    expect(game.foxScore().lost).toBe(0)
  })

  test('riding back onto the line picks the lost birds up again', () => {
    const { game, hit, follow, step } = rider!
    const { after, along } = hit(169, 5, [-329.5, 65])
    step() // Leave the frame that told us about the fall.
    // Take the two on the same side of the tracks.
    const result = follow(
      16,
      (s) => (s < along + 48 ? place(line, s < along + 38 ? along + 40 : along + 50, 2) : null),
      9,
    )
    expect(result.falls).toBe(0)
    expect(result.flock).toBeGreaterThanOrEqual(after + 2)
    expect(game.way.waiting).toBeLessThanOrEqual(1)
  })

  test('a fall on the last bend leaves the birds ahead of the rider and before the finish', () => {
    const { game, hit, step, nearest, distance } = rider!
    const { before, along } = hit(1553, 5, [871, -189])
    expect(before).toBe(5)
    expect(along).toBeGreaterThan(distance.at(-1)! - 60)
    for (let i = 0; i < 120; i++) step()
    const landed = game.foxBirds().filter((b) => b.state === 1)
    expect(landed).toHaveLength(3)
    for (const { x, z } of landed) {
      const p = nearest(x, z)
      expect(p.along).toBeGreaterThan(along)
      expect(p.along).toBeLessThanOrEqual(distance.at(-1)! - 14.9)
    }
  })

  test.each([
    [0.8, [3, 6]],
    [0.64, [5, 8]],
    [0.55, []],
  ] as const)('one bird per three clean carves at %p steering', (lean, awards) => {
    const { game, begin, from, step } = rider!
    begin(from(360), new Float32Array())
    const given: number[] = []
    let turns = 0,
      paid = 0
    for (let j = 0; j < 14 * 60; j++) {
      step(j < 180 ? 0 : ((Math.floor((j - 180) / 78) % 2) * 2 - 1) * lean)
      for (const [code, count, clean, points] of game.events) {
        if (code === E.carve || code === E.slash) {
          if (code === E.carve) turns++
          if (code === E.carve && Math.abs(clean) <= 0.75) expect(points).toBe(0)
          paid += points
        }
        if (code === E.bird) {
          expect(clean).toBe(3)
          expect(count).toBe(given.length + 1)
          given.push(game.hud.chain)
        }
      }
    }
    expect(turns).toBeGreaterThanOrEqual(7)
    expect(given).toEqual([...awards])
    expect(game.hud.flock).toBe(awards.length)
    expect(game.foxScore().carves).toBe(paid)
    if (awards.length) expect(paid).toBeGreaterThan(0)
  })
})

function trace(tight: boolean) {
  const { game, begin, follow, pairs } = rider!
  begin()
  const result = follow(9, (s) => (tight ? place(line, s + 6 + 0.35 * game.hud.speed, 0) : pairs(s)))
  expect(result).toMatchObject({ falls: 0, reached: true })
  return { ...game.foxScore(), points: game.hud.score, birds: game.hud.flock }
}
function jump(s: number, flags: number, flock = 0) {
  const { game, begin, from, drive } = rider!
  const [x, z] = place(line, s + 10, 0)
  const birds = new Float32Array(flock * 3)
  for (let i = 0; i < flock; i++) birds.set([x, heightAt(resort, x, z) + 1.15, z], i * 3)
  begin(from(s), birds)
  const landed: number[] = []
  let pops = 0,
    falls = 0
  for (let i = 0; i < 330; i++) {
    const h = game.hud,
      f = game.way.fox
    const angle = turn(Math.atan2(f.x - h.x, h.z - f.z) - h.dir)
    drive(i < 148 ? Math.max(-1, Math.min(1, angle * 2.2)) : 0, 0, i === 210 ? flags : 0)
    for (const [k, , , points] of game.events) {
      if (k === E.trick) landed.push(points)
      if (k === E.pop) pops++
      if (k === E.crash) falls++
    }
  }
  expect(pops).toBe(1)
  expect(game.foxScore().tricks).toBe(landed.reduce((sum, n) => sum + n, 0))
  return { landed, falls }
}

describe.skipIf(!made)('a score for the fox run', () => {
  test('following the bends earns linked carves on the piste and through the powder', () => {
    const { game, begin, follow } = rider!
    begin()
    let linked = 0,
      powder = 0,
      paid = 0
    const down = follow(30, (s) => {
      for (const [code, , , points] of game.events) {
        if (code !== E.carve || !points) continue
        paid += points
        if (game.hud.groom < 0.4) powder++
        if (game.way.bends >= 2 && points >= 200) linked++
      }
      return place(line, s + 6 + 0.35 * game.hud.speed, 0)
    })
    expect(down).toMatchObject({ falls: 0, reached: true, brushes: 0 })
    expect(powder).toBeGreaterThan(0)
    expect(linked).toBeGreaterThan(0)
    expect(game.foxScore().carves).toBe(paid)
  })

  test('changing edges across straight prints cannot earn the bonus for a bend', () => {
    const { game, from, step } = rider!
    const { x, z, dir } = from(360)
    const end: [number, number] = [x + 320 * Math.sin(dir), z - 320 * Math.cos(dir)]
    game.startHill(x, z, dir)
    game.foxRun(new Float32Array([x, z, ...end]), new Float32Array(), end)
    let paid = 0
    for (let j = 0; j < 14 * 60; j++) {
      step(j < 180 ? 0 : ((Math.floor((j - 180) / 78) % 2) * 2 - 1) * 0.8)
      for (const [code, , , points] of game.events) {
        if (code !== E.carve || !points) continue
        expect(game.way.bends).toBe(0)
        paid += points
      }
    }
    expect(paid).toBeGreaterThan(0)
    expect(game.foxScore().carves).toBe(paid)
  })

  test('staying close beats collecting every pair at the same pace', () => {
    const close = trace(true)
    const wide = trace(false)
    expect(close.birds).toBeLessThan(wide.birds)
    expect(close.points).toBeGreaterThan(wide.points)
    expect(close.tracks).toBeGreaterThan(wide.tracks)
    expect(close.accuracy).toBeGreaterThan(90)
    expect(wide.accuracy).toBeLessThan(75)
    for (const ride of [close, wide]) {
      expect(ride.carves).toBeGreaterThan(0)
      expect(ride.distance + ride.tracks + ride.carves + ride.tricks).toBe(ride.points)
      expect(ride.tricks).toBe(0)
    }
  })

  test('landing spins between the turns pays more than the same line without them', () => {
    const { game, begin, drive, nearest } = rider!
    const ride = (spins: boolean) => {
      begin()
      // Let the board flatten before the next bend. Keep both stretches of trees for steering.
      const places = [14, 330, 609, 1330]
      let at = -1,
        landed = 0,
        carves = 0,
        tricks = 0,
        switched = 0,
        falls = 0
      for (let i = 0; i < 180 * 60 && game.way.on && !game.way.home; i++) {
        const h = game.hud
        const p = nearest(h.x, h.z, at)
        at = p.at
        const [x, z] = place(line, p.along + 6 + 0.35 * h.speed, 0)
        const angle = turn(Math.atan2(x - h.x, h.z - z) - h.dir)
        const jump =
          spins &&
          places.length > 0 &&
          p.along >= places[0] &&
          Math.abs(h.lean) < 0.15 &&
          p.d < 1.65 &&
          Math.abs(angle) < 0.2 &&
          h.speed > 7
        const flags = jump ? (places.length % 2 ? 9 : 17) : 0
        if (jump) places.shift()
        drive(Math.min(1, Math.max(-1, angle * 2.2)), 0, flags)
        for (const [code, , side, points] of game.events) {
          if (code === E.trick) {
            landed++
            tricks += points
          }
          if (code === E.carve || code === E.slash) carves += points
          if (code === E.carve && side < 0 && points) switched++
          if (code === E.crash) falls++
        }
      }
      expect(game.way.home).toBe(true)
      expect(falls).toBe(0)
      expect(landed).toBe(spins ? 4 : 0)
      expect(game.foxScore()).toMatchObject({ carves, tricks })
      if (spins) {
        expect(tricks).toBeGreaterThanOrEqual(200)
        expect(switched).toBeGreaterThan(0)
      }
      return game.hud.score
    }
    expect(ride(true)).toBeGreaterThan(ride(false))
  })

  test('only new metres earn distance and the finish freezes every part of the score', () => {
    const { game, begin, from, step, follow } = rider!
    begin(from(1470))
    expect(game.hud.score).toBeLessThan(5)
    expect(follow(12.5).reached).toBe(true)
    for (let i = 0; i < 5; i++) step()
    expect(game.way.home).toBe(true)
    const at = game.foxScore()
    const points = game.hud.score
    expect(points).toBeGreaterThan(100)
    expect(at.distance).toBeLessThan(160)
    for (let i = 0; i < 720; i++) step(i % 2 ? -1 : 1)
    expect(game.foxScore()).toEqual(at)
    expect(game.hud.score).toBe(points)
    begin()
    expect(game.hud.score).toBe(0)
    expect(game.foxScore()).toMatchObject({ carves: 0, tricks: 0, accuracy: 0 })
    game.startHill()
    for (let i = 0; i < 360; i++) step()
    expect(game.hud.score).toBe(0)
  })

  test('three birds add exactly three points to a 180 on the prints', () => {
    expect(jump(0, 9, 3)).toEqual({ landed: [53], falls: 0 })
  })

  test('a 180 landing on the prints pays twice the usual 25. A hop or a failed flip earns nothing', () => {
    expect(jump(0, 9)).toEqual({ landed: [50], falls: 0 })
    expect(jump(0, 17)).toEqual({ landed: [50], falls: 0 })
    const wide = jump(300, 9)
    expect(wide.landed[0]).toBeGreaterThanOrEqual(25)
    expect(wide.landed[0]).toBeLessThan(50)
    expect(jump(0, 1)).toEqual({ landed: [], falls: 0 })
    expect(jump(0, 3)).toEqual({ landed: [], falls: 1 })
  })
})

describe.skipIf(!made)('the tracks in the snow', () => {
  test('the last prints stay under the fox and the older ones stay put through a turn', () => {
    const { game, begin, from, step } = rider!
    const prints = () => {
      game.frame(0, 0, 0, 0, 390 / 844, 300, 1)
      const [x, y, z] = game.uni.subarray(U.org, U.org + 3)
      const n = game.foxTracks()
      const v = game.stage
      const points = new Map<number, number[]>()
      expect(n).toBeGreaterThan(10)
      expect(n).toBeLessThan(260)
      for (let i = 0; i < n * 6; i += 12) {
        const s = v[i + 4]
        const [a, b] = place(line, s, 0)
        expect(v[i + 5]).toBeGreaterThanOrEqual(0)
        expect(v[i + 5]).toBeLessThanOrEqual(1)
        const left = v[i] + x,
          near = v[i + 2] + z
        const right = v[i + 6] + x,
          far = v[i + 8] + z
        expect(Math.hypot((left + right) * 0.5 - a, (near + far) * 0.5 - b)).toBeLessThan(0.02)
        expect(Math.abs(y + v[i + 1] - heightAt(resort, left, near))).toBeLessThan(0.15)
        points.set(s, [left, near])
      }
      expect([...points.keys()].at(-1)).toBeCloseTo(game.way.fox.along, 3)
      return points
    }
    begin(from(470))
    const before = prints()
    for (let i = 0; i < 145; i++) step()
    const after = prints()
    let kept = 0
    for (const [s, [x, z]] of before) {
      const pair = after.get(s)
      if (!pair) continue
      expect(Math.hypot(pair[0] - x, pair[1] - z)).toBeLessThan(0.002)
      kept++
    }
    expect(kept).toBeGreaterThan(30)
  })

  test('the checks surround exactly the clearing that ends the ride, then both marks disappear', () => {
    const { game, begin, from, distance, finish, follow, step } = rider!
    begin(from(distance.at(-1)! - 48))
    game.frame(0, 0, 0, 0, 390 / 844, 300, 1)
    const [x, , z] = game.uni.subarray(U.org, U.org + 3)
    const n = game.foxTracks()
    expect(n).toBeLessThan(640)
    let marks = 0
    for (let i = 0; i < n * 6; i += 6) {
      const v = game.stage
      if (v[i + 5] >= 0) continue
      expect(Math.abs(Math.hypot(v[i] + x - finish[0], v[i + 2] + z - finish[1]) - 12)).toBeLessThan(0.5)
      marks++
    }
    expect(marks).toBeGreaterThan(100)
    follow(14)
    for (let i = 0; i < 5; i++) step()
    expect(game.way.home).toBe(true)
    expect(game.foxTracks()).toBe(0)
    begin()
    expect(game.foxTracks()).toBeGreaterThan(0)
    game.startHill()
    expect(game.foxTracks()).toBe(0)
  })
})

describe.skipIf(!made)('the fox shows the way', () => {
  test('the fox starts close enough to recognise and looks at the rider before setting off', () => {
    const { game, begin, step } = rider!
    begin()
    for (let i = 0; i < 36; i++) {
      const { fox } = game.way,
        dx = game.hud.x - fox.x,
        dz = game.hud.z - fox.z
      expect(Math.hypot(dx, dz)).toBeLessThan(6)
      expect(Math.abs(turn(fox.dir - Math.atan2(dx, -dz)))).toBeLessThan(0.35)
      expect(fox.beat).toBe(0)
      step()
    }
    for (let i = 0; i < 110; i++) step()
    expect(game.way.fox.along - game.way.along).toBeGreaterThan(10)
  })

  test('the first bird is still in reach after eight seconds getting ready to turn', () => {
    const { game, begin, step, follow } = rider!
    begin()
    for (let i = 0; i < 8 * 60; i++) step()
    const result = follow(
      12.5,
      () => {
        const { fox } = game.way
        return [fox.x, fox.z]
      },
      5,
    )
    expect(game.way.along).toBeGreaterThan(run.spots[0][0] + 10)
    expect(game.way.along).toBeLessThan(run.spots[1][0])
    expect(result).toMatchObject({ falls: 0, flock: 1 })
  })

  test('a rider who takes four seconds to steer can still see the fox', () => {
    const { game, begin, step, seen } = rider!
    begin()
    let most = 0
    for (let i = 0; i < 240; i++) {
      const { fox } = game.way,
        u = game.uni,
        p = seen([fox.x - u[U.org], fox.y + 0.55 - u[U.org + 1], fox.z - u[U.org + 2]])
      most = Math.max(most, Math.abs(p.x), Math.abs(p.y))
      step()
    }
    expect(most).toBeLessThan(0.8)
  })

  test('it arrives once, stays ahead and can be drawn on the mountain', () => {
    const { game, start, birds, finish, step, follow } = rider!
    game.startHill(start.x, start.z, start.dir)
    game.foxRun(line, birds, finish)
    step()
    expect(game.events.filter(([code]) => code === E.foxIn)).toHaveLength(1)
    game.frame(0, 0, 0, 0, 390 / 844, 300, 1)
    expect(game.draws[D.fox]).toBe(1)
    let samples = 0,
      least = Infinity,
      most = 0,
      ago = 0,
      behind = 0,
      error = 0,
      repeats = 0
    const result = follow(9, (s) => {
      const h = game.hud,
        w = game.way
      if (h.clock > 0.1) for (const [code] of game.events) if (code === E.foxIn) repeats++
      if (w.fox.along < ago) behind++
      ago = w.fox.along
      if (h.clock > 5 && w.long - s > 32) {
        const gap = w.fox.along - w.along
        least = Math.min(least, gap)
        most = Math.max(most, gap)
        // The visible board moves under the rider on a deep edge. Blood
        // measures the contact point in the simulation, before the pose.
        const contact = rider!.nearest(h.u, -h.world)
        error = Math.max(error, Math.abs(contact.along - w.along))
        samples++
      }
      return null
    })
    expect(result.reached).toBe(true)
    expect(samples).toBeGreaterThan(9000)
    expect(behind).toBe(0)
    expect(repeats).toBe(0)
    expect(least).toBeGreaterThan(8)
    expect(most).toBeLessThan(32)
    expect(error).toBeLessThan(0.1)
  })

  test.each([9, 12.5, 16])('a rider steering only for the fox gets to the finish at %p', (speed) => {
    const { game, begin, follow, choice } = rider!
    begin()
    const chances = run.spots.map(() => 0)
    let hints = 0
    const result = follow(speed, (s) => {
      for (const [event] of game.events) if (event === E.foxHint) hints++
      for (let i = 0; i < run.spots.length; i++) {
        const ahead = run.spots[i][0] - s
        if (ahead > 24 && ahead < 53 && choice(i)) chances[i]++
      }
      const { fox } = game.way
      return [fox.x, fox.z]
    })
    expect(result).toMatchObject({ reached: true, falls: 0, brushes: 0, boarded: false })
    // Cutting the bends behind the fox should miss a few perches.
    expect(result.flock).toBeGreaterThanOrEqual(4)
    expect(result.flock).toBeLessThan(9)
    expect(hints).toBe(0)
    // At least 1.4 seconds to see both options before committing to one.
    expect(Math.min(...chances)).toBeGreaterThanOrEqual(84)
  })

  test('the fox stays clear of the helmet and both tips stay in view when aiming for pairs on a phone', () => {
    const { game, begin, follow, pairs, seen } = rider!
    begin()
    let frames = 0,
      masked = 0,
      away = 0,
      gap = 0,
      longest = 0,
      tips = 0
    follow(9, (s) => {
      const { fox, long } = game.way
      if (long - s > 20) {
        frames++
        const u = game.uni,
          head = U.rider + 24,
          board = U.rider + 192
        const centre = seen([fox.x - u[U.org], fox.y + 0.55 - u[U.org + 1], fox.z - u[U.org + 2]])
        const helmet = seen([0, 4, 8].map((row) => u[head + row + 3] + 1.615 * u[head + row + 1]))
        if (centre.depth < 0 || Math.abs(centre.x) > 0.97 || Math.abs(centre.y) > 0.97) {
          gap++
          longest = Math.max(longest, gap)
          away++
        } else gap = 0
        if (Math.abs(helmet.x - centre.x) < 0.16 && centre.y < helmet.y + 0.065) masked++
        for (const side of [-1, 1]) {
          const tip = seen([0, 4, 8].map((row) => u[board + row + 3] + 0.81 * side * u[board + row]))
          tips = Math.max(tips, Math.abs(tip.x), Math.abs(tip.y))
        }
      }
      return pairs(s)
    })
    expect(frames).toBeGreaterThan(9000)
    expect(tips).toBeLessThan(0.9)
    expect(away / frames).toBeLessThan(0.01)
    expect(longest).toBeLessThan(45)
    expect(masked / frames).toBeLessThan(0.03)
  })

  test('the flying birds leave the fox in view and have room to beat their wings', () => {
    const { game, begin, follow, seen, pairs } = rider!
    begin()
    let frames = 0,
      n = 0,
      visible = 0,
      close = 0,
      masked = 0
    follow(12.5, (s) => {
      if (++n % 12 === 0 && game.hud.flock > 3) {
        frames++
        game.frame(0, 0, 0, 0, 390 / 844, 300, 1)
        const u = game.uni,
          f = game.way.fox,
          fox = seen([f.x - u[U.org], f.y + 0.55 - u[U.org + 1], f.z - u[U.org + 2]])
        // Bird is kind seven with three levels of detail. Read the actual flight past the shoulders.
        const first = game.draws.slice(D.counts, D.counts + 21).reduce((a, b) => a + b, 0)
        const others: { x: number; y: number; r: number }[] = []
        for (let i = first; i < first + game.draws[D.counts + 21]; i++) {
          const [a, b, c, scale, , glow] = game.inst.subarray(i * 8, i * 8 + 8)
          if (glow) continue
          const p = seen([a, b, c])
          if (p.depth < 0 || Math.abs(p.x) > 1 || Math.abs(p.y) > 0.95) continue
          visible++
          const r = (0.16 * scale) / (p.depth * u[U.basis + 3])
          const x = (p.x * 390) / 844
          for (const q of others) if (Math.hypot(x - q.x, p.y - q.y) < q.r + r) close++
          if (Math.hypot(x - (fox.x * 390) / 844, p.y - fox.y) < r + 0.03) masked++
          others.push({ x, y: p.y, r })
        }
      }
      return pairs(s)
    })
    expect(visible / frames).toBeGreaterThan(3)
    expect(close / visible).toBeLessThan(0.05)
    expect(masked / frames).toBeLessThan(0.03)
  })

  test('a thumb a quarter second behind the fox gets through the trees', () => {
    const result = rider!.lateThumb(true)
    expect(result.falls).toBe(0)
    expect(result.reached).toBe(true)
  })

  test.each([-1, 1])('a lost rider gets a direction after a second, then gets the sky back (%p)', (side) => {
    const { game, begin, start, step } = rider!
    // Turn far enough away to lose sight of the fox even as the steeper hill pulls the board downhill.
    begin({ ...start, dir: start.dir - 2 * side })
    const directions: number[] = []
    for (let i = 0; i < 300; i++) {
      const { x, z, dir } = game.hud
      const f = game.way.fox
      const angle = turn(Math.atan2(f.x - x, z - f.z) - dir)
      step(i < 135 ? 0 : Math.max(-1, Math.min(1, angle * 2.2)), i < 135)
      for (const [event, a] of game.events) if (event === E.foxHint) directions.push(a)
      if (i === 50) expect(directions).toEqual([])
      if (i === 134) expect(directions).toEqual([side])
    }
    expect(directions).toEqual([side, 0])
  })

  test('it waits for a rider who stops, faces them and never runs back', () => {
    const { game, begin, follow, step } = rider!
    begin()
    follow(12.5, undefined, 20)
    const at = game.way.fox.along
    for (let i = 0; i < 600; i++) step(0, true)
    const { fox } = game.way,
      h = game.hud
    expect(h.speed).toBeLessThan(0.1)
    expect(fox.along).toBeGreaterThanOrEqual(at)
    expect(fox.along - at).toBeLessThan(12)
    expect(fox.beat).toBe(0)
    expect(Math.abs(turn(fox.dir - Math.atan2(h.x - fox.x, fox.z - h.z)))).toBeLessThan(0.1)
  })

  test('leaving the line turns the run into a free ride without losing control', () => {
    const { game, start, birds, finish, step, follow } = rider!
    game.startHill(start.x, start.z, start.dir)
    // Let the line stop after 75 m and keep riding down the piste with the first bird.
    game.foxRun(line.slice(0, 32), birds, finish)
    step()
    let out = 0,
      flock = 0,
      last = 0,
      distance = 0
    follow(
      12.5,
      (s) => {
        const h = game.hud
        if (!out) flock = Math.max(flock, h.flock)
        for (const [code] of game.events)
          if (code === E.foxOut) {
            out++
            distance = Math.hypot(h.x - line[30], h.z - line[31])
            last = s
          }
        return null
      },
      90,
    )
    expect(out).toBe(1)
    expect(distance).toBeGreaterThan(249)
    expect(flock).toBeGreaterThan(0)
    expect(last).toBeGreaterThan(320)
    expect(game.way.on).toBe(false)
    expect(game.hud.flock).toBe(0)
    expect(game.hud.score).toBe(0)
    expect(game.way.waiting).toBe(0)
    game.frame(0, 0, 0, 0, 390 / 844, 300, 1)
    expect(game.draws[D.fox]).toBe(0)
  })

  test('taking a different lift ends the run when the rider boards', () => {
    const { game, begin, step } = rider!
    const l = resort.lifts.find((l) => l.name === 'No.3 Quad')!
    const { at } = liftAxes(l, 0)
    const [x, z, dir] = at(l.gauge / 2, -2, 0),
      [a, b] = at(l.gauge / 2, 24, 0)
    begin({ x, z, dir })
    expect(game.way.on).toBe(true)
    let out = 0
    for (let i = 0; i < 40 * 60 && game.hud.chair < 0; i++) {
      const [lean, brake] = toward(a, b)(game.hud)
      step(lean, brake)
      for (const [code] of game.events) if (code === E.foxOut) out++
    }
    expect(game.hud.chair).toBeGreaterThanOrEqual(0)
    expect(game.way.on).toBe(false)
    expect(out).toBe(1)
  })
})

// Leave the controls pressed during the count. The board should brake on its own.
function tally(seconds: number) {
  const { game, step } = rider!
  const homes: number[] = [],
    calls: number[] = [],
    times: number[] = []
  let ride = false,
    low = Infinity,
    high = 0,
    passed = false,
    moved = 0
  for (let i = 0; i < 60 * seconds; i++) {
    const h = game.hud
    for (const [code, n] of game.events) {
      if (code === E.home) {
        homes.push(n)
        passed = true
      }
      if (code === E.bird && passed) {
        calls.push(n)
        times.push(i / 60)
      }
    }
    if (passed) {
      low = Math.min(low, h.flock)
      high = Math.max(high, h.flock)
      if (i > 60 * 5) moved = Math.max(moved, h.speed)
    }
    if (h.chair >= 0) ride = true
    step(1)
  }
  const settled = game.foxBirds().filter((b) => b.state === 5)
  return { homes, calls, times, ride, settled, low, high, moved }
}

describe.skipIf(!made)('the finish above the No.4 Quad', () => {
  test('one count, one call per bird and no boarding while they settle', () => {
    const { game, begin, follow } = rider!
    begin()
    const result = follow(12.5, rider!.singles)
    expect(result.reached).toBe(true)
    const { homes, calls, times, ride, settled, low, high, moved } = tally(15)
    expect(homes).toEqual([10])
    expect(calls).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    for (let i = 1; i < times.length; i++) expect(Math.abs(times[i] - times[i - 1] - 0.25)).toBeLessThan(0.02)
    expect(game.way.home).toBe(true)
    expect(low).toBe(10)
    expect(high).toBe(10)
    expect(ride).toBe(false)
    expect(moved).toBeLessThan(0.1)
    expect(game.hud.following).toBe(0)
    expect(settled).toHaveLength(10)
    for (const { x, y, z } of settled) expect(y - heightAt(resort, x, z)).toBeCloseTo(0.15, 1)
    game.frame(0, 0, 0, 0, 390 / 844, 300, 1)
    expect(game.draws[D.fox]).toBe(1)
    const f = game.way.fox,
      u = game.uni
    const centre = rider!.seen([f.x - u[U.org], f.y + 0.55 - u[U.org + 1], f.z - u[U.org + 2]])
    expect(Math.abs(centre.x)).toBeLessThan(0.8)
    game.startHill()
    expect(game.way.home).toBe(false)
    expect(game.way.on).toBe(false)
    expect(game.foxBirds()).toHaveLength(0)
  })

  test.each([1, 40])('a finish at the foot of the steeper face still counts %p birds above 60 km/h', (n) => {
    // Keep the original finish for this stress test. The opposite slope
    // leads straight into the station too fast to stop before the wall.
    const { game, begin, step } = rider!
    const { x: a, z: b } = resort.names.find((n) => n.lift && n.text === run.to)!.from
    const x = 845,
      z = 75
    const here = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) here.set([878, heightAt(resort, 878, 42) + 1.15, 42], 3 * i)
    begin({ x, z, dir: Math.atan2(a - x, z - b) }, here, [a, b])
    for (let i = 0; i < 60 * 20 && !game.way.home; i++) {
      const h = game.hud
      step(2.2 * turn(Math.atan2(a - h.x, h.z - b) - h.dir))
    }
    expect(game.way.home).toBe(true)
    expect(game.hud.speed * 3.6).toBeGreaterThan(60)
    const result = tally(18)
    expect(result.homes).toEqual([n])
    expect(result.calls).toHaveLength(n)
    expect(result.settled).toHaveLength(n)
    expect(result.ride).toBe(false)
    expect(result.low).toBe(n)
    expect(result.high).toBe(n)
    expect(result.moved).toBeLessThan(0.15)
  })

  test('the lift entrance lies beyond the finish and no longer triggers it', () => {
    const { game, begin } = rider!
    begin(resort.names.find((n) => n.lift && n.text === run.to)!.from)
    expect(game.way.home).toBe(false)
  })

  test('standing in the clearing with no birds counts once and keeps the rider off the lift', () => {
    const { game, finish, birds, step } = rider!
    game.startHill(finish[0], finish[1], 0)
    game.foxRun(line, birds, finish)
    step()
    const { homes, ride, calls } = tally(25)
    expect(homes).toEqual([0])
    expect(calls).toHaveLength(0)
    expect(game.way.home).toBe(true)
    expect(ride).toBe(false)
    expect(game.onFoot).toBe(false)
  })
})

test('the two resorts offer fox runs and still open onto the free ride', () => {
  for (const name of ['rusutsu', 'hirafu']) {
    for (const search of ['?fox', '?fox=go', '?fox=daily', '?fox=any', '?live&fox'])
      expect(resortMode(name, search)).toBe('fox')
    for (const search of ['', '?live', '?foxes']) expect(resortMode(name, search)).toBe('resort')
  }
  expect(resortMode('other', '?fox')).toBe('resort')
  expect(RULES.fox.stats).toBe('rides')
})

test('the best score belongs to one run in this browser, and a tie is no record', () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
  values.set('japow-fox', '{"isola":10}')
  expect(keepBest('isola', 5, storage)).toEqual({ score: 5, best: 5, record: true })
  expect(values.get('japow-fox')).toBe('{"isola":10}')
  expect(keepBest('isola', 3, storage)).toEqual({ score: 3, best: 5, record: false })
  expect(keepBest('isola', 5, storage)).toEqual({ score: 5, best: 5, record: false })
  expect(keepBest('another', 0, storage)).toEqual({ score: 0, best: 0, record: false })
  expect(keepBest('another', 8, storage)).toEqual({ score: 8, best: 8, record: true })
  expect(keepBest('isola', 0, storage)).toEqual({ score: 0, best: 5, record: false })
  expect([...values.keys()]).toEqual(['japow-fox', 'japow-fox-score'])
  expect(keepBest('isola', 8145, storage)).toEqual({ score: 8145, best: 8145, record: true })
  expect(keepBest('isola', 6022, storage)).toEqual({ score: 6022, best: 8145, record: false })
  for (const bad of ['no', 'null', '[4]', '{"isola":"9"}', '{"isola":9007199254740992}', '{"isola":1.3}']) {
    values.set('japow-fox-score', bad)
    expect(keepBest('isola', 1, storage)).toEqual({ score: 1, best: 1, record: true })
    expect(values.get('japow-fox-score')).toBe('{"isola":1}')
  }
})

const blocked = () => {
  throw Error('Storage unavailable')
}
const getItem = () => '{"isola":10}'

test('blocked storage does not prevent a finish or discard a readable best', () => {
  expect(keepBest('isola', 0, { getItem: blocked, setItem: blocked })).toEqual({ score: 0, best: 0, record: false })
  expect(keepBest('isola', 6, { getItem: blocked, setItem: blocked })).toEqual({ score: 6, best: 6, record: true })
  expect(keepBest('isola', 4, { getItem, setItem: blocked })).toEqual({ score: 4, best: 10, record: false })
  expect(keepBest('isola', 11, { getItem, setItem: blocked })).toEqual({ score: 11, best: 11, record: true })
})
