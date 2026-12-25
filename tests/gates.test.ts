// How hard is it, and is it fair? Seven kinds of player ride 40 whole runs each by the real rules, where one
// crash ends the run.

import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test'
import type { Runs } from './gates.worker'
import { ask, quantile } from './ride'

setDefaultTimeout(90_000)
const MOUNTAINS = 40,
  NAMES = ['steady hand', 'steady, with tricks', 'expert', 'regular', 'beginner', 'hopper', 'hands off'] as const
const by = {} as Record<(typeof NAMES)[number], Runs>
const gates = (who: (typeof NAMES)[number], q = 0.5) => quantile(by[who].gates, q)

beforeAll(async () => {
  await Promise.all(
    NAMES.map(async (who) => {
      by[who] = await ask<Runs>('./gates.worker.ts', { who, mountains: MOUNTAINS })
    }),
  )
  for (const who of NAMES) {
    const o = by[who],
      how = Object.entries(o.how)
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} ${v}`)
        .join(', ')
    console.log(
      `${who.padEnd(20)} gates p10 ${gates(who, 0.1)} median ${gates(who)} p90 ${gates(who, 0.9)}   seconds ${quantile(o.secs)}   fences jumped ${o.over}, tricks ${o.tricks}   ended by ${how || 'nothing'}`,
    )
  }
})

test('the course is fair to a rider who holds the line', () => {
  expect(gates('steady hand', 0.1)).toBeGreaterThanOrEqual(25)
  expect(gates('steady hand')).toBeGreaterThanOrEqual(50)
})

test('it is hard', () => {
  expect(gates('beginner')).toBeGreaterThanOrEqual(1)
  expect(gates('beginner')).toBeLessThanOrEqual(10)
  expect(gates('expert')).toBeLessThan(30)
})

test('practice pays', () => {
  expect(gates('expert')).toBeGreaterThan(gates('regular'))
  expect(gates('regular')).toBeGreaterThan(gates('beginner'))
})
