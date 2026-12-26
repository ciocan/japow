// The greybox in docs/greybox.md. In the address, `?edge` rides step 1, `?edge=course` step 2 and `?edge=run` step 3.
// `?edge=ask` is step 1 again, but asks why you fell before saying so. Each step keeps a log on the phone, because the playtests are
// judged on what the logs say.

import { COURSE, E, FALL, LAB, RUN, type GameEvent, type Readout } from './module'

export type EdgeMode = 'edge' | 'ask' | 'course' | 'run'
/** Whether a step has chunks, birds and a score. */
export const scored = (mode: EdgeMode | null) => mode === 'course' || mode === 'run'

/** Seconds ridden, and how many of them in a deep lean. */
interface Spell {
  secs: number
  deep: number
}

/** One run. */
interface Run extends Spell {
  how: number
  kmh: number
  skids: number
  saves: number
  said?: number // what the rider thought had happened, 0 for no idea
  // Steps 2 and 3 only.
  score?: number
  metres?: number
  flock?: number // the most birds at once
  lines?: [chunk: number, risky: number][]
  many?: Spell // the part of the run with five birds or more
  where?: number // the chunk it ended in
  tricks?: number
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
  chunks: number
  risky: number
  few: number // `deep` with fewer than five birds, and with more
  many: number
}

/** How a greybox run ended. */
export interface Fall extends Run {
  mode: EdgeMode
  tally: Tally
  best: number // the best score before this run
}

const LATELY = 10,
  MANY = 5
// 60% of the deepest lean on pressed snow, in radians. Past it the edge wears.
const DEEP = 0.79
/** Metres to the great gate, as game/chunks.blood has it. */
export const GREAT_M = 1200

/** The greybox step the address asks for, or null for the normal game. */
export function edgeMode(): EdgeMode | null {
  const v = new URLSearchParams(location.search).get('edge')
  if (v === null) return null
  return v === 'ask' || v === 'course' || v === 'run' ? v : 'edge'
}
/** What to add to the mode that the module starts in. */
export const edgeFlag = (mode: EdgeMode | null) =>
  mode === null ? 0 : mode === 'run' ? RUN : mode === 'course' ? COURSE : LAB

export const FALLS: Record<number, { name: string; why: string } | undefined> = {
  [FALL.wash]: { name: 'Washed out', why: 'You held the skid too long' },
  [FALL.edge]: { name: 'Caught an edge', why: 'You swapped edges in a skid' },
  [FALL.landing]: { name: 'Bad landing', why: 'You came down before the trick was round' },
  [FALL.hit]: { name: 'Hit something', why: 'You rode into it' },
}

const key = (mode: EdgeMode) => (scored(mode) ? `japow-${mode}` : 'japow-edge')

function read(mode: EdgeMode): Run[] {
  try {
    return JSON.parse(localStorage.getItem(key(mode)) ?? '[]') as Run[]
  } catch {
    return []
  }
}
function write(mode: EdgeMode, runs: Run[]) {
  try {
    localStorage.setItem(key(mode), JSON.stringify(runs))
  } catch {
    /* storage can be blocked */
  }
}

const share = (deep: number, secs: number) => (secs > 0 ? deep / secs : 0)

function tally(runs: Run[]): Tally {
  const last = runs.slice(-LATELY),
    sum = (what: (r: Run) => number, of = last) => of.reduce((n, r) => n + what(r), 0)
  const secs = sum((r) => r.secs),
    deep = sum((r) => r.deep),
    manySecs = sum((r) => r.many?.secs ?? 0),
    manyDeep = sum((r) => r.many?.deep ?? 0)
  return {
    runs: runs.length,
    minutes: sum((r) => r.secs, runs) / 60,
    skids: sum((r) => r.skids),
    saves: sum((r) => r.saves),
    deep: share(deep, secs),
    asked: sum((r) => (r.said === undefined ? 0 : 1)),
    right: sum((r) => (r.said === r.how ? 1 : 0)),
    chunks: sum((r) => r.lines?.length ?? 0),
    risky: sum((r) => r.lines?.filter(([, risky]) => risky).length ?? 0),
    few: share(deep - manyDeep, secs - manySecs),
    many: share(manyDeep, manySecs),
  }
}

/** Keep what the rider said about the last fall. */
export function answer(mode: EdgeMode, said: number): Tally {
  const runs = read(mode),
    last = runs.at(-1)
  if (last) last.said = said
  write(mode, runs)
  return tally(runs)
}

/** Watches one run at a time. */
export class EdgeLog {
  private all: Spell = { secs: 0, deep: 0 }
  private many: Spell = { secs: 0, deep: 0 }
  private lines: [number, number][] = []
  private tricks = 0

  constructor(private readonly mode: EdgeMode) {}

  reset() {
    this.all = { secs: 0, deep: 0 }
    this.many = { secs: 0, deep: 0 }
    this.lines = []
    this.tricks = 0
  }

  event([code, a, b]: GameEvent) {
    if (code === E.line) this.lines.push([a, b])
    else if (code === E.trick) this.tricks++
  }

  frame(h: Readout, dt: number) {
    for (const spell of h.flock >= MANY ? [this.all, this.many] : [this.all]) {
      spell.secs += dt
      if (Math.abs(h.lean) > DEEP) spell.deep += dt
    }
  }

  end(h: Readout): Fall {
    const run: Run = {
      ...this.all,
      how: h.how,
      kmh: Math.round(h.fell * 3.6),
      skids: h.skids,
      saves: h.saves,
    }
    if (scored(this.mode)) {
      run.score = Math.floor(h.score)
      run.metres = Math.floor(h.metres)
      run.flock = h.best
      run.lines = this.lines
      run.many = this.many
      run.where = h.chunk
      run.tricks = this.tricks
    }
    const before = read(this.mode),
      runs = [...before, run]
    write(this.mode, runs)
    return { ...run, mode: this.mode, tally: tally(runs), best: Math.max(0, ...before.map((r) => r.score ?? 0)) }
  }
}
