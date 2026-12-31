// The page's pass, which says that Cloudflare Turnstile took this browser for a real one. The server keeps no run
// without it. The game never waits for it: the check starts on the title, and a run only needs the pass at its end.

import { checkIn } from '../server/functions'
import { inTime } from './in-time'
import { solve } from './turnstile'

/** The server takes a pass for a day. Get the next one before that, so that no run ends on an old one. */
const FRESH = 20 * 3_600_000

export class Pass {
  /** Whether it is known by now if this browser gets one. */
  settled = false
  private kept = ''
  private since = 0
  private asking: Promise<string | null> | null = null

  constructor(
    private readonly answer: () => Promise<string | null> = solve,
    private readonly clock: () => number = Date.now,
  ) {}

  /** The pass, if there is one already. */
  get now() {
    return this.kept && this.clock() - this.since < FRESH ? this.kept : null
  }

  /** The pass, once the check is through. Null if this browser does not get one, and then the next call tries again. */
  get(): Promise<string | null> {
    if (this.now) return Promise.resolve(this.now)
    this.asking ??= this.ask().finally(() => {
      this.asking = null
      this.settled = true
    })
    return this.asking
  }

  /** The server did not take it. */
  drop() {
    this.kept = ''
  }

  private async ask() {
    try {
      const answer = await this.answer(),
        got = answer && (await inTime(checkIn({ data: { answer } }), 15_000))
      if (!got) return null
      this.kept = got
      this.since = this.clock()
      return got
    } catch {
      return null
    }
  }
}

/** One for the page, so that it is checked once. */
export const pass = new Pass()
