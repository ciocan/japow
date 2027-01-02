import { expect, test } from 'bun:test'
import {
  BACK,
  E,
  FRONT,
  GRAB,
  JUMP,
  M,
  PRACTICE,
  RIDER_FLOATS,
  RIDING,
  RIGHT_FOOT,
  FORWARD_STANCE,
  RUN,
  SPIN_LEFT,
  SPIN_RIGHT,
  TRAINING,
} from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { sleevesOf } from './gloves'
import { clamp, loadGame, start } from './ride'

const game = await loadGame()
const tape = new Recorder(game)
const { grip, room, skin } = sleevesOf(game)

function jump(flick: number, hand: number, side: number, halfTurn = false, release = 0.82) {
  start(game, 4242, RUN + PRACTICE)
  tape.reset()
  let at = -1,
    sent = false,
    kind = 0,
    turned = false
  const frames = []
  for (let i = 0; i < 60 * 90; i++) {
    const h = game.hud
    if (i > 0 && at < 0 && h.metres > 200 && h.chunk === 4 && h.world % 60 > 27 && !h.air && h.tumble <= 0) at = i
    const steer = i === 0 || at >= 0 ? 0 : clamp(game.aim(13, true) * 3.2)
    // The first half turn puts the other foot forward for the melon.
    let flags = halfTurn && i === 30 ? JUMP : 0
    if (halfTurn && i > 30 && h.air > 0.03 && !turned) {
      turned = true
      flags = SPIN_LEFT
    }
    if (at >= 0) {
      if (i - at === 19 && h.air === 0) flags = JUMP
      if (h.air > 0.03 && !sent) {
        flags = flick
        sent = true
      }
    }
    game.build(3)
    game.build(3)
    game.frame(1 / 60, steer, sent && h.air > 0 && h.air < release ? 1 : 0, flags, 1.6, 330, 1, tape.at)
    const p = game.hud
    if (!sent) continue
    if (!p.air) {
      for (const [code, , b] of game.events) if (code === E.trick) kind = ((b % 10) + 10) % 10
      break
    }
    if (p.air > 0.15) frames.push({ ...grip(hand, side), ...room(hand) })
  }
  return { kind, frames }
}

for (const [name, flag] of [
  ['back', BACK],
  ['front', FRONT],
] as const)
  test(`the hips stay between the bindings as a ${name} flip comes round`, () => {
    const { frames } = jump(flag, 0, 1)
    expect(frames.length).toBeGreaterThan(30)
    // The binding centres are 26 cm to either side. The rider tucks above the deck.
    const along = Math.max(...frames.map((f) => Math.abs(f.hips[0])))
    const up = Math.min(...frames.map((f) => f.hips[1]))
    expect(along).toBeLessThan(0.26)
    expect(up).toBeGreaterThan(0.26)
  })

const cases = [
  ['Indy', 0, 1, 1, 1],
  ['Mute', SPIN_LEFT, 0, 1, 2],
  ['Stalefish', SPIN_RIGHT, 1, -1, 3],
  ['Melon', 0, 0, -1, 4],
] as const

for (const [name, flick, hand, side, expected] of cases) {
  test(name + ' holds the edge between thumb and fingers and releases before landing', () => {
    const { kind, frames } = jump(flick, hand, side, expected === 4)
    expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
    expect(kind).toBe(expected)
    const held = frames.filter((f) => f.gap < 0.008 && f.below > 0 && f.above > 0)
    // The sample spacing in the baked gloves is 8 mm. Allow half of that for the soft part of a glove.
    expect(Math.max(...frames.map((f) => f.overlap))).toBeLessThan(0.004)
    expect(held.length).toBeGreaterThan(5)
    expect(frames.at(-1)?.gap ?? 0).toBeGreaterThan(0.09)
  })
  test(name + ' also clears the base when the legs extend during a late hold', () => {
    const { kind, frames } = jump(flick, hand, side, expected === 4, 1.1)
    expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
    expect(kind).toBe(expected)
    expect(frames.some((f) => f.below > 0 && f.above > 0)).toBe(true)
    expect(Math.max(...frames.map((f) => f.overlap))).toBeLessThan(0.004)
  })
}

test('a backflip still rotating through the hold never grabs the board', () => {
  const { kind, frames } = jump(BACK, 0, 1)
  expect(kind).toBe(0)
  expect(frames.length).toBeGreaterThan(30)
  expect(Math.min(...frames.map((f) => f.gap))).toBeGreaterThan(0.09)
})

