// The small map: what it shows at each size, and what comes next.

import { expect, test } from 'bun:test'
import { next, window } from '../src/engine/minimap'

const map = { x0: -700, z0: -500, cols: 1001, rows: 751, step: 2 }

test('goes through every size and off, and round again', () => {
  const seen: (number | null)[] = [1]
  for (let i = 0; i < 4; i++) seen.push(next(seen.at(-1)!))
  expect(seen).toEqual([1, 2, null, 0, 1])
})

test('keeps the rider in the middle, except on the whole mountain', () => {
  const near = window(0, 100, 50, map),
    wide = window(1, 100, 50, map),
    whole = window(2, 100, 50, map)
  expect([near.x, near.z, wide.x, wide.z]).toEqual([100, 50, 100, 50])
  expect(near.across).toBeLessThan(wide.across)
  expect([whole.x, whole.z]).toEqual([300, 250])
  // The map is round, so its corners have to fit inside the circle.
  expect(whole.across).toBeGreaterThanOrEqual(Math.hypot(2000, 1500))
})
