// Which game the address asks for. Nothing means the game itself. `?old` is the gates game it replaced, and `?edge`,
// `?edge=ask`, `?edge=course` and `?edge=run` are the playtest builds of docs/greybox.md.

import {
  BANK_LINE,
  COURSE,
  CONTACT,
  RIDING,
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

export type Mode = 'play' | 'practice' | 'old' | 'resort' | 'fox' | 'friends' | 'edge' | 'ask' | 'course' | 'run'

/** The same starting mode on the page and when the server rides a recording. */
export const RANKED = RIDING + RUN + CONTACT

interface Rules {
  flag: number
  score: boolean
  /** What the stats count: runs that end in a fall, rides that go on until the player leaves, or nothing. A new mode
   *  that players can find has to count something. AGENTS.md says how. */
  stats: 'runs' | 'rides' | null
}

/** What each mode adds to the number the module starts with, and what the page shows for it. */
export const RULES: Record<Mode, Rules> = {
  play: { flag: RUN + CONTACT, score: true, stats: 'runs' },
  practice: { flag: RUN + TRAINING, score: true, stats: 'runs' },
  old: { flag: CONTACT, score: true, stats: null },
  edge: { flag: LAB + CONTACT, score: false, stats: null },
  ask: { flag: LAB + CONTACT, score: false, stats: null },
  course: { flag: COURSE + CONTACT, score: true, stats: null },
  run: { flag: RUN + CONTACT, score: true, stats: null },
  // A real mountain, which needs the map that tools/resort/bake.ts makes.
  resort: { flag: RESORT + CONTACT, score: false, stats: 'rides' },
  fox: { flag: RESORT + CONTACT, score: false, stats: 'rides' },
  friends: { flag: RESORT + CONTACT, score: false, stats: 'rides' },
}

export function resortMode(map: string, search: string): 'resort' | 'fox' {
  return (map === 'rusutsu' || map === 'hirafu') && new URLSearchParams(search).has('fox') ? 'fox' : 'resort'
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
