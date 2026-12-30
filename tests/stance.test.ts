// Measure the manufactured boots, not just the angles selected in the menu.
// Both setups use the same stance width and the same 157 cm deck.
import { expect, test } from 'bun:test'
import {
  FORWARD_STANCE,
  JUMP,
  SPIN_LEFT,
  RIDER_FLOATS,
  PRACTICE,
  TRAINING,
  RIDING,
  RUN,
  U,
  M,
} from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { loadGame, start } from './ride'

const game = await loadGame(),
  tape = new Recorder(game)
const original = game.body(0),
  plain = original.v
const run = TRAINING + RUN + PRACTICE
const rad = Math.PI / 180
function measure(mode: number) {
  const v = plain.slice()
  const kit = game.fit(plain, mode)
  expect(kit.length).toBeGreaterThan(2000 * RIDER_FLOATS)
  v.set(kit, v.length - kit.length)
  return v
}

test('the forward stance moves the boots, straps, sole and paint together', () => {
  const stock = measure(run)
  expect(stock.every((n, i) => n === plain[i])).toBe(true)
  const v = measure(run + FORWARD_STANCE)
  const turned = [0, 0]
  let place = 0,
    paint = 0,
    deck = 0
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    if (v[i + 6] !== 4) {
      for (let k = 0; k < RIDER_FLOATS; k++) deck = Math.max(deck, Math.abs(v[i + k] - plain[i + k]))
      continue
    }
    const side = v[i] > 0 ? 1 : -1
    const beta = (side > 0 ? 27 : 9) * rad
    const a = beta - 0.26 * side
    const x = plain[i] - 0.26 * side,
      z = plain[i + 2]
    const change = (x: number, z: number) => [x * Math.cos(a) + z * Math.sin(a), z * Math.cos(a) - x * Math.sin(a)]
    const [u, w] = change(x, z),
      [nx, nz] = change(plain[i + 3], plain[i + 5])
    place = Math.max(
      place,
      Math.hypot(u - (v[i] - 0.26 * side), w - v[i + 2]),
      Math.hypot(nx - v[i + 3], nz - v[i + 5]),
    )
    paint = Math.max(paint, Math.abs(v[i + 8] + 0.26 * side - beta))
    if (Math.hypot(x, z) > 0.05) turned[side < 0 ? 1 : 0]++
  }
  expect(Math.min(...turned)).toBeGreaterThan(900)
  expect(place).toBeLessThan(0.000001)
  expect(paint).toBeLessThan(0.000001)
  expect(deck).toBe(0)
})

const bone = (b: number, x: number, y: number, z: number) =>
  [0, 1, 2].map((k) => {
    const f = game.uni,
      j = U.rider + b * 12 + 4 * k
    return f[j] * x + f[j + 1] * y + f[j + 2] * z + f[j + 3]
  })
function fromBoard(p: number[]) {
  const b = game.uni,
    i = U.rider + 16 * 12
  return [0, 1, 2].map((axis) => p.reduce((s, n, j) => s + (n - b[i + 4 * j + 3]) * b[i + 4 * j + axis], 0))
}
function ride(flag: number) {
  tape.reset()
  start(game, 4242, run + flag)
  const path: number[] = []
  let heel = 0,
    toe = 0,
    offset = 0,
    yaw = 0,
    n = 0,
    knee = 0
  for (let i = 0; i < 1800; i++) {
    game.build(6)
    game.frame(1 / 120, 0.55 * Math.sin(i / 64), 0, 0, 1.6, 330, 1, tape.at)
    const h = game.hud,
      p = game.motion()
    path.push(p[M.x], p[M.z], h.lean, h.score)
    if (h.tumble || h.air || h.grind) continue
    if (h.lean < -0.4) heel++
    if (h.lean > 0.4) toe++
    for (let j = 0; j < 2; j++) {
      const s = j === 0 ? 1 : -1
      const a = flag === 0 ? 0.26 * s : (j === 0 ? 27 : 9) * rad
      const [x, y, z] = fromBoard(bone(8 + 2 * j, 0.26 * s, 0.133, -0.02))
      offset = Math.max(offset, Math.hypot(x - 0.26 * s + 0.02 * Math.sin(a), y - 0.133, z + 0.02 * Math.cos(a)))
    }
    if (i < 30 || Math.abs(h.lean) > 0.25) continue
    const origin = bone(0, 0, 0, 0),
      front = bone(0, 0, 0, 1)
    const f = fromBoard(front),
      o = fromBoard(origin)
    yaw += Math.atan2(f[0] - o[0], f[2] - o[2])
    knee += fromBoard(bone(10, -0.2419, 0.4842, 0.1571))[0]
    n++
  }
  expect(tape.moves).toBeNull()
  expect(Math.min(heel, toe, n)).toBeGreaterThan(50)
  expect(offset).toBeLessThan(0.001)
  return { path, yaw: yaw / n, knee: knee / n, offset }
}
test('both ankles stay on their bindings through linked turns and the trailing knee follows the toes', () => {
  const duck = ride(0),
    forward = ride(FORWARD_STANCE)
  expect(forward.path).toEqual(duck.path)
  console.log(
    'binding angles',
    [duck, forward].map(({ yaw, knee, offset }) => [yaw / rad, knee, offset]),
  )
  expect(forward.knee - duck.knee).toBeGreaterThan(0.04)
  expect(forward.yaw - duck.yaw).toBeGreaterThan(0.1)
})
test('practice bindings cannot be replayed as a ranked score', () => {
  const moves = new Uint8Array([0, 0, 0, 1])
  expect(game.replay(4242, FORWARD_STANCE + RUN + RIDING, moves).frames).toBe(0)
  const v = measure(FORWARD_STANCE + RUN + RIDING)
  expect(v.every((n, i) => n === plain[i])).toBe(true)
})