test('the gauntlet stays inside the sleeve when the wrist bends', () => {
  const { v, verts } = skin
  for (let hand = 0; hand < 2; hand++) {
    let count = 0
    for (let i = 0; i < verts * RIDER_FLOATS; i += RIDER_FLOATS) {
      if (v[i + 6] !== 3 || v[i + 9] !== hand) continue
      // The wrist is 26.2 cm from the elbow. Both gloves have the same cut.
      const along = ((Math.abs(v[i]) - 0.532) * 0.131 - (v[i + 1] - 0.974) * 0.157 + (v[i + 2] - 0.178) * 0.163) / 0.262
      if (along > -0.07) continue
      const upper = 4 + 2 * hand
      const follow = [v[i + 13], v[i + 14], 1 - v[i + 13] - v[i + 14]].reduce(
        (sum, w, k) => (v[i + 10 + k] === upper ? sum + w : sum),
        0,
      )
      expect(follow).toBeCloseTo(1, 5)
      count++
    }
    expect(count).toBeGreaterThan(20)
  }
})

// The trial ride has to earn the grab through contact. A hold without
// a reach can still make a landing awkward.
function reach(
  turn: number,
  hand: number,
  side: number,
  half = false,
  from = 0,
  release = 1.1,
  tiny = false,
  upward = Infinity,
  hz = 240,
  seed = 4242,
  setup = 0,
) {
  const swipe = Number.isFinite(upward)
  start(game, seed, TRAINING + RUN + setup + (swipe ? RIDING : PRACTICE))
  tape.reset()
  let kind = 0,
    held = 0
  const frames = []
  for (let i = 0; i < 15 * hz; i++) {
    const h = game.hud,
      alt = !tiny && h.metres <= 131
    // Set up switch with the board flat, before the next carve.
    const pop = half ? 2 * hz : Math.round((688 * hz) / 240)
    const flag =
      (i === pop && (half || tiny) ? JUMP + (half ? SPIN_LEFT : 0) : 0) |
      (i === Math.round((2406 * hz) / 240) && !tiny ? turn : 0)
    const hold = !alt && h.air > from && h.air < release ? 1 : 0
    game.build(3)
    game.build(3)
    game.frame(
      1 / hz,
      !tiny && h.air === 0 ? clamp(game.aim(13, true) * 3.2) : 0,
      hold,
      flag | (h.air > upward && hold ? GRAB : 0),
      1.6,
      330,
      1,
      swipe ? tape.at : undefined,
    )
    if (i > 1.25 * hz && !alt && game.hud.air > 0) {
      const p = grip(hand, side)
      const m = game.motion(),
        now = m[M.held],
        name = m[M.grip_kind]
      const arm = name !== 0 ? room(hand) : { space: Infinity, around: 0, inside: 0 }
      frames.push({ paid: now > held, name, ...arm, ...p })
      held = now
    } else if (frames.length) {
      for (const [code, , b] of game.events) if (code === E.trick) kind = ((b % 10) + 10) % 10
      break
    }
  }
  return { frames, kind }
}

test('holding through a short jump cannot earn a grab without touching the edge', () => {
  const { kind, frames } = reach(0, 1, 1, false, 0, 1.1, true)
  expect(frames.length).toBeGreaterThan(30)
  expect(frames.some((f) => f.gap < 0.008 && f.above && f.below)).toBe(false)
  expect(frames.some((f) => f.paid)).toBe(false)
  expect(kind).toBe(0)
})

for (const [name, flick, hand, side, expected] of cases) {
  test('an actual hold in practice earns ' + name + ' and a late reach does not', () => {
    for (const [from, release, intended] of [
      [0, 0.93, true],
      [0.2, 1.1, true],
      [0.4, 1.34, true],
      [0.97, 1.1, false],
    ] as const) {
      const { kind, frames } = reach(flick, hand, side, expected === 4, from, release)
      expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
      if (intended && side === 1) expect(Math.max(...frames.filter((f) => f.paid).map((f) => f.around))).toBeLessThan(0)
      const held = frames.filter((f) => f.gap < 0.008 && f.above && f.below)
      expect(Math.max(...frames.map((f) => f.overlap))).toBeLessThan(0.004)
      // Check every step. At 120 Hz a release can occur between two pictures.
      expect(frames.every((f) => !f.paid || (f.gap < 0.008 && f.above && f.below))).toBe(true)
      expect(held.length / 240 > 0.18).toBe(intended)
      expect(kind).toBe(intended ? expected : 0)
      expect(frames.at(-1)?.gap ?? 0).toBeGreaterThan(0.09)
    }
  })
}
for (const spin of [0, SPIN_LEFT, SPIN_RIGHT])
  test('an upward reach holds a Japan around the front knee with spin ' + spin, () => {
    const { kind, frames } = reach(spin, 0, 1, false, 0.15, 1.1, false, 0.21)
    expect(kind).toBe(5)
    const holding = frames.filter((f) => f.paid)
    expect(holding.length / 240).toBeGreaterThan(0.18)
    // The calf is 95 mm in radius. The wrist should hook inward around it.
    expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
    expect(Math.min(...holding.map((f) => f.around))).toBeGreaterThan(0.16)
    expect(Math.min(...holding.map((f) => f.inside))).toBeGreaterThan(0.07)
    expect(game.hud.skid).toBe(0)
    expect(tape.moves).toBeNull()
    expect(holding.every((f) => f.name === 5 && f.gap < 0.008 && f.above && f.below)).toBe(true)
    expect(Math.max(...frames.map((f) => f.overlap))).toBeLessThan(0.004)
    expect(frames.at(-1)?.gap ?? 0).toBeGreaterThan(0.09)
  })

