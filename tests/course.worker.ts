// Rides many whole runs with one kind of person for course.test.ts.

import { COURSE, E } from '../src/engine/module'
import type { Rider } from './course'

export interface Ridden {
  score: number
  secs: number
  how: number
  great: boolean
  lines: [kind: number, risky: number][]
  flock: number // birds on average
  skids: number
  tricks: number
}

interface Question {
  who: string
  mountains: number[]
  seconds: number
  step?: number
}
/** Loads the game only once asked, because a worker that is still loading would miss the question. */
async function ride({ who, mountains, seconds, step = COURSE }: Question) {
  const { brave, careful, person, run, showoff } = await import('./course')
  const people: Record<string, (seed: number) => Rider> = {
    careful: () => careful,
    brave,
    clumsy: (seed) => person(seed, false, 0.25, 0.1),
    showoff: (seed) => showoff(seed),
    reckless: (seed) => showoff(seed, 0.22, 0.09),
  }
  return mountains.map((n): Ridden => {
    const r = run(n, seconds, people[who](n), step)
    return {
      score: r.end.score,
      secs: r.secs,
      how: r.end.how,
      great: r.great > 0,
      lines: r.lines,
      flock: r.flocks.reduce((a, b) => a + b, 0) / r.flocks.length,
      skids: r.end.skids,
      tricks: r.events.filter((e) => e.code === E.trick).length,
    }
  })
}

declare const self: Worker
self.addEventListener('message', (e: MessageEvent<Parameters<typeof ride>[0]>) => {
  void ride(e.data).then((out) => postMessage(out))
})
