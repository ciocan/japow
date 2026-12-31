// The page's side of the stats. The game never waits for it, and with no connection the events are lost. Nothing is
// sent during a ride: what happens in one goes out after it, or when the page is put away.

import { countEvents } from '../server/functions'
import { recognise } from './browser'
import { BUTTONS, MOST, type Batch, type Event, type Trouble } from './stats'

const KEY = 'japow-stats',
  OFF = 'off',
  YEAR = 365 * 86_400_000

/** The random ID of this browser, and when it was made. */
interface Player {
  id: string
  since: number
}
type Kept = Player | typeof OFF | null

function makeId() {
  // randomUUID is missing on a phone that opens the dev server over plain HTTP.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
}

const here = () => recognise(navigator.userAgent, navigator.maxTouchPoints)
/** Places in a batch that presses leave free, for the start and the end of a ride, its frame rate and any trouble. */
const SPARE = 6
const tidy = (n: number) => Math.round(n * 100) / 100

/** The page may be closing, and a normal request would be dropped with it. */
const send = (data: Batch) =>
  countEvents({ data, fetch: (url, init) => fetch(url, { ...init, keepalive: true }) }).catch(() => {})

export class Counter {
  private kept: Kept = null // for a browser that blocks storage
  private made = '' // the ID, if this visit made it
  private where = '' // what is on the screen, or nothing where nothing is counted
  private queue: Event[] = []
  private asked = 0 // when the page on the screen was asked for
  private loading = false
  private pages = 0
  private runs = 0
  private ends = 0
  private ride: { ms: number; frames: number; level: number } | null = null
  private listening = false

  constructor(private readonly now: () => number = Date.now) {}

  private read(): Kept {
    try {
      const text = localStorage.getItem(KEY)
      if (text === null) return null
      if (text === OFF) return OFF
      const { id, since } = JSON.parse(text) as Player
      return typeof id === 'string' && typeof since === 'number' ? { id, since } : null
    } catch {
      return this.kept
    }
  }

  private keep(kept: Kept) {
    this.kept = kept
    try {
      if (kept === null) localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, kept === OFF ? OFF : JSON.stringify(kept))
    } catch {
      /* storage can be blocked */
    }
  }

  /** The ID to count under, or null once the player has turned the stats off, here or in another tab. */
  private who() {
    const kept = this.read()
    if (kept === OFF) return null
    if (kept && this.now() - kept.since < YEAR) return kept.id
    this.made = makeId()
    this.keep({ id: this.made, since: this.now() })
    return this.made
  }

  get on() {
    return this.read() !== OFF
  }

  /** The player's own switch. Off deletes the ID, and on makes a new one. */
  turn(on: boolean) {
    this.queue = []
    this.ride = null
    this.keep(on ? null : OFF)
  }

  private count(event: Omit<Event, 'where'>) {
    if (this.where && this.queue.length < MOST && this.who()) this.queue.push({ ...event, where: this.where })
  }

  private flush() {
    const events = this.queue
    if (!events.length) return
    this.queue = []
    const id = this.who()
    if (id) void send({ id, device: matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop', events })
  }

  /** Another page is on the screen. `where` is empty for one that is not counted. */
  visit(where: string) {
    this.where = where
    this.asked = this.pages ? performance.now() : 0 // the first page was asked for before there were any scripts
    this.loading = true
    this.listen()
  }

  /** The page works. Calling it again does nothing. */
  ready() {
    if (!this.loading) return
    this.open((performance.now() - this.asked) / 1000)
    this.flush()
  }

  /** `secs` is 0 for a page that never got as far as working. */
  private open(secs: number) {
    if (!this.loading) return
    this.loading = false
    const id = this.where && this.who()
    if (id) this.count({ event: 'open', what: id === this.made ? 'new' : 'back', secs: tidy(secs), nth: ++this.pages })
  }

  /** A ride begins, or goes on after a pause. */
  start(what: 'new' | 'daily' | '') {
    if (this.ride || !this.where || !this.on) return
    this.ride = { ms: 0, frames: 0, level: 0 }
    this.count({ event: 'start', what, nth: ++this.runs })
  }

  /** A frame of the ride that took `ms`, at a level of detail. */
  frame(ms: number, level: number) {
    if (!this.ride) return
    this.ride.ms += ms
    this.ride.frames++
    this.ride.level = level
  }

  private stop(event: Omit<Event, 'where'>) {
    if (!this.ride) return
    const { ms, frames, level } = this.ride,
      secs = tidy(ms / 1000)
    this.ride = null
    this.count({ ...event, secs })
    if (frames) this.count({ event: 'frames', what: '', secs, fps: tidy((frames * 1000) / ms), level, ...here() })
  }

  /** A fall has ended the run. It goes out once the frame is done. */
  end({ what, metres, score }: { what: string; metres: number; score: number }) {
    if (!this.ride) return
    this.stop({ event: 'end', what, nth: ++this.ends, metres: Math.floor(metres), score: Math.floor(score) })
    setTimeout(() => this.flush())
  }

  /** The player has left the ride before its end. */
  quit() {
    if (!this.ride) return
    this.stop({ event: 'quit', what: '' })
    setTimeout(() => this.flush())
  }

  press(id: string) {
    if (!(BUTTONS as readonly string[]).includes(id) || this.queue.length >= MOST - SPARE) return
    this.count({ event: 'press', what: id })
  }

  trouble(what: Trouble) {
    this.open(0)
    this.count({ event: 'trouble', what, ...here() })
    this.flush()
  }

  /** The page goes away, so whatever there is has to go now. */
  leave() {
    this.open(0)
    this.stop({ event: 'quit', what: '' })
    this.flush()
  }

  private listen() {
    if (this.listening || typeof window === 'undefined') return
    this.listening = true
    // On the way down, because some buttons are gone from the page once they have done their work.
    window.addEventListener('click', (e) => this.press((e.target as Element).closest('button, a')?.id ?? ''), true)
    // A phone may never bring the page back, and does not say so.
    document.addEventListener('visibilitychange', () => document.hidden && this.flush())
    window.addEventListener('pagehide', () => this.leave())
  }
}

/** One for the page, however many screens it shows. */
export const counter = new Counter()
