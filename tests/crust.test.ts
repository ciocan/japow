// Sample the tile Blood gives WebGL. A join should look like
// another step in the same snow, in either direction.
import { expect, test } from 'bun:test'
import { loadGame } from './ride'

const g = await loadGame()
const n = 256,
  tile = g.texture(0).slice()
const height = (x: number, z: number) => tile[4 * ((z & 255) * n + (x & 255)) + 2]

for (const [dx, dz] of [
  [1, 0],
  [0, 1],
])
  test('the crust wraps along ' + (dx ? 'x' : 'z'), () => {
    let inside = 0,
      seam = 0
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const step = height(x + dx, z + dz) - height(x, z)
        if (x + dx === n || z + dz === n) seam += step * step
        else inside += step * step
      }
    const rms = Math.sqrt(inside / (n * (n - 1)))
    expect(rms).toBeGreaterThan(1.5)
    expect(rms).toBeLessThan(12)
    const ratio = Math.sqrt(seam / n) / rms
    expect(ratio).toBeGreaterThan(0.67)
    expect(ratio).toBeLessThan(1.5)
  })

test('the wind stretches the ripples in the direction the snow blows', () => {
  let along = 0,
    across = 0
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const here = height(x, z)
      along += (height(x + 2, z + 1) - here) ** 2
      across += (height(x - 1, z + 2) - here) ** 2
    }
  expect(Math.sqrt(across / along)).toBeGreaterThan(1.2)
})

// Each slope belongs at the crest or hollow that casts the highlight.
// Reading back 8-bit heights adds at most one step to the difference.
for (const [dx, dz] of [
  [1, 0],
  [0, 1],
])
  test('the slope on ' + (dx ? 'x' : 'z') + ' is centred on the height it lights', () => {
    let high = 0,
      total = 0
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const expected = 127.5 + 1.7 * (height(x - dx, z - dz) - height(x + dx, z + dz))
        const here = tile[4 * (z * n + x) + dz]
        const gap = Math.abs(here - Math.min(255, Math.max(0, expected)))
        high = Math.max(high, gap)
        total += gap
      }
    expect(total / (n * n)).toBeLessThan(1)
    expect(high).toBeLessThanOrEqual(2.21)
  })
