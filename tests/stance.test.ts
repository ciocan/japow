// Measure the boot mesh and the pose that goes with each binding angle.
// Both setups use the same stance width and the same 157 cm deck.
import { expect, test } from 'bun:test'
import {
  FORWARD_STANCE,
  JUMP,
  LAB,
  SPIN_LEFT,
  RIDER_FLOATS,
  PRACTICE,
  TRAINING,
  RIDING,
  SET_BACK,
  RIGHT_FOOT,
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

test('the nose, tail, graphics and their weights point the same way with either foot first', () => {
  const board = measure(run + RIGHT_FOOT),
    v = measure(run + RIGHT_FOOT + FORWARD_STANCE)
  let end = 0,
    error = 0
  for (let i = 0; i < plain.length; i += RIDER_FLOATS) {
    if (plain[i + 6] !== 5) continue
    end++
    for (const k of [0, 2, 3, 5]) error = Math.max(error, Math.abs(plain[i + k] + board[i + k]))
    for (const k of [1, 4, 6, 7, 8, 10, 12, 13, 14]) error = Math.max(error, Math.abs(plain[i + k] - board[i + k]))
    error = Math.max(error, Math.abs(plain[i + 9] + 4 - board[i + 9]))
    error = Math.max(error, Math.abs((board[i] > 0 ? 17 : 18) - board[i + 11]))
    for (let j = 0; j < RIDER_FLOATS; j++) error = Math.max(error, Math.abs(board[i + j] - v[i + j]))
  }
  expect(end).toBeGreaterThan(200)
  expect(error).toBe(0)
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
  const first = flag & RIGHT_FOOT ? -1 : 1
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
    // The boots can move under the mass point in flight.
    // Compare the trajectory and the load over the whole run.
    path.push(
      p[M.x],
      p[M.y],
      p[M.z],
      h.lean,
      h.score,
      p[M.roll],
      p[M.centre],
      p[M.normal],
      p[M.flex_nose],
      p[M.flex_tail],
    )
    if (i < 1100) path.push(p[M.tilt], p[M.nose], p[M.tail])
    if (h.tumble || h.air || h.grind) continue
    if (first * h.lean < -0.4) heel++
    if (first * h.lean > 0.4) toe++
    for (let j = 0; j < 2; j++) {
      const s = j === 0 ? 1 : -1
      const a = flag & FORWARD_STANCE ? first * (s === first ? 27 : 9) * rad : 0.26 * s
      const [x, y, z] = fromBoard(bone(8 + 2 * j, 0.26 * s, 0.133, -0.02))
      offset = Math.max(
        offset,
        Math.hypot(
          x - 0.26 * s + (flag & SET_BACK ? 0.018 * first : 0) + 0.02 * Math.sin(a),
          y - 0.133,
          z + 0.02 * Math.cos(a),
        ),
      )
    }
    if (i < 30 || Math.abs(h.lean) > 0.25) continue
    const origin = bone(0, 0, 0, 0),
      front = bone(0, 0, 0, 1)
    const f = fromBoard(front),
      o = fromBoard(origin)
    yaw += first * Math.atan2(f[0] - o[0], f[2] - o[2])
    knee += first * fromBoard(bone(first === 1 ? 10 : 8, -0.2419 * first, 0.4842, 0.1571))[0]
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
  const right = ride(RIGHT_FOOT),
    both = ride(RIGHT_FOOT + FORWARD_STANCE)
  console.log(
    'right foot',
    [right, both].map(({ yaw, knee, offset }) => [yaw / rad, knee, offset]),
  )
  expect(right.path).toEqual(duck.path)
  expect(both.path).toEqual(duck.path)
  expect(both.knee - right.knee).toBeGreaterThan(0.04)
  expect(both.yaw - right.yaw).toBeGreaterThan(0.1)
  expect(Math.abs(right.yaw - duck.yaw)).toBeLessThan(0.02)
  expect(Math.abs(both.yaw - forward.yaw)).toBeLessThan(0.02)
})
test('practice bindings cannot be replayed as a ranked score', () => {
  const moves = new Uint8Array([0, 0, 0, 1])
  expect(game.replay(4242, FORWARD_STANCE + RUN + RIDING, moves).frames).toBe(0)
  expect(game.replay(4242, RIGHT_FOOT + RUN + RIDING, moves).frames).toBe(0)
  const v = measure(FORWARD_STANCE + RUN + RIDING)
  const right = measure(RIGHT_FOOT + RUN + RIDING)
  expect(right.every((n, i) => n === plain[i])).toBe(true)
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
    poses.set(i, {
      rot: Array.from(game.uni.subarray(U.rider, U.rider + 24)),
      toe: (flag & RIGHT_FOOT ? h.lean < 0 : h.lean > 0) !== switched,
    })
  }
  return poses
}
for (const lead of [0, RIGHT_FOOT])
  for (const switched of [false, true])
    test('a deep carve keeps the stance ' + lead + ' ' + (switched ? 'in switch' : 'on both edges'), () => {
      const duck = low(lead, switched),
        forward = low(lead + FORWARD_STANCE, switched)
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
const stances = [0, FORWARD_STANCE, RIGHT_FOOT, RIGHT_FOOT + FORWARD_STANCE]
for (const flag of stances)
  test('ankles stay on the bindings 18 mm aft ' + flag, () => {
    ride(flag + SET_BACK)
  })
for (const flag of [...stances, ...stances.map((f) => f + SET_BACK)])
  test('the toes and heels clear the firm edge ' + flag, () => {
    const v = measure(run + flag),
      deck: number[][] = []
    for (let i = 0; i < v.length; i += RIDER_FLOATS) {
      if (v[i + 6] === 5 && v[i + 9] % 4 === 0 && v[i + 2] > 0) deck.push([v[i], v[i + 1], v[i + 2]])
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

// The rider can end a fall with the feet higher than the head.
// A brief bounce while standing up must not undo the leg constraints.
function recover(seed: number, delay = 0, side = 1) {
  const hz = 120
  start(game, seed, TRAINING + PRACTICE + LAB)
  let down = false,
    up = -1,
    fast = 0,
    helmet = 1,
    hands = 1,
    bounce = false
  let prev: number[][] = []
  for (let i = 0; i < 16 * hz; i++) {
    game.build(3)
    game.build(3)
    game.frame(1 / hz, i / hz > 10 + delay ? side : 0, 0, 0, 1.6, 330, 1)
    if (game.hud.tumble) down = true
    else if (down && up < 0) up = i
    if (!down) continue
    if (up > 0 && i - up > hz) break
    const m = game.motion()
    const joint = (b: number, x: number, y: number, z: number) =>
      bone(b, x, y, z).map((q, k) => q + game.uni[U.org + k] - m[M.x + k])
    const points = [
      joint(2, 0, 1.55, -0.01),
      joint(4, 0.532, 0.974, 0.178),
      joint(6, -0.532, 0.974, 0.178),
      joint(8, 0.2419, 0.4842, 0.1571),
      joint(10, -0.2419, 0.4842, 0.1571),
      joint(7, 0.09, 0.843, 0),
      joint(9, -0.09, 0.843, 0),
      joint(8, 0.26, 0.133, -0.02),
      joint(10, -0.26, 0.133, -0.02),
    ]
    if (prev.length && up >= 0) {
      for (const [j, p] of points.entries()) fast = Math.max(fast, Math.hypot(...p.map((v, k) => v - prev[j][k])) * hz)
      const height = (p: number[]) => p.reduce((s, n, j) => s + m[M.nx + j] * n, 0) - (m[M.terrain] - m[M.y]) * m[M.ny]
      helmet = Math.min(helmet, height(points[0]))
      hands = Math.min(hands, height(points[1]), height(points[2]))
      if (game.hud.air) bounce = true
    }
    prev = points
  }
  return { up, bounce, fast, helmet, hands }
}

test('the knees come round with the board when the rider gets up after a wash', () => {
  for (const a of [recover(4242), recover(4242, 0.19), recover(256), recover(125, 0.0666666667, -1)]) {
    expect(a.up).toBeGreaterThan(1200)
    expect(a.bounce).toBe(true)
    // Less than half a shin in one frame, even when the board is upside down.
    expect(a.fast).toBeLessThan(120 * 0.393 * 0.5)
    expect(a.helmet).toBeGreaterThan(0.08)
    expect(a.hands).toBeGreaterThan(0.01)
  }
})
