import { describe, expect, test } from 'bun:test'
import { FOX_RUNS } from '../src/engine/fox-run'
import { BACK, E, FRONT, GRAB, JUMP, M, SPIN_LEFT, SPIN_RIGHT } from '../src/engine/module'
import { foxRider } from './fox'
import { sleevesOf } from './gloves'
import { made, turn } from './hill'

const run = FOX_RUNS[0]
const rider = made ? await foxRider(run) : null
const gloves = rider ? sleevesOf(rider.game) : null

// Let go of the edge before the gold arrows. Hold from the flick until
// the legs begin to open. Only the time with a glove on the edge counts.
function jump(move: number, release = 0, after = 0, reach = false) {
  const { game, begin, drive } = rider!
  begin()
  const lip = game.foxJumps[0]
  let start = -1000,
    brake = false,
    peak = 0,
    held = 0,
    air = 0,
    high = 0,
    falls = 0,
    pop = 0
  const moves: number[][] = []
  const grabs = [],
    misses = []
  const hands = []
  for (let i = 0; i < 60 * 28 && game.way.along < lip + 38; i++) {
    const h = game.hud,
      w = game.way,
      s = w.along
    const angle = turn(Math.atan2(w.fox.x - h.x, h.z - w.fox.z) - h.dir)
    const flat = s >= lip - 4.4
    if (start < 0 && s >= lip) start = i
    const age = (i - start) / 60
    const grab = age >= after && age < release
    brake = !flat && h.speed > (brake ? 11.2 : 12.5) && Math.abs(angle) < (brake ? 0.14 : 0.08)
    const action = i === start ? JUMP | move : grab && h.air > 0 && reach ? GRAB : 0
    drive(flat ? 0 : Math.min(1, Math.max(-1, angle * 2.2)), brake ? 2 : grab ? 1 : 0, brake ? GRAB : action)
    if (game.air > 0 && i >= start) {
      const m = game.motion()
      peak = Math.max(peak, Math.hypot(m[M.spin_rate], m[M.flip_rate]))
      const kind = m[M.grip_kind]
      if (kind && h.air >= 0.1) {
        const arm = kind === 1 || kind === 3 ? 1 : 0
        hands.push({
          paid: m[M.held] > held,
          ...gloves!.grip(arm, kind === 3 || kind === 4 ? -1 : 1),
          ...gloves!.room(arm),
        })
      }
      held = Math.max(held, m[M.held])
      air = Math.max(air, m[M.air])
      high = Math.max(high, m[M.y] - m[M.terrain])
    }
    for (const [k, a, b, pts] of game.events) {
      if (k === E.foxGrab) {
        expect(held).toBeGreaterThan(0.18)
        expect(game.air).toBeGreaterThan(0)
        grabs.push(a)
      }
      if (k === E.foxMiss) misses.push(a)
      if (k === E.pop) pop++
      if (k === E.crash) falls++
      if (k === E.trick) moves.push([a, b, pts])
    }
  }
  expect(pop).toBe(1)
  expect(peak).toBeLessThanOrEqual(10.201)
  expect(game.foxScore().tricks).toBe(moves.reduce((sum, m) => sum + m[2], 0))
  return { moves, air, held, falls, hands, high, grabs, misses }
}

