import { expect, test } from 'bun:test'
import {
  POWDER_NOSE,
  TAPERED_TAIL,
  SET_BACK,
  DIRECTIONAL_FLEX,
  FORWARD_STANCE,
  RIGHT_FOOT,
  RIDING,
  RUN,
  RIDER_FLOATS,
} from '../src/engine/module'
import { quantile } from './ride'
import { cross, fitted, game, stock } from './shoulder'

function ends(flag: number) {
  const v = fitted(flag),
    front = flag & RIGHT_FOOT ? -1 : 1
  const half = [0, 0],
    height = [0, 0]
  let bad = 0
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    if (v[i + 6] !== 5) continue
    const j = v[i] * front > 0 ? 0 : 1
    half[j] = Math.max(half[j], Math.abs(v[i + 2]))
    height[j] = Math.max(height[j], v[i + 1])
    bad = Math.max(bad, Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1))
  }
  expect(bad).toBeLessThan(0.000001)
  return { width: half.map((w) => w * 2), height }
}
test('only the turned up nose is wider and higher', () => {
  const old = ends(0),
    fresh = ends(POWDER_NOSE)
  expect(fresh.height[0] - old.height[0]).toBeCloseTo(0.021, 5)
  expect(fresh.width[0]).toBeCloseTo(0.32, 3)
  expect(fresh.width[1]).toBe(old.width[1])
  expect(fresh.height[1]).toBe(old.height[1])
  expect(ends(POWDER_NOSE + RIGHT_FOOT)).toEqual(fresh)
  const fittedNose = fitted(POWDER_NOSE)
  let changed = 0
  for (let i = 0; i < stock.length; i += RIDER_FLOATS) {
    if (stock[i + 6] === 5 && stock[i] > 0.555) continue
    for (let j = 0; j < RIDER_FLOATS; j++) if (stock[i + j] !== fittedNose[i + j]) changed++
  }
  expect(changed).toBe(0)
  expect(game.replay(4242, POWDER_NOSE + RUN + RIDING, new Uint8Array([0, 0, 0, 1])).frames).toBe(0)
})

type Sample = ReturnType<typeof cross>[number]
function powder(frames: Sample[], switched: boolean, flat = true) {
  const soft = frames.filter(
    (f) =>
      f.firm < (flat ? 0.25 : 0.45) &&
      f.air === 0 &&
      f.normal > 0 &&
      (flat ? Math.abs(f.roll) < 0.2 : Math.abs(f.roll) > 0.65),
  )
  expect(soft.length).toBeGreaterThan(20)
  expect(soft.every((f) => f.spin * (switched ? -1 : 1) > 0.99)).toBe(true)
  const drift = frames.slice(1).map((a, i) => Math.abs(a.energy - frames[i].energy))
  expect(Math.max(...drift)).toBeLessThan(0.02)
  return {
    speed: quantile(soft.map((f) => f.speed)),
    depth: quantile(soft.map((f) => f.depth)),
    nose: quantile(soft.map((f) => f.noseGap)),
    tail: quantile(soft.map((f) => f.tailGap)),
    balance: quantile(soft.map((f) => f.balance)),
  }
}

for (const switched of [false, true])
  test('the wider nose meets the powder ' + (switched ? 'last' : 'first'), () => {
    for (const stance of [0, RIGHT_FOOT + FORWARD_STANCE]) {
      const old = cross(stance, switched),
        now = cross(stance + POWDER_NOSE, switched)
      expect(now.length).toBe(600)
      const a = powder(old, switched),
        b = powder(now, switched)
      console.log('leading with', switched ? 'tail' : 'nose', stance, a, b)
      if (switched) {
        expect(b.depth).toBe(a.depth)
        expect(b.tail).toBe(a.tail)
        expect(b.speed).toBe(a.speed)
        expect(b.nose - a.nose).toBeGreaterThan(0.017)
      } else {
        expect(a.depth - b.depth).toBeGreaterThan(0.008)
        expect(a.depth - b.depth).toBeLessThan(0.025)
        expect(b.nose - a.nose).toBeGreaterThan(0.03)
        expect(b.tail).toBeLessThan(-0.035)
        expect(Math.abs(a.speed - b.speed)).toBeLessThan(0.2)
      }
    }
  })
test('on a deep edge the nose still cuts below the soft surface', () => {
  const a = powder(cross(0, false, 1, 60, Infinity), false, false)
  const b = powder(cross(POWDER_NOSE, false, 1, 60, Infinity), false, false)
  expect(a.depth).toBeGreaterThan(0.18)
  expect(b.depth).toBeLessThan(a.depth)
  expect(b.nose - a.nose).toBeGreaterThan(0.012)
  expect(b.nose).toBeLessThan(-0.03)
})

