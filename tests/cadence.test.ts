import { test, expect } from 'bun:test'
import { distribution, callbacks, describe, timerBatch, runs } from '../tools/browser/cadence'

test('the last two percent of a run can miss frames even when the median holds', () => {
  const values = Array<number>(98).fill(16.7)
  values.splice(23, 0, 33.3, 50)
  expect(callbacks(values)).toEqual({
    n: 100,
    p50: 16.7,
    p95: 16.7,
    p99: 33.3,
    max: 50,
    hz: 60,
    missed: 3,
    stalls: 2,
    longest: 3,
  })
  expect(values[23]).toBe(33.3)
  expect(callbacks([33.3, 16.7, 33.4, 16.6]).longest).toBe(1)
  expect(callbacks([8.3, 8.4, 16.6], 120).missed).toBe(1)
})

test('incomplete frame times do not earn a pass', () => {
  expect(() => distribution([])).toThrow()
  expect(() => callbacks([0, NaN])).toThrow()
  expect(() => callbacks([-1])).toThrow()
  expect(() => describe([[16.6, 1, 1]])).toThrow()
  expect(() => describe([[16.6, 1, 1, 2, 3, 4, 0, 0, 0, 0, 0, NaN]])).toThrow()
})

test('time the whole command without adding the slowest step to a different draw', () => {
  const rows = [
    [16.7, 7, 0.2, 16, 60000, 3, 0, 0, 0, 0, 0, 0],
    [16.6, 0.1, 5, 21, 420000, 26, 0, 0, 0, 0, 0, 0],
  ]
  const out = describe(rows)
  expect(out.work.max).toBe(7.2)
  expect(out.triangles.max).toBe(420000)
  expect(out.snow.p50).toBe(3)
  expect(out.intervals.missed).toBe(0)
})

test('a GPU query longer than a completed draw invalidates that comparison', () => {
  const full = { total: 1.0625, gpu: 4.4973 }
  const clipped = { total: 0.80625, gpu: 0.9731 }
  const valid = { total: 1.25, gpu: 0.92 }
  expect(timerBatch([full, clipped, valid])).toEqual({ exceeded: 2, unavailable: 0, times: null })
  expect(timerBatch([valid, { total: 1, gpu: null }])).toEqual({ exceeded: 0, unavailable: 1, times: null })
  expect(timerBatch([valid, { total: 1, gpu: 0.84 }]).times).toEqual([0.92, 0.84])
  expect(timerBatch([valid, { total: 1, gpu: 0 }]).times).toBeNull()
  expect(() => timerBatch([])).toThrow()
  expect(() => timerBatch([{ total: -1, gpu: 0.5 }])).toThrow()
})

test('a late start is separate from the last stall on the previous ride', () => {
  const late = [33.3, 0.3, 0.1, 21, 100000, 6, 2, 0, 0, 0, 0, 0]
  const onTime = [16.6, ...late.slice(1)]
  const { all } = runs([
    [onTime, late],
    [late, onTime],
  ])
  expect(all.intervals.stalls).toBe(2)
  expect(all.intervals.missed).toBe(2)
  expect(all.intervals.longest).toBe(1)
  expect(() => runs([[onTime, late], []])).toThrow()
})
