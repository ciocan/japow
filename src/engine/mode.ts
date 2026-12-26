// Which game the address asks for. Nothing means the game itself. `?old` is the gates game it replaced, and `?edge`,
// `?edge=ask`, `?edge=course` and `?edge=run` are the playtest builds of docs/greybox.md.

import { COURSE, LAB, RUN } from './module'

export type Mode = 'play' | 'old' | 'edge' | 'ask' | 'course' | 'run'

/** What each mode adds to the number the module starts with, and what the page shows for it. */
export const RULES: Record<Mode, { flag: number; score: boolean; jumps: boolean }> = {
  play: { flag: RUN, score: true, jumps: true },
  old: { flag: 0, score: true, jumps: true },
  edge: { flag: LAB, score: false, jumps: false },
  ask: { flag: LAB, score: false, jumps: false },
  course: { flag: COURSE, score: true, jumps: false },
  run: { flag: RUN, score: true, jumps: true },
}

export function readMode(search: string): Mode {
  const asked = new URLSearchParams(search)
  if (asked.has('old')) return 'old'
  const step = asked.get('edge')
  if (step === null) return 'play'
  return step === 'ask' || step === 'course' || step === 'run' ? step : 'edge'
}
