// Sends whole crowds of riders down the greybox course, for course.test.ts and run.test.ts.

import type { Ridden } from './course.worker'
import { ask, quantile } from './ride'

export const MANY = Array.from({ length: 24 }, (_, i) => i + 1)

/** Ride every mountain with one kind of person, sharing them between two workers. */
export async function ridden(who: string, seconds: number, step?: number) {
  const halves = [0, 1].map((half) => MANY.filter((n) => n % 2 === half))
  const out = await Promise.all(
    halves.map((mountains) => ask<Ridden[]>('./course.worker.ts', { who, mountains, seconds, step })),
  )
  return out.flat()
}
export const secs = (runs: Ridden[]) => quantile(runs.map((r) => r.secs))
export const score = (runs: Ridden[], q = 0.5) =>
  quantile(
    runs.map((r) => r.score),
    q,
  )
