// Which game the address asks for. Nothing means the game itself. `?old` is the gates game it replaced, and `?edge`,
// `?edge=ask`, `?edge=course` and `?edge=run` are the playtest builds of docs/greybox.md.

import {
  BANK_LINE,
  COURSE,
  POWDER_NOSE,
  RIGHT_FOOT,
  FORWARD_STANCE,
  TAPERED_TAIL,
  SET_BACK,
  DIRECTIONAL_FLEX,
  LAB,
  RAIL_LINE,
  RESORT,
  RUN,
  TRAINING,
} from './module'

// One complete setup. The individual changes can also be measured on their own.
export const POWDER_BOARD = POWDER_NOSE + TAPERED_TAIL + SET_BACK + DIRECTIONAL_FLEX

export interface Setup {
  powder: boolean
  forward: boolean
  right: boolean
}

export function equipment(setup: Setup) {
  return (setup.powder ? POWDER_BOARD : 0) + (setup.forward ? FORWARD_STANCE : 0) + (setup.right ? RIGHT_FOOT : 0)
}

/** Choose a first line without touching the rules of the ordinary run. */
export const OPENINGS = [
  { title: 'Full mountain', flag: 0 },
  { title: 'Side bank', flag: BANK_LINE },
  { title: 'Rail', flag: RAIL_LINE },
] as const

export type Mode = 'play' | 'practice' | 'old' | 'resort' | 'edge' | 'ask' | 'course' | 'run'

/** What each mode adds to the number the module starts with, and what the page shows for it. */
export const RULES: Record<Mode, { flag: number; score: boolean; jumps: boolean }> = {
  play: { flag: RUN, score: true, jumps: true },
  practice: { flag: RUN + TRAINING, score: true, jumps: true },
  old: { flag: 0, score: true, jumps: true },
  edge: { flag: LAB, score: false, jumps: false },
  ask: { flag: LAB, score: false, jumps: false },
  course: { flag: COURSE, score: true, jumps: false },
  run: { flag: RUN, score: true, jumps: true },
  // A real mountain, which needs the map that tools/resort/bake.ts makes.
  resort: { flag: RESORT, score: false, jumps: true },
}

export function readMode(search: string): Mode {
  const asked = new URLSearchParams(search)
  if (asked.has('old')) return 'old'
  if (asked.has('resort')) return 'resort'
  if (asked.has('practice')) return 'practice'
  const step = asked.get('edge')
  if (step === null) return 'play'
  return step === 'ask' || step === 'course' || step === 'run' ? step : 'edge'
}
