// Step 2 of docs/greybox.md: four chunks, birds, the score and a mountain that gets faster. Checks the rules, then
// rides whole runs with careful and brave people to see that daring pays.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { E, FALL, OVER } from '../src/engine/module'
import { brave, careful, run } from './course'
import type { Ridden } from './course.worker'
import { ask, clamp, quantile } from './ride'

setDefaultTimeout(30_000)
const MANY = Array.from({ length: 24 }, (_, i) => i + 1)

/** Ride every mountain with one kind of person, sharing them between two workers. */
async function ridden(who: string, seconds: number) {
  const halves = [0, 1].map((half) => MANY.filter((n) => n % 2 === half))
  const out = await Promise.all(
    halves.map((mountains) => ask<Ridden[]>('./course.worker.ts', { who, mountains, seconds })),
  )
  return out.flat()
}
const secs = (runs: Ridden[]) => quantile(runs.map((r) => r.secs))
const score = (runs: Ridden[], q = 0.5) =>
  quantile(
    runs.map((r) => r.score),
    q,
  )

test('a careful rider reaches the great gate in about a minute, with no birds and no skids', () => {
  const runs = MANY.map((n) => run(n, 75, careful)),
    there = runs.filter((r) => r.great > 0)
  console.log(
    `careful: ${there.length} of ${runs.length} reach the great gate, in ${quantile(there.map((r) => r.great)).toFixed(0)} s; most birds ${Math.max(...runs.map((r) => r.best))}`,
  )
  expect(there.length).toBeGreaterThanOrEqual(runs.length - 2)
  expect(quantile(there.map((r) => r.great))).toBeGreaterThan(52)
  expect(quantile(there.map((r) => r.great))).toBeLessThan(68)
  for (const r of runs) {
    expect(r.end.skids).toBe(0)
    // Openings and flags may bring a rider near one bird, never a flock.
    expect(r.best).toBeLessThanOrEqual(1)
  }
})

test('without birds or carves the score is the distance', () => {
  for (const n of MANY.slice(0, 6)) {
    const r = run(n, 20, careful)
    if (r.best === 0) expect(Math.abs(r.end.score - r.end.metres)).toBeLessThan(r.end.metres * 0.03 + 60)
  }
})

test('every skid scares off half the flock', () => {
  let seen = 0
  for (const n of MANY) {
    // Rides for birds, then holds full lock once it has some.
    const ride = brave(n)
    let side = 0
    const r = run(n, 60, (h, t) => {
      if (h.flock >= 4 && !side) side = h.u > 0 ? -1 : 1
      return side || ride(h, t)
    })
    const skid = r.events.find((e) => e.code === E.skid && e.was.flock >= 4)
    if (!skid) continue
    seen++
    expect(skid.h.flock).toBe(Math.floor(skid.was.flock / 2))
  }
  expect(seen).toBeGreaterThan(8)
})

test('a fence ends the run, and says so', () => {
  let hits = 0
  for (const n of MANY) {
    // Holds the far side of the piste, where no opening is.
    const r = run(n, 60, (h) => clamp((-24 - h.u) * 0.06 - h.dir * 1.5, -0.55, 0.55))
    expect(r.end.mode).toBe(OVER)
    if (r.end.how === FALL.hit) hits++
  }
  expect(hits).toBe(MANY.length)
})

test('daring pays, and costs', async () => {
  const [safe, bold, clumsy] = await Promise.all([ridden('careful', 120), ridden('brave', 120), ridden('clumsy', 180)])
  const lines = bold.flatMap((r) => r.lines),
    how = Object.entries(FALL).map(([name, f]) => `${name} ${bold.filter((r) => r.how === f).length}`)
  const share = ['open', 'twin', 'bend', 'slalom'].map((name, k) => {
    const of = lines.filter(([kind]) => kind === k)
    return `${name} ${((100 * of.filter(([, x]) => x).length) / of.length).toFixed(0)}%`
  })
  console.log(`careful: score ${score(safe).toFixed(0)} over ${secs(safe).toFixed(0)} s`)
  console.log(
    `careful but clumsy: score ${score(clumsy).toFixed(0)} over ${secs(clumsy).toFixed(0)} s, ${clumsy.filter((r) => r.great).length} of ${clumsy.length} pass the great gate`,
  )
  console.log(
    `brave: score p10 ${score(bold, 0.1).toFixed(0)} median ${score(bold).toFixed(0)} p90 ${score(bold, 0.9).toFixed(0)} over ${secs(bold).toFixed(0)} s, ${quantile(bold.map((r) => r.flock)).toFixed(1)} birds`,
  )
  console.log(`brave: risky line taken in ${share.join(', ')}; ended by ${how.join(', ')}`)
  // Being careful keeps you up longer and scores less than half.
  expect(secs(safe)).toBeGreaterThan(secs(bold))
  expect(score(bold)).toBeGreaterThan(score(safe) * 2)
  // Every chunk's risky line gets ridden, and none is a sure thing.
  for (const kind of [0, 1, 2, 3]) {
    const of = lines.filter(([k]) => k === kind),
      took = of.filter(([, x]) => x).length / of.length
    expect(took).toBeGreaterThan(0.3)
    expect(took).toBeLessThan(0.95)
  }
})
