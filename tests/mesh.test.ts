import { expect, test } from 'bun:test'
import { COLS, STRIP_FLOATS } from '../src/engine/module'
import { loadGame } from './ride'

test('three strip densities fit their vertices and the near patch stops at its far corner', async () => {
  const game = await loadGame(),
    { ix, lods } = game.stripMesh()
  expect(lods.map((l) => l.count)).toEqual([34 * 188 * 6, 18 * 94 * 6, 10 * 47 * 6])
  for (const { first, count } of lods) {
    const indices = ix.subarray(first / 2, first / 2 + count)
    expect(indices.length).toBe(count)
    expect(indices.reduce((a, b) => Math.max(a, b), 0)).toBe(STRIP_FLOATS / 10 - 1)
    expect(indices[2]).toBe(COLS * indices[1])
  }
  const { v, ix: patch } = game.patchMesh()
  expect(Array.from(v.slice(-2))).toEqual([12, 13])
  expect(patch.length).toBe(120 * 130 * 6)
  expect(patch.reduce((a, b) => Math.max(a, b), 0)).toBe(v.length / 2 - 1)
})
