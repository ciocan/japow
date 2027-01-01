import { expect, test } from 'bun:test'
import { loadGame } from './ride'

const g = await loadGame()
const offset = (x: number, y: number) => 4 * (256 * ((y + 256) % 256) + ((x + 256) % 256))
const slope = (d: number) => Math.min(255, Math.max(0, Math.round((0.5 + d) * 255)))

test('the grain runs along the boards and meets at both ends', () => {
  const tile = g.texture(3).slice()
  const tone = (x: number, y: number) => tile[4 * (y * 256 + x)]
  let fibre = 0,
    rings = 0,
    join = 0,
    low = 255,
    high = 0
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 256; i++) {
      const c = tone(i, j)
      low = Math.min(low, c)
      high = Math.max(high, c)
      const gap = Math.abs(c - tone((i + 1) % 256, j))
      fibre += gap
      rings += Math.abs(c - tone(i, (j + 1) % 256))
      if (i === 255) join += gap
    }
  expect(high - low).toBeGreaterThan(110)
  expect(fibre).toBeGreaterThan(65536)
  expect(rings).toBeGreaterThan(2.5 * fibre)
  expect(join * 256).toBeLessThan(2 * fibre)
  g.texture(0)
  expect(g.texture(3)).toEqual(tile)
})

test('the slopes of the grain wrap with the colour on all four sides', () => {
  const tile = g.texture(3)
  const tone = (x: number, y: number) => tile[offset(x, y)]
  let error = 0
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const i = offset(x, y)
      const u = slope((tone(x + 1, y) - tone(x - 1, y)) / 640)
      const v = slope((tone(x, y + 1) - tone(x, y - 1)) / 180)
      error = Math.max(error, Math.abs(tile[i + 2] - u), Math.abs(tile[i + 3] - v))
    }
  expect(error).toBeLessThanOrEqual(1)
})
