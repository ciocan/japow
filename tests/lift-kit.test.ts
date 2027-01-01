import { expect, test } from 'bun:test'
import { RIDER_FLOATS as stride } from '../src/engine/module'
import { travel } from '../src/engine/lift'
import { simplify } from '../src/engine/simple'
import { rusutsu } from './hill'

test.skipIf(!rusutsu.made)('a chair has a free rear boot and a folded binding. A cabin has two of each', () => {
  const { ride: g } = rusutsu
  const { v, ix, verts, indices } = g.body(2)
  expect(verts).toBeLessThan(40000)
  expect(indices).toBeLessThan(240000)
  expect(v.length).toBe(verts * stride)
  expect(v.every(Number.isFinite)).toBe(true)
  const order: string[] = []
  let release = 0,
    folded = 0,
    height = -Infinity,
    bottom = Infinity
  for (let i = 0; i < ix.length; i += 3) {
    const j = ix[i] * stride
    const part = v[j + 6],
      side = v[j + 9]
    const key = part === 4 || part >= 6 ? part + '-' + side : String(part)
    if (order.at(-1) !== key) order.push(key)
    if (part === 6) {
      release++
      bottom = Math.min(bottom, v[j + 1])
    }
    if (part === 7) {
      folded++
      height = Math.max(height, v[j + 1])
    }
  }
  expect(order).toEqual(['4-1', '4-0', '0', '1', '2', '3', '5', '6-1', '7-1', '6-0', '7-0'])
  expect(release).toBeGreaterThan(2400)
  expect(folded).toBeGreaterThan(900)
  expect(height).toBeGreaterThan(0.048)
  expect(height).toBeLessThan(0.1)
  expect(bottom).toBeCloseTo(0.018, 2)
})

test.skipIf(!rusutsu.made)('each model uses one span of triangles with the right boots and board', () => {
  const stock = rusutsu.ride.body(2)
  for (const cell of [0, 0.02, 0.04, 0.06]) {
    const { v, ix } = cell ? simplify(stock.v, stock.ix, cell) : stock
    const gear = travel({ v, ix })
    for (const [number, { first, count }] of gear.entries()) {
      const kept = new Set<string>()
      expect(count % 3).toBe(0)
      expect(first % 6).toBe(0)
      for (const id of ix.subarray(first / 2, first / 2 + count)) {
        const i = id * stride,
          part = v[i + 6],
          side = v[i + 9]
        kept.add(part === 4 || part >= 6 ? part + '-' + side : String(part))
      }
      expect([...kept].sort()).toEqual(
        [
          ['0', '1', '2', '3', '4-0', '4-1', '5'],
          ['0', '1', '2', '3', '4-0', '5', '6-1', '7-1'],
          ['0', '1', '2', '3', '5', '6-0', '6-1', '7-0', '7-1'],
        ][number],
      )
    }
  }
})