test('a late change of hands cannot count time spent holding an Indy as a Japan', () => {
  const { kind, frames } = reach(0, 0, 1, false, 0.15, 1.1, false, 0.89)
  expect(frames.filter((f) => f.paid && f.name === 1).length / 240).toBeGreaterThan(0.18)
  expect(frames.some((f) => f.name === 5)).toBe(true)
  expect(kind).toBe(0)
})

test('a hold through touchdown lets go of the edge but costs balance even on a short jump', () => {
  for (const short of [true, false]) {
    const { kind, frames } = reach(0, 0, 1, false, 0, 2, short, 0.035)
    expect(kind).toBe(short ? 0 : 5)
    expect(game.hud.skid).toBeGreaterThan(0)
    expect(frames.at(-1)?.gap ?? 0).toBeGreaterThan(0.09)
  }
})

test('a command to let go ends a Japan even if a frame spans several steps', () => {
  for (const hz of [30, 60, 120]) {
    for (const [from, swipe, until] of [
      [0.14, 0.2, 1.1],
      [0.57, 0.71, 1.4],
    ]) {
      const { kind, frames } = reach(0, 0, 1, false, from, until, false, swipe, hz)
      expect(kind).toBe(5)
      expect(frames.every((f) => !f.paid || (f.above && f.below && f.gap < 0.008))).toBe(true)
      expect(game.hud.skid).toBe(0)
    }
  }
})

test('the front glove misses both knees as the legs extend on the shorter landing', () => {
  const { kind, frames } = reach(0, 0, 1, false, 0.15, 1.1, false, 0.21, 144, 3359)
  expect(kind).toBe(5)
  expect(frames.length / 144).toBeLessThan(1.3)
  expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
})

test('a late Stalefish and an early Mute release clear both legs through the spin', () => {
  for (const [turn, hand, side, from, to] of [
    [SPIN_LEFT, 0, 1, 0, 0.5608],
    [SPIN_RIGHT, 1, -1, 0.69, 1.178],
    [SPIN_RIGHT, 1, -1, 0.86, 1.47],
  ]) {
    const { frames } = reach(turn, hand, side, false, from, to)
    expect(frames.some((f) => f.name === (turn === SPIN_LEFT ? 2 : 3))).toBe(true)
    expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
    expect(Math.max(...frames.map((f) => f.overlap))).toBeLessThan(0.004)
  }
})

for (const [name, flick, hand, side, expected] of [...cases, ['Japan', 0, 0, 1, 5] as const])
  test(name + ' hooks the correct edge with the right foot first', () => {
    for (const setup of [RIGHT_FOOT, RIGHT_FOOT + FORWARD_STANCE]) {
      const japan = expected === 5
      const { kind, frames } = reach(
        flick,
        1 - hand,
        side,
        expected === 4,
        0.15,
        1.1,
        false,
        japan ? 0.21 : Infinity,
        240,
        4242,
        setup,
      )
      const held = frames.filter((f) => f.paid)
      expect(kind).toBe(expected)
      expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
      expect(held.length / 240).toBeGreaterThan(0.18)
      expect(held.every((f) => f.name === expected && f.gap < 0.008 && f.above && f.below)).toBe(true)
      if (japan) {
        expect(Math.min(...held.map((f) => f.around))).toBeGreaterThan(0.16)
        expect(Math.min(...held.map((f) => f.inside))).toBeGreaterThan(0.07)
      }
      expect(Math.max(...frames.map((f) => f.overlap))).toBeLessThan(0.004)
      expect(frames.at(-1)?.gap ?? 0).toBeGreaterThan(0.09)
    }
  })

test('the rear arm swings past the thigh on the way round for a Stalefish', () => {
  for (const setup of [RIGHT_FOOT, RIGHT_FOOT + FORWARD_STANCE]) {
    const { kind, frames } = reach(SPIN_RIGHT, 0, -1, false, 0.4, 1.34, false, Infinity, 240, 4242, setup)
    expect(kind).toBe(3)
    expect(Math.min(...frames.map((f) => f.space))).toBeGreaterThan(0.095)
    expect(Math.max(...frames.map((f) => f.overlap))).toBeLessThan(0.004)
  }
})