describe.skipIf(!made)('air over a fox roll', () => {
  test('a held flick can land a full spin and a grab', () => {
    const quick = jump(SPIN_LEFT)
    expect(quick.moves[0].slice(0, 2)).toEqual([-1, 0])
    const both = jump(SPIN_LEFT, 0.68)
    expect(both.falls).toBe(0)
    expect(both.moves[0].slice(0, 2)).toEqual([-2, 2])
    expect(both.held).toBeGreaterThan(0.18)
    expect(both.air).toBeGreaterThan(quick.air)
    expect(both.high).toBeGreaterThan(quick.high)
    expect(both.moves[0][2]).toBeGreaterThan(quick.moves[0][2] * 4)
  })
  test('a spin, flip and grab can land together', () => {
    const both = jump(BACK | SPIN_RIGHT, 0.68)
    expect(both.falls).toBe(0)
    expect(both.moves[0].slice(0, 2)).toEqual([1, 13])
    expect(both.held).toBeGreaterThan(0.18)
    expect(jump(FRONT | SPIN_LEFT, 0.68).moves[0].slice(0, 2)).toEqual([-1, -8])
  })
  test.each([BACK, FRONT, BACK | SPIN_LEFT, BACK | SPIN_RIGHT, FRONT | SPIN_LEFT, FRONT | SPIN_RIGHT])(
    'the glove closes on the edge and clears the knees for %p',
    (move) => {
      const { hands } = jump(move, 0.68)
      const paid = hands.filter((f) => f.paid)
      expect(paid.length).toBeGreaterThan(10)
      expect(paid.every((f) => f.gap < 0.008 && f.above && f.below)).toBe(true)
      expect(Math.min(...hands.map((f) => f.space))).toBeGreaterThan(0.095)
      expect(Math.max(...hands.map((f) => f.overlap))).toBeLessThan(0.004)
      expect(hands.at(-1)!.gap).toBeGreaterThan(0.09)
    },
  )
  test('a brief hold can turn the board but cannot earn a grab', () => {
    const short = jump(SPIN_RIGHT, 0.32)
    expect(short.moves[0].slice(0, 2)).toEqual([2, 0])
    expect(short.held).toBeLessThan(0.18)
    expect(jump(SPIN_RIGHT, 2).moves).toEqual([])
  })
  test('the release cue needs a real grab and a late hand gets a warning', () => {
    const clean = jump(BACK | SPIN_RIGHT, 0.68)
    expect(clean.grabs).toEqual([3])
    expect(clean.misses).toEqual([])
    expect(jump(SPIN_RIGHT, 0.32).grabs).toEqual([])
    const late = jump(SPIN_LEFT, 2)
    expect(late.grabs).toEqual([2])
    expect(late.misses).toEqual([1])
    expect(late.moves).toEqual([])
  })
  test('a separate upward stroke reaches around the knee', () => {
    expect(jump(0, 0.68, 0, true).moves[0].slice(0, 2)).toEqual([0, 5])
  })
})

describe.skipIf(!made)('a right thumb at the arrows', () => {
  test('one clear diagonal can combine spin and flip, only on the approach', () => {
    const { game, begin, drive } = rider!
    const { e } = game
    const c = game.reserve(e.jp_controls_size()),
      thumb = game.reserve(e.jp_thumb_size())
    const down = (inAir = 0) => {
      e.jp_setup_controls(c, 1)
      e.jp_down(c, thumb, 1, inAir, 290, 400, 0)
      game.foxFlick(c)
    }
    function stroke(x: number, y: number, ms = 90, cancel = 0) {
      down()
      e.jp_right_up(c, 290 + x, 400 + y, ms, 0, cancel)
      return e.jp_input(c, thumb, 1 / 60, 0, 0, 0, 50) >>> 2
    }
    begin()
    expect(stroke(55, -57)).toBe(0)
    for (let i = 0; i < 60 * 20 && game.way.along < game.foxJumps[0] - 2; i++) {
      const h = game.hud,
        f = game.way.fox
      const a = turn(Math.atan2(f.x - h.x, h.z - f.z) - h.dir)
      drive(Math.min(1, Math.max(-1, a * 2.2)), 0, 0)
    }
    expect(stroke(55, -57)).toBe(JUMP | SPIN_RIGHT | BACK)
    expect(stroke(-49, 52)).toBe(JUMP | SPIN_LEFT | FRONT)
    expect(stroke(28, 28)).toBe(0)
    expect(stroke(66, 36)).toBe(0)
    expect(stroke(55, -57, 185)).toBe(0)
    expect(stroke(55, -57, 90, 1)).toBe(0)
    expect(stroke(-49, 3)).toBe(JUMP | SPIN_LEFT)
    expect(stroke(3, 50)).toBe(JUMP | FRONT)
    down()
    e.jp_drag(c, thumb, 1, 0, 232, 345, 82, 50)
    expect(e.jp_input(c, thumb, 1 / 60, 0, 1, 0, 50)).toBe(((JUMP | SPIN_LEFT | BACK) << 2) | 1)
    e.jp_drag(c, thumb, 1, 0, 360, 470, 104, 50)
    expect(e.jp_input(c, thumb, 1 / 60, 0, 1, 0, 50)).toBe(1)
    e.jp_right_up(c, 360, 470, 140, 0, 0)
    expect(e.jp_input(c, thumb, 1 / 60, 0, 0, 0, 50)).toBe(0)
    down(1)
    e.jp_drag(c, thumb, 1, 1, 232, 345, 82, 50)
    expect(e.jp_input(c, thumb, 1 / 60, 0, 1, 1, 50)).toBe(1)
  })
})

