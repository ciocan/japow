// Measure a real glove against the curved sidecut in the board's own frame.
// The label on a trick does not prove that the hand reached it.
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
  U,
} from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { clamp, loadGame, start } from './ride'

const game = await loadGame()
const tape = new Recorder(game)
const skin = game.body(0)

function handPoints(hand: number) {
  const points: number[][] = []
  for (let i = 0; i < skin.verts * RIDER_FLOATS; i += RIDER_FLOATS) {
    if (skin.v[i + 6] === 3 && skin.v[i + 10] === 14 + hand && skin.v[i + 13] === 1)
      points.push([...skin.v.subarray(i, i + 3)])
  }
  return points
}
const gloves = [handPoints(0), handPoints(1)]

const dot = (r: number[], p: number[]) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3]

function grip(hand: number, side: number) {
  const u = game.uni,
    b = U.rider + 16 * 12,
    m = U.rider + (14 + hand) * 12
  const to = (i: number, j: number) => u[b + i] * u[m + j] + u[b + i + 4] * u[m + j + 4] + u[b + i + 8] * u[m + j + 8]
  const row = (k: number) => [
    to(k, 0),
    to(k, 1),
    to(k, 2),
    to(k, 3) - u[b + k] * u[b + 3] - u[b + k + 4] * u[b + 7] - u[b + k + 8] * u[b + 11],
  ]
  const a = row(0),
    h = row(1),
    z = row(2)
  let gap = Infinity,
    overlap = 0,
    below = 0,
    above = 0
  for (const p of gloves[hand]) {
    const x = Math.abs(dot(a, p))
    if (x > 0.205) continue
    const top = 0.004 * (1 - x / 0.555),
      y = dot(h, p) - top,
      out = dot(z, p) * side - (0.1255 + 0.0245 * (x / 0.6) ** 2)
    gap = Math.min(gap, Math.hypot(out, y - clamp(y, -0.0115, 0)))
    if (y < -0.0115 && out < -0.008) below++
    if (y >= 0 && y < 0.008 && out < -0.008) above++
    // A soft surface can touch the top. It cannot reach the centre of the board from inside.
    if (y < -0.003 && y > -0.0085) overlap = Math.max(overlap, -out)
  }
  const hips = [0, 1, 2].map((axis) => {
    let x = 0
    for (let i = 0; i < 12; i += 4)
      x += u[b + i + axis] * (u[U.rider + i + 1] * 0.893 + u[U.rider + i + 3] - u[b + i + 3])
    return x
  })
  return { gap, overlap, below, above, hips }
}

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

// The cuff follows two bones. Check the finished sleeve and glove against
// the two capsules on each leg, including on the way out.
const sleeves: number[][] = [[], []]
for (let i = 0; i < skin.verts * RIDER_FLOATS; i += RIDER_FLOATS) {
  const bone = skin.v[i + 10]
  if (bone === 14 || bone === 3 || bone === 4) sleeves[0].push(i)
  if (bone === 15 || bone === 5 || bone === 6) sleeves[1].push(i)
}
function square(x: number, y: number, z: number, at: number[], to: number[]) {
  const dx = to[0] - at[0],
    dy = to[1] - at[1],
    dz = to[2] - at[2]
  x -= at[0]
  y -= at[1]
  z -= at[2]
  const d = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz), 0, 1)
  return (x - d * dx) ** 2 + (y - d * dy) ** 2 + (z - d * dz) ** 2
}

function room(hand: number) {
  const side = hand ? -1 : 1,
    shift = hand * 2
  const u = game.uni,
    v = skin.v
  function joint(bone: number, x: number, y: number, z: number) {
    const n = U.rider + 12 * bone
    return [0, 4, 8].map((k) => x * u[n + k] + y * u[n + k + 1] + z * u[n + k + 2] + u[n + k + 3])
  }
  const knee = joint(8 + shift, side * 0.2419, 0.4842, 0.1571),
    hip = joint(7 + shift, side * 0.09, 0.843, 0),
    ankle = joint(8 + shift, side * 0.26, 0.133, -0.02)
  const otherKnee = joint(10 - shift, -side * 0.2419, 0.4842, 0.1571),
    otherHip = joint(9 - shift, -side * 0.09, 0.843, 0),
    otherAnkle = joint(10 - shift, -side * 0.26, 0.133, -0.02)
  const elbow = joint(4 + shift, side * 0.401, 1.131, 0.015),
    wrist = joint(14 + hand, side * 0.532, 0.974, 0.178)
  let near = 2
  for (const i of sleeves[hand]) {
    let x = 0,
      y = 0,
      z = 0
    for (let l = 0; l < 3; l++) {
      const f = l === 2 ? 1 - v[i + 13] - v[i + 14] : v[i + 13 + l]
      if (!f) continue
      const n = U.rider + 12 * v[i + 10 + l]
      x += (v[i] * u[n] + v[i + 1] * u[n + 1] + v[i + 2] * u[n + 2] + u[n + 3]) * f
      y += (v[i] * u[n + 4] + v[i + 1] * u[n + 5] + v[i + 2] * u[n + 6] + u[n + 7]) * f
      z += (v[i] * u[n + 8] + v[i + 1] * u[n + 9] + v[i + 2] * u[n + 10] + u[n + 11]) * f
    }
    near = Math.min(
      near,
      square(x, y, z, knee, ankle),
      square(x, y, z, knee, hip),
      square(x, y, z, otherKnee, otherAnkle),
      square(x, y, z, otherKnee, otherHip),
    )
  }
  // Compare the elbow with the knee on the same side, along the deck.
  const along = (p: number[]) =>
    [0, 1, 2].reduce((d, axis) => d + (p[axis] - knee[axis]) * u[U.rider + 12 * 16 + axis * 4], 0)
  return { space: Math.sqrt(near), around: side * along(elbow), inside: side * (along(ankle) - along(wrist)) }
}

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
