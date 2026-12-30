import { expect, test } from 'bun:test'
import { chair } from '../src/engine/carrier'
import { PAIR, QUAD, SINGLE, SIX } from '../src/engine/resort'
import { Workspace } from '../src/engine/resort-module'

const work = new Workspace()

function measure(kind: number, close: boolean) {
  const shape = chair(work.e.jp_width(kind), kind, close)
  const { v, ix } = shape.build(work)
  expect(v.every(Number.isFinite)).toBe(true)
  let normal = 0,
    pan = -Infinity,
    width = 0,
    back = 0,
    bottom = 0
  for (let i = 0; i < v.length; i += 10) {
    const x = v[i],
      y = v[i + 1],
      z = v[i + 2]
    normal = Math.max(normal, Math.abs(1 - Math.hypot(v[i + 3], v[i + 4], v[i + 5])))
    if (v[i + 9] === 41) {
      if (z < 0.42) pan = Math.max(pan, y)
      else back = Math.max(back, z)
      width = Math.max(width, Math.abs(x))
    }
    bottom = Math.min(bottom, y)
  }
  expect(normal).toBeLessThan(0.00001)
  let min = Infinity,
    facing = 1
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 10,
      b = ix[i + 1] * 10,
      c = ix[i + 2] * 10
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2]
    const dx = v[c] - v[a],
      dy = v[c + 1] - v[a + 1],
      dz = v[c + 2] - v[a + 2]
    const nx = y * dz - z * dy,
      ny = z * dx - x * dz,
      nz = x * dy - y * dx
    const twice = Math.hypot(nx, ny, nz)
    min = Math.min(min, twice)
    const dot = (k: number) => nx * v[k + 3] + ny * v[k + 4] + nz * v[k + 5]
    const direction = (dot(a) + dot(b) + dot(c)) / (3 * twice)
    facing = Math.min(facing, direction)
  }
  expect(min).toBeGreaterThan(1e-8)
  expect(facing).toBeGreaterThan(0)
  return { pan, width, back, bottom, tris: ix.length / 3 }
}

for (const kind of [QUAD, PAIR, SIX, SINGLE]) {
  test('close and distant chairs leave the hips and shins in the same place, type ' + kind, () => {
    const a = measure(kind, true),
      b = measure(kind, false)
    expect(a.tris).toBeLessThan(5200)
    expect(b.tris).toBeLessThan(300)
    expect(a.width).toBeCloseTo(work.e.jp_width(kind), 1)
    expect(a.pan).toBeCloseTo(-3.36, 1)
    for (const key of ['width', 'pan', 'back', 'bottom'] as const) {
      expect(Math.abs(a[key] - b[key])).toBeLessThan(0.021)
    }
  })
}
