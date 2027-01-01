// The others' jackets have to be easy to tell apart, also for people who are colour-blind.

import { expect, test } from 'bun:test'
import { JACKETS, ownJacket, type Colour } from '../src/engine/jackets'
import { load } from '../src/engine/module'
import { Workspace } from '../src/engine/resort-module'
import { simplify } from '../src/engine/simple'

/** What eyes without one kind of cone make of linear light. From Machado, Oliveira and Fernandes, 2009. */
const EYES = {
  all: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  'no red': [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  'no green': [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  'no blue': [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}
/** OKLab, where equal distances look equal. */
function oklab([r, g, b]: number[]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}
const seen = (c: Colour, eyes: number[][]) =>
  oklab(eyes.map((row) => Math.min(Math.max(row.reduce((sum, k, i) => sum + k * c[i], 0) * 1.5, 0), 1)))
const apart = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0)

test.each(Object.entries(EYES))('16 jackets stay apart for eyes with %s', (_, eyes) => {
  expect(JACKETS.length).toBe(16)
  const looks = JACKETS.map((j) => j.map((c) => seen(c, eyes)))
  // About two thirds of a jacket is its body. A step of 0.02 is just visible.
  for (let i = 0; i < 16; i++)
    for (let k = 0; k < i; k++)
      expect(
        Math.sqrt(0.68 * apart(looks[i][0], looks[k][0]) + 0.32 * apart(looks[i][1], looks[k][1])),
      ).toBeGreaterThan(0.1)
})

test('a random jacket is one of the 16, also without storage', () => {
  expect([0, 0.5, 0.9999].map((r) => ownJacket(() => r))).toEqual([0, 8, 15])
})

const values = (m: Float32Array, at: number) => Array.from({ length: m.length / 15 }, (_, i) => m[i * 15 + at])
const box = (m: Float32Array) => [0, 1, 2].flatMap((a) => [Math.min(...values(m, a)), Math.max(...values(m, a))])

test('the simpler models are small, and keep every bone and every piece', async () => {
  const g = await load(await Bun.file(new URL('../src/engine/japow.wasm', import.meta.url)).arrayBuffer()),
    { v, ix } = g.body(0)
  const work = new Workspace()
  for (const [cell, most] of [
    [0.02, 24_000],
    [0.04, 8000],
    [0.06, 4000],
  ]) {
    const s = simplify(v, ix, cell)
    const shared = simplify(v, ix, cell, work)
    expect(shared.v.buffer).toBe(work.buffer)
    expect(shared.ix.buffer).toBe(work.buffer)
    expect(shared.v).toEqual(s.v)
    expect(shared.ix).toEqual(s.ix)
    expect(s.ix.length / 3).toBeLessThan(most)
    expect(Math.max(...s.ix)).toBeLessThan(s.v.length / 15)
    expect(new Set(values(s.v, 6))).toEqual(new Set(values(v, 6)))
    expect(s.v.every(Number.isFinite)).toBe(true)
    box(s.v).forEach((b, i) => expect(Math.abs(b - box(v)[i])).toBeLessThan(cell))
  }
})
