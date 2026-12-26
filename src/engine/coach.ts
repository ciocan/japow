// Teaches the game while it is being played: one short line at the moment it is useful, a few times each, and then
// never again.

import type { Readout } from './module'

interface Lesson {
  id: string
  times: number
  when: (h: Readout) => boolean
  touch: string
  keys?: string // where the words differ without a touch screen
  now?: boolean // too urgent to wait for the last line to clear
}

const into = (h: Readout) => h.metres % 60
const KICKER = 4,
  DROP = 7

export const LESSONS: Lesson[] = [
  {
    id: 'edge',
    times: 5,
    now: true,
    when: (h) => h.wear > 0.6 && h.saves < 3,
    touch: 'Edge chattering? Ease off',
  },
  {
    id: 'lean',
    times: 3,
    when: (h) => h.metres > 3 && h.metres < 40,
    touch: 'Slide your left thumb to lean',
    keys: 'Lean with the left and right arrows',
  },
  { id: 'birds', times: 3, when: (h) => h.flock > 0, touch: 'Birds multiply your score' },
  { id: 'brave', times: 2, when: (h) => h.flock === 0 && h.metres > 70, touch: 'Birds wait on the brave line' },
  { id: 'swap', times: 2, when: (h) => h.chain > 0, touch: 'Swap edges to ride faster' },
  {
    id: 'flip',
    times: 3,
    when: (h) => h.chunk === KICKER && into(h) < 14,
    touch: 'Flick your right thumb off the lip',
    keys: 'Space off the lip, then an arrow to flip',
  },
  {
    id: 'grab',
    times: 2,
    when: (h) => h.chunk === DROP && into(h) < 14,
    touch: 'Hold your right thumb to grab, let go to land',
    keys: 'Hold Shift to grab, let go to land',
  },
  { id: 'gate', times: 2, when: (h) => h.metres > 1080 && h.metres < 1180, touch: 'The great gate is close' },
]

const SHOWN = 3.4 // seconds a line stays up

export class Coach {
  private quiet = 0
  private readonly told = new Set<string>() // in this run

  constructor(
    private readonly counts: Record<string, number>,
    private readonly touch: () => boolean,
  ) {}

  reset() {
    this.quiet = 0
    this.told.clear()
  }

  /** The line to show from this frame on, if a new one is due. */
  frame(h: Readout, dt: number): string | null {
    this.quiet -= dt
    for (const lesson of LESSONS) {
      if ((this.quiet > 0 && !lesson.now) || this.told.has(lesson.id)) continue
      if ((this.counts[lesson.id] ?? 0) >= lesson.times || !lesson.when(h)) continue
      this.told.add(lesson.id)
      this.counts[lesson.id] = (this.counts[lesson.id] ?? 0) + 1
      this.quiet = SHOWN
      return this.touch() ? lesson.touch : (lesson.keys ?? lesson.touch)
    }
    return null
  }
}
