import { expect, test } from 'bun:test'
import { Workspace } from '../src/engine/resort-module'
import { Shape, SNOW, type Triple } from '../src/engine/shape'

test('the outside of the tube follows the bend from the post to the crossbar', () => {
  const shape = new Shape()
  const path: Triple[] = [
    [0, 0, 0],
    [0, 1, 0],
    [0.07, 1.26, 0],
    [0.25, 1.44, 0],
    [0.5, 1.5, 0],
    [1, 1.5, 0],
  ]
  const sides = 8
  shape.bar(path, 0.03, SNOW, sides)
  const { v } = shape.build(new Workspace())
  for (let i = 0; i < path.length; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (i * sides + j) * 10
      expect(v[k + 2]).toBeCloseTo(0.03 * Math.cos((2 * Math.PI * j) / sides), 5)
    }
  }
})

const ring = (y: number): Triple[] => [
  [0, y, 1],
  [1, y, 0],
  [0, y, -1],
  [-1, y, 0],
]

test('cross sections join along the seam with smooth sides and flat ends', () => {
  const shape = new Shape()
  shape.loft([ring(0), ring(1), ring(1.02)], SNOW, 'solid')
  const { v, ix } = shape.build(new Workspace())
  expect(v.length).toBe(20 * 10)
  expect(ix.length).toBe(20 * 3)
  for (let i = 0; i < v.length; i += 10) {
    expect(v[i + 3]).toBeCloseTo(i < 120 ? v[i] : 0, 5)
    expect(v[i + 4]).toBeCloseTo(i < 120 ? 0 : v[i + 1] ? 1 : -1, 5)
    expect(v[i + 5]).toBeCloseTo(i < 120 ? v[i + 2] : 0, 5)
    expect(v[i + 9]).toBe(1)
  }
  let volume = 0
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 10,
      b = ix[i + 1] * 10,
      c = ix[i + 2] * 10
    volume +=
      v[a] * (v[b + 1] * v[c + 2] - v[b + 2] * v[c + 1]) +
      v[a + 1] * (v[b + 2] * v[c] - v[b] * v[c + 2]) +
      v[a + 2] * (v[b] * v[c + 1] - v[b + 1] * v[c])
  }
  expect(volume / 6).toBeCloseTo(2.04, 5)
})

test('a bent pane has a left and right edge and no end plates', () => {
  const shape = new Shape()
  shape.loft(
    [
      [
        [0, 0, 1],
        [1, 0, 1],
        [1, 0, 0],
      ],
      [
        [0, 1, 1],
        [1, 1, 1],
        [1, 1, 0],
      ],
    ],
    SNOW,
  )
  const { v, ix } = shape.build(new Workspace())
  expect(v.length).toBe(6 * 10)
  expect(ix.length).toBe(4 * 3)
  expect(v[5]).toBe(1)
  expect(v[13]).toBeCloseTo(Math.SQRT1_2, 5)
  expect(v[15]).toBeCloseTo(Math.SQRT1_2, 5)
  expect(v[23]).toBe(1)
})

test('a tube closes around its axis but leaves the bore clear', () => {
  const shape = new Shape()
  const rows = [-1, 0, 1].map((x) =>
    Array.from({ length: 8 }, (_, k): Triple => [x, Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]),
  )
  shape.loft(rows, SNOW, 'tube')
  const { v, ix } = shape.build(new Workspace())
  expect(v.length).toBe(24 * 10)
  expect(ix.length).toBe(32 * 3)
  for (let i = 0; i < 24; i++) {
    const k = 10 * i
    expect(v[k + 3]).toBeCloseTo(0, 5)
    expect(v[k + 4]).toBeCloseTo(v[k + 1], 5)
    expect(v[k + 5]).toBeCloseTo(v[k + 2], 5)
  }
  expect(() => shape.loft([rows[0], rows[1].slice(1)], SNOW)).toThrow()
})