function link(flicks: [number, number, number?][], carve = false) {
  const { game, begin, drive } = rider!
  begin()
  let tick = -200,
    brake = false,
    next = 0,
    held = 0,
    cheers = 0
  const tricks = [],
    falls = []
  for (let i = 0; i < 60 * 28 && game.way.along < 193; i++) {
    const h = game.hud,
      w = game.way,
      s = w.along
    const angle = turn(Math.atan2(w.fox.x - h.x, h.z - w.fox.z) - h.dir)
    const [at, move, release = 0] = flicks[next] ?? [Infinity, 0, 0]
    const flat = s >= at - 4.4 || i - tick < 11
    let flags = 0
    if (s >= at) {
      tick = i
      flags = JUMP | move
      held = i + release
      next++
    }
    brake =
      !flat && h.air <= 0 && i - tick > 60 && h.speed > (brake ? 11.2 : 12.5) && Math.abs(angle) < (brake ? 0.14 : 0.08)
    const steering = carve && s >= 59 && s < 71 ? 1 : flat ? 0 : Math.min(1, Math.max(-1, angle * 2.2))
    drive(steering, brake ? 2 : i < held ? 1 : 0, brake ? GRAB : flags)
    for (const [k, , , points] of game.events) {
      if (k === E.trick) {
        tricks.push({ points, rate: game.hud.combo })
        expect(game.hud.comboLeft).toBeGreaterThan(0.99)
        expect(game.hud.comboLeft).toBeLessThanOrEqual(1)
      }
      if (k === E.foxJoy) cheers++
      if (k === E.crash) {
        falls.push(-points)
        expect(game.hud.combo).toBe(0)
        expect(game.hud.comboLeft).toBe(0)
      }
    }
  }
  expect(game.foxScore().tricks).toBe(tricks.reduce((n, t) => n + t.points, 0))
  expect(game.foxScore().lost).toBe(falls.reduce((n, p) => n + p, 0))
  return { tricks, falls, cheers }
}

describe.skipIf(!made)('linking tricks behind the fox', () => {
  const first: [number, number][] = [
    [21, SPIN_LEFT],
    [43, SPIN_RIGHT],
    [87, SPIN_LEFT],
  ]
  const flip = BACK | SPIN_RIGHT
  test('a different landing grows the chain up to three times the points', () => {
    const { tricks, falls, cheers } = link([...first, [133.25, flip, 41], [169, SPIN_RIGHT]])
    expect(tricks.map((t) => t.rate)).toEqual([1, 1.5, 2, 3, 3])
    expect(tricks[0].points).toBe(50)
    expect(tricks[1].points).toBe(75)
    expect(tricks[3].points).toBeGreaterThan(900)
    expect(falls).toEqual([])
    expect(cheers).toBe(3)
  })
  test('a repeat or holding on into the snow starts over', () => {
    const same = link([
      [21, SPIN_LEFT],
      [43, SPIN_RIGHT],
      [87, SPIN_RIGHT],
    ])
    expect(same.tricks.map((t) => t.rate)).toEqual([1, 1.5, 1])
    expect(link([...first, [133.25, flip, 120], [169, SPIN_RIGHT]]).tricks.map((t) => t.rate)).toEqual([1, 1.5, 2, 1])
  })
  test('a clean carve keeps the chain alive across a ten second gap', () => {
    const flicks: [number, number][] = [
      [21, SPIN_LEFT],
      [133.25, SPIN_RIGHT],
    ]
    expect(link(flicks).tricks.map((t) => t.rate)).toEqual([1, 1])
    expect(link(flicks, true).tricks.map((t) => t.rate)).toEqual([1, 1.5])
  })
  test('a missed flip ends the chain and the points come off once', () => {
    const { tricks, falls } = link([...first, [133.25, flip, 41], [169, BACK]])
    expect(tricks.at(-1)?.rate).toBe(3)
    expect(falls).toEqual([500])
  })
})
