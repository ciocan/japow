// Rides many whole runs with one kind of person for course.test.ts.

import type { Rider } from './course'

export interface Ridden {
  score: number
  secs: number
  how: number
  great: boolean
  lines: [kind: number, risky: number][]
  flock: number // birds on average
}

/** Loads the game only once asked, because a worker that is still loading would miss the question. */
async function ride({ who, mountains, seconds }: { who: string; mountains: number[]; seconds: number }) {
  const { brave, careful, person, run } = await import('./course')
  const people: Record<string, (seed: number) => Rider> = {
    careful: () => careful,
    brave,
    clumsy: (seed) => person(seed, false, 0.25, 0.1),
  }
  return mountains.map((n): Ridden => {
    const r = run(n, seconds, people[who](n))
    return {
      score: r.end.score,
      secs: r.secs,
      how: r.end.how,
      great: r.great > 0,
      lines: r.lines,
      flock: r.flocks.reduce((a, b) => a + b, 0) / r.flocks.length,
    }
  })
}

declare const self: Worker
self.addEventListener('message', (e: MessageEvent<Parameters<typeof ride>[0]>) => {
  void ride(e.data).then((out) => postMessage(out))
})
