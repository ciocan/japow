import { expect, test } from 'bun:test'
import type { FoxRun } from '../src/engine/fox-line'
import { glades } from '../tools/resort/glades'

const line: Pick<FoxRun, 'points' | 'glade'> = {
  points: [
    [-60, -1],
    [-30, -1],
    [0, -1],
    [30, -1],
  ],
  glade: [1, 2, 4],
}

test('a glade keeps the measured crowns and only thins the added trees on its stretch', () => {
  const peak = { x: -18, z: -1 }
  const before = { x: -40, z: -1 }
  const after = { x: 8, z: -1 }
  const inside = { x: -15, z: 2.75 }
  const outside = { x: -16, z: 3 }
  const row = [peak, before, inside, outside, after]
  expect(glades(row, 1, [line])).toEqual([peak, before, outside, after])
  expect(glades(row, 1, [{ points: line.points }])).toEqual(row)
})

test('crossing glades leave one forest, whichever line is drawn first', () => {
  const across: typeof line = {
    points: [
      [-16, -24],
      [-16, 24],
    ],
    glade: [0, 1, 5],
  }
  const row = [
    { x: -15, z: -1 },
    { x: -13, z: 20 },
    { x: -6, z: -2 },
    { x: 10, z: 4 },
  ]
  for (const lines of [
    [line, across],
    [across, line],
  ])
    expect(glades(row, 0, lines)).toEqual(row.slice(-1))
})

test('a change to the turns cannot leave a glade outside the line', () => {
  for (const glade of [
    [2, 1, 4],
    [1, 4, 4],
    [0, 3, 0],
  ] as const) {
    expect(() => glades([], 0, [{ ...line, glade: [...glade] }])).toThrow('A glade')
  }
})