test('the tail tapers without moving the front or the running edge', () => {
  const v = fitted(POWDER_NOSE),
    w = fitted(POWDER_NOSE + TAPERED_TAIL)
  const old = ends(POWDER_NOSE),
    now = ends(POWDER_NOSE + TAPERED_TAIL)
  expect(now.width[1]).toBeCloseTo(0.297, 3)
  expect(now.height[1] - old.height[1]).toBeCloseTo(-0.0075, 5)
  expect(now.width[0]).toBe(old.width[0])
  expect(ends(POWDER_NOSE + TAPERED_TAIL + RIGHT_FOOT)).toEqual(now)
  expect(game.replay(4242, TAPERED_TAIL + RUN + RIDING, new Uint8Array([0, 0, 0, 1])).frames).toBe(0)
  let changed = 0
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    if (v[i + 6] === 5 && v[i] < -0.555) continue
    for (let j = 0; j < RIDER_FLOATS; j++) if (v[i + j] !== w[i + j]) changed++
  }
  expect(changed).toBe(0)
})
for (const back of [false, true])
  test('the smaller tail rides lower ' + (back ? 'in switch' : 'behind the rider'), () => {
    for (const stance of [0, RIGHT_FOOT + FORWARD_STANCE]) {
      const before = POWDER_NOSE + stance
      const a = powder(cross(before, back), back),
        b = powder(cross(before + TAPERED_TAIL, back), back)
      expect(b.tail).toBeLessThan(a.tail - 0.005)
      if (back) {
        expect(b.tail).toBeGreaterThan(0.04)
        expect(b.depth - a.depth).toBeGreaterThan(0.002)
        expect(b.depth - a.depth).toBeLessThan(0.015)
      } else {
        expect(b.nose).toBe(a.nose)
        expect(b.depth).toBe(a.depth)
      }
    }
  })

test('setback shifts both boots and their paint. All deck vertices stay put', () => {
  expect(game.replay(4242, SET_BACK + RUN + RIDING, new Uint8Array([0, 0, 0, 1])).frames).toBe(0)
  for (const s of [0, FORWARD_STANCE, RIGHT_FOOT, RIGHT_FOOT + FORWARD_STANCE]) {
    const flag = POWDER_NOSE + TAPERED_TAIL + s
    const a = fitted(flag),
      b = fitted(flag + SET_BACK)
    let diff = 0,
      moved = 0
    const dx = (s & RIGHT_FOOT ? 1 : -1) * 0.018
    for (let i = 0; i < a.length; i += RIDER_FLOATS) {
      if (a[i + 6] === 4) {
        diff = Math.max(
          diff,
          Math.abs(b[i] - a[i] - dx),
          Math.abs(b[i + 9] - a[i + 9] - dx),
          Math.abs(b[i + 2] - a[i + 2]),
        )
        moved++
      } else for (let j = 0; j < RIDER_FLOATS; j++) diff = Math.max(diff, Math.abs(a[i + j] - b[i + j]))
    }
    expect(diff).toBeLessThan(0.000001)
    expect(moved).toBeGreaterThan(4000)
  }
})
for (const back of [false, true])
  test('the load moves toward the same tail ' + (back ? 'in switch' : 'pointing downhill'), () => {
    for (const s of [0, RIGHT_FOOT + FORWARD_STANCE]) {
      const flag = POWDER_NOSE + TAPERED_TAIL + s
      const a = powder(cross(flag, back), back),
        b = powder(cross(flag + SET_BACK, back), back)
      console.log('setback', back, s, a, b)
      expect(b.balance - a.balance).toBeCloseTo(-0.018, 3)
      expect(b.nose).toBeGreaterThan(a.nose)
      expect(b.tail).toBeLessThan(a.tail)
    }
  })

test('directional flex leaves the shape at rest and the ranked run alone', () => {
  const flags = POWDER_NOSE + TAPERED_TAIL + SET_BACK
  for (const boot of [0, RIGHT_FOOT]) {
    const a = fitted(flags + boot)
    const b = fitted(flags + boot + DIRECTIONAL_FLEX)
    expect(a.every((value, i) => value === b[i])).toBe(true)
  }
  expect(game.replay(4242, DIRECTIONAL_FLEX + RUN + RIDING, new Uint8Array([0, 0, 0, 1])).frames).toBe(0)
})