// The deep pose must keep the same difference at the hips and shoulders.
// Compare the rotation of the whole frames. Yaw alone is ambiguous near horizontal.
function low(flag: number, switched: boolean) {
  start(game, 4242, run + flag)
  const poses = new Map<number, { rot: number[]; toe: boolean }>()
  for (let i = 0; i < 465; i++) {
    const steer = i < 154 ? 0 : Math.floor((i - 154) / 63) % 2 === 0 ? 0.92 : -0.92
    game.build(6)
    game.frame(1 / 60, steer, 0, switched && i === 72 ? JUMP | SPIN_LEFT : 0, 1.6, 330, 1)
    const h = game.hud
    if (i < 155 || h.laid < 0.9 || h.groom < 0.92 || h.tumble || h.air || h.grind) continue
    poses.set(i, { rot: Array.from(game.uni.subarray(U.rider, U.rider + 24)), toe: h.lean > 0 !== switched })
  }
  return poses
}
for (const switched of [false, true])
  test('a deep carve keeps the stance ' + (switched ? 'in switch' : 'on both edges'), () => {
    const duck = low(0, switched),
      forward = low(FORWARD_STANCE, switched)
    for (const edge of [true, false]) {
      const samples: number[] = []
      for (const [i, { toe, rot: a }] of forward) {
        if (toe !== edge) continue
        const b = duck.get(i)!.rot
        for (const n of [0, 12]) {
          const d = [0, 1, 2, 4, 5, 6, 8, 9, 10].reduce((s, k) => s + a[n + k] * b[n + k], 0)
          samples.push(Math.acos(Math.min(1, Math.max(-1, (d - 1) * 0.5))) / rad)
        }
      }
      expect(samples.length).toBeGreaterThan(65)
      expect(Math.min(...samples)).toBeGreaterThan(7)
      // The forward rider turns further toward the nose only with
      // the front foot leading on the heel edge.
      if (switched || edge) expect(Math.max(...samples)).toBeLessThan(17)
      else {
        const seat = samples.filter((_, k) => k % 2 === 0),
          shoulders = samples.filter((_, k) => k % 2 !== 0)
        expect(Math.min(...seat)).toBeGreaterThan(20)
        expect(Math.max(...seat)).toBeLessThan(36)
        expect(Math.min(...shoulders)).toBeGreaterThan(32)
        expect(Math.max(...shoulders)).toBeLessThan(58)
      }
    }
  })

// At top speed the ankle spring asks for up to 1.30 * 0.94 radians.
// No part of the boot should touch a hard plane before the steel.
for (const flag of [0, FORWARD_STANCE])
  test('the toes and heels clear the firm edge ' + flag, () => {
    const v = measure(run + flag),
      deck: number[][] = []
    for (let i = 0; i < v.length; i += RIDER_FLOATS) {
      if (v[i + 6] === 5 && v[i + 9] === 0 && v[i + 2] > 0) deck.push([v[i], v[i + 1], v[i + 2]])
    }
    deck.sort((a, b) => a[0] - b[0])
    const low = [Math.PI, Math.PI],
      samples = [0, 0]
    for (let i = 0; i < v.length; i += RIDER_FLOATS) {
      if (v[i + 6] !== 4) continue
      const x = v[i],
        j = deck.findIndex(([a]) => a >= x)
      const [a, y, z] = deck[j - 1],
        [b, h, w] = deck[j]
      const f = (x - a) / (b - a)
      const over = Math.abs(v[i + 2]) - z - (w - z) * f
      const angle = Math.atan2(v[i + 1] - y - (h - y) * f, over)
      const foot = x > 0 ? 0 : 1
      samples[foot]++
      low[foot] = Math.min(low[foot], angle)
    }
    console.log(
      'first boot contact, degrees',
      flag,
      low.map((a) => a / rad),
    )
    expect(Math.min(...samples)).toBeGreaterThan(2000)
    expect(Math.min(...low)).toBeGreaterThan(1.3 * 0.94)
  })
