// Teaches the game while it is being played: one short line at the moment it is useful, a few times each, and then
// never again.

import type { Game, Readout } from './module'

interface Lesson {
  id: string
  touch: string
  keys?: string // where the words differ without a touch screen
}

export const LESSONS: Lesson[] = [
  {
    id: 'edge',
    touch: 'Edge chattering? Ease off',
  },
  {
    id: 'lean',
    touch: 'Slide your left thumb to lean',
    keys: 'Lean with the left and right arrows',
  },
  { id: 'birds', touch: 'Birds multiply your score' },
  { id: 'brave', touch: 'Birds wait on the brave line' },
  { id: 'swap', touch: 'Swap edges to ride faster' },
  {
    id: 'flip',
    touch: 'Flick your right thumb off the lip',
    keys: 'Space off the lip, then an arrow to flip',
  },
  {
    id: 'grab',
    touch: 'Hold your right thumb to grab, let go to land',
    keys: 'Hold Shift to grab, let go to land',
  },
  { id: 'gate', touch: 'The great gate is close' },
]

export class Coach {
  private readonly state: number
  private readonly at: number

  constructor(
    private readonly game: Game,
    private readonly counts: Record<string, number>,
    private readonly touch: () => boolean,
  ) {
    this.state = game.reserve(game.e.jp_coach_size())
    this.at = game.reserve(LESSONS.length * 4)
  }

  reset() {
    this.game.e.jp_coach_reset(this.state)
  }

  frame(h: Readout, dt: number): string | null {
    const { e } = this.game,
      counts = new Uint32Array(e.memory.buffer, this.at, LESSONS.length)
    for (let i = 0; i < counts.length; i++) counts[i] = this.counts[LESSONS[i].id] ?? 0
    const i = e.jp_lesson(this.state, this.at, counts.length, dt, h.metres, h.wear, h.saves, h.flock, h.chain, h.chunk)
    if (i < 0) return null
    const lesson = LESSONS[i]
    this.counts[lesson.id] = counts[i]
    return this.touch() ? lesson.touch : (lesson.keys ?? lesson.touch)
  }
}
