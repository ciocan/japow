// Nine kinds of player ride for twelve simulated minutes each, looking for traps, NaNs and broken rules.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { ask } from './ride'
import type { Soak } from './soak.worker'

setDefaultTimeout(120_000)
const MINUTES = Number(Bun.env.SOAK_MINUTES ?? 12)

async function soak(who: string) {
  const s = await ask<Soak>('./soak.worker.ts', { who, minutes: MINUTES })
  console.log(s.report)
  expect(s.bad).toEqual([])
  return s
}

for (const who of ['title', 'casual', 'human', 'idle', 'masher', 'hopper', 'leaner'])
  test.concurrent(`${who} rides without trouble`, async () => {
    await soak(who)
  })

test.concurrent('a park player slides rails and links tricks', async () => {
  const s = await soak('jibber')
  expect(s.events.slide).toBeGreaterThan(5)
  expect(s.slides).toBeGreaterThan(2)
  expect(s.combo).toBeGreaterThan(2)
})

test.concurrent('a carver links laid-out carves and butters', async () => {
  const s = await soak('carver')
  expect(s.chain).toBeGreaterThanOrEqual(4)
  expect(s.laid).toBeGreaterThan(0.9)
  expect(s.events.butter).toBeGreaterThan(2)
  expect(s.spun).toBeGreaterThanOrEqual(2)
})
