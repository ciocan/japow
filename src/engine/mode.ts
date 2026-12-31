// Which game the address asks for. Nothing means the game itself. `?old` is the gates game it replaced, and `?edge`,
// `?edge=ask`, `?edge=course` and `?edge=run` are the playtest builds of docs/greybox.md.

import { COURSE, LAB, RESORT, RUN } from './module'

export type Mode = 'play' | 'old' | 'resort' | 'edge' | 'ask' | 'course' | 'run'

interface Rules {
  flag: number
  score: boolean
  jumps: boolean
  /** What the stats count: runs that end in a fall, rides that go on until the player leaves, or nothing. A new mode
   *  that players can find has to count something. AGENTS.md says how. */
  stats: 'runs' | 'rides' | null
}

/** What each mode adds to the number the module starts with, and what the page shows for it. */
export const RULES: Record<Mode, Rules> = {
  play: { flag: RUN, score: true, jumps: true, stats: 'runs' },
  old: { flag: 0, score: true, jumps: true, stats: null },
  edge: { flag: LAB, score: false, jumps: false, stats: null },
  ask: { flag: LAB, score: false, jumps: false, stats: null },
  course: { flag: COURSE, score: true, jumps: false, stats: null },
  run: { flag: RUN, score: true, jumps: true, stats: null },
  // A real mountain, which needs the map that tools/resort/bake.ts makes.
  resort: { flag: RESORT, score: false, jumps: true, stats: 'rides' },
}

export function readMode(search: string): Mode {
  const asked = new URLSearchParams(search)
  if (asked.has('old')) return 'old'
  if (asked.has('resort')) return 'resort'
  const step = asked.get('edge')
  if (step === null) return 'play'
  return step === 'ask' || step === 'course' || step === 'run' ? step : 'edge'
}
