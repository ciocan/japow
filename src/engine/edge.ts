// The greybox in docs/greybox.md. `?edge` in the address rides it, and `?edge=ask` asks why you fell before
// saying so. It keeps a log on the phone, because the playtest is judged on what the log says.

import { FALL, type Readout } from './module'

/** One run on the greybox mountain. */
interface Run {
  how: number
  kmh: number
  secs: number
  skids: number
  saves: number
  deep: number // seconds of deep lean
  said?: number // what the rider thought had happened, 0 for no idea
}

/** The last ten runs added up, and how long this phone has ridden in all. */
export interface Tally {
  runs: number
  minutes: number
  skids: number
  saves: number
  deep: number // share of the time spent leaning deep
  asked: number
  right: number
}

/** How a greybox run ended. */
export interface Fall extends Run {
  ask: boolean
  tally: Tally
}

const KEY = 'japow-edge',
  LATELY = 10
// 60% of the deepest lean on pressed snow, in radians. Past it the edge wears.
const DEEP = 0.79

/** The greybox mode the address asks for. */
export function edgeMode(): 'off' | 'on' | 'ask' {
  const v = new URLSearchParams(location.search).get('edge')
  return v === null ? 'off' : v === 'ask' ? 'ask' : 'on'
}

export const FALLS: Record<number, { name: string; why: string } | undefined> = {
  [FALL.wash]: { name: 'Washed out', why: 'You held the skid too long' },
  [FALL.edge]: { name: 'Caught an edge', why: 'You swapped edges in a skid' },
  [FALL.landing]: { name: 'Bad landing', why: 'You came down crooked' },
  [FALL.hit]: { name: 'Hit something', why: 'You rode into it' },
}

function read(): Run[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Run[]
  } catch {
    return []
  }
}
function write(runs: Run[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(runs))
  } catch {
    /* storage can be blocked */
  }
}

function tally(runs: Run[]): Tally {
  const last = runs.slice(-LATELY),
    sum = (of: Run[], what: (r: Run) => number) => of.reduce((n, r) => n + what(r), 0)
  return {
    runs: runs.length,
    minutes: sum(runs, (r) => r.secs) / 60,
    skids: sum(last, (r) => r.skids),
    saves: sum(last, (r) => r.saves),
    deep:
      sum(last, (r) => r.deep) /
      Math.max(
        sum(last, (r) => r.secs),
        1,
      ),
    asked: sum(last, (r) => (r.said === undefined ? 0 : 1)),
    right: sum(last, (r) => (r.said === r.how ? 1 : 0)),
  }
}

/** Keep what the rider said about the last fall. */
export function answer(said: number): Tally {
  const runs = read(),
    last = runs.at(-1)
  if (last) last.said = said
  write(runs)
  return tally(runs)
}

/** Watches one run at a time. */
export class EdgeLog {
  private secs = 0
  private deep = 0

  constructor(private readonly ask: boolean) {}

  reset() {
    this.secs = this.deep = 0
  }

  frame(h: Readout, dt: number) {
    this.secs += dt
    if (Math.abs(h.lean) > DEEP) this.deep += dt
  }

  end(h: Readout): Fall {
    const run: Run = {
      how: h.how,
      kmh: Math.round(h.fell * 3.6),
      secs: this.secs,
      skids: h.skids,
      saves: h.saves,
      deep: this.deep,
    }
    const runs = [...read(), run]
    write(runs)
    return { ...run, ask: this.ask, tally: tally(runs) }
  }
}
