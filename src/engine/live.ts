// The connection to the live server, which lets riders on one resort see each other. live/PROTOCOL.md is what the two
// sides agreed on. The game never waits for any of this: without a connection it only rides alone.
//
// Names and places go to the server and nowhere else, so nothing here writes to the console.

import * as wire from './wire'

const PING_S = 10,
  FIRST_PINGS = 5,
  FIRST_MS = 150, // between the first ones
  AWAY_S = 120, // without a sign of the player before the page hangs up
  WELCOME_S = 12, // to wait for the first answer
  KEEP = 8, // answers to choose the best clock from
  FULL = 16_384 // bytes on their way before poses are left out

/** What a socket tells. */
export interface Heard {
  open: unknown
  message: { data: unknown }
  close: { code: number }
}
/** The parts of a WebSocket that this needs. */
export interface Socket {
  binaryType: string
  readyState: number
  bufferedAmount: number
  addEventListener: <K extends keyof Heard>(type: K, then: (e: Heard[K]) => void) => void
  send: (b: Uint8Array<ArrayBuffer>) => void
  close: (code?: number) => void
}
/** The world outside, which the tests make up. */
export interface World {
  now: () => number // ms since 1970
  after: (ms: number, then: () => void) => () => void // returns how to call it off
  random: () => number
  open: (url: string) => Socket
}
export const WORLD: World = {
  now: () => Date.now(),
  after: (ms, then) => {
    const id = setTimeout(then, ms)
    return () => clearTimeout(id)
  },
  random: Math.random,
  open: (url) => new WebSocket(url),
}

/** What the player should know: the page is too old for the server, or the server did not take the name. */
export type Note = 'old' | 'name' | null
export interface Listener {
  frame: (m: Extract<wire.Message, { type: 'frame' }>) => void
  dots: (at: [x: number, z: number][]) => void
  /** Nobody is there any more: the connection is gone. */
  lost: () => void
  note: (n: Note) => void
}

/** A private group uses the same clock, socket and pose batching as a public resort. */
export interface PrivateRide {
  join: () => Uint8Array<ArrayBuffer>
  welcome: (id: number) => void
  message: (b: ArrayBuffer) => void
  move: (b: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer> | null
  /** Milliseconds to the next try, or null to stop. */
  closed: (code: number, tries: number) => number | null
}

type State =
  | 'new'
  | 'calling'
  | 'on'
  | 'waiting' // for a moment to call again
  | 'away' // until the player comes back
  | 'done' // for good

/** How long to wait before calling again, in ms, or what to do instead. */
const AGAIN: Record<number, (random: number, tries: number) => number> = {
  1012: (r) => 1000 + r * 4000,
  4000: () => 1000,
  4002: () => 0,
  4003: () => 30_000,
  4005: () => 5000,
}
/** Anything else is trouble on the way, or a refusal that the browser cannot explain. */
const TROUBLE = (_: number, tries: number) => Math.min(5000 * 2 ** tries, 80_000)

export class Live {
  private socket: Socket | null = null
  private state: State = 'new'
  private tries = 0
  private seen: number // when the player last did something
  private began = 0
  private heard = 0
  private pinged = 0
  private pings = 0
  private readonly sent = new Map<number, number>()
  private clocks: { off: number; way: number }[] = []
  private off = 0 // ms that the server's clock is ahead
  private waiting: wire.Pose[] = []
  private last: { pose?: wire.Pose; chair?: Parameters<typeof wire.chair> } = {}
  private still = false
  private watching = false
  private stops = new Set<() => void>()

  constructor(
    private readonly url: string,
    private readonly colour: number,
    private name: string,
    private readonly to: Listener,
    private readonly world = WORLD,
    private readonly group?: PrivateRide,
  ) {
    this.seen = world.now()
  }

  /** The server's time, or this page's own until it knows better. */
  now() {
    return this.world.now() + this.off
  }

  get on() {
    return this.state === 'on'
  }

  start() {
    if (this.state !== 'new') return
    this.call()
    this.tick()
  }

  /** Hang up for good. */
  stop() {
    this.state = 'done'
    for (const stop of this.stops) stop()
    this.stops.clear()
    this.hangUp()
  }

  /** The player rode, touched or pressed something. */
  here() {
    this.seen = this.world.now()
    if (this.state === 'away') this.call()
  }

  /** Hello can only be said once, so a new name takes a new connection. */
  rename(name: string) {
    if (name === this.name) return
    this.name = name
    if (this.state === 'new' || this.state === 'away') return
    this.hangUp()
    this.tries = 0
    this.call()
  }

  /** How the rider stands now. Two poses share a message. */
  pose(p: wire.Pose) {
    this.last = { pose: p }
    if (!this.on) return
    this.waiting.push(p)
    if (this.waiting.length < 2) return
    this.move(wire.move(this.waiting), true)
    this.waiting = []
  }

  /** A change of line must leave every pose from the last run behind. */
  clear() {
    this.waiting = []
    this.last = {}
    this.still = false
  }

  command(b: Uint8Array<ArrayBuffer>) {
    if (this.group && this.on) this.send(b)
  }

  private move(b: Uint8Array<ArrayBuffer>, spare = false) {
    const packet = this.group ? this.group.move(b) : b
    if (packet) this.send(packet, spare)
  }

  /** The rider sits on a chair. */
  chair(lift: number, departed: number, at: ArrayLike<number>) {
    if (this.group) return
    this.waiting = []
    this.last = { chair: [lift, wire.low(departed), at] }
    if (this.on) this.send(wire.chair(...this.last.chair!))
  }

  /** The ride has stopped for a while, or goes on. The others still have to hear from a rider who stands still. */
  rest(on: boolean) {
    this.still = on
    if (on && this.waiting.length) this.repeat()
  }

  /** Ask for a dot for everybody on the mountain. */
  watch(on: boolean) {
    if (this.group || on === this.watching) return
    this.watching = on
    if (this.on) this.send(wire.dots(on))
  }

  // ── Inside ─────────────────────────────────────────────────────────────────

  private later(ms: number, then: () => void) {
    const stop = this.world.after(ms, () => {
      this.stops.delete(stop)
      then()
    })
    this.stops.add(stop)
  }

  private send(b: Uint8Array<ArrayBuffer>, spare = false) {
    const s = this.socket
    if (!s || s.readyState !== 1) return
    // On a line that is stuck, a pose would only come late. The next one says more.
    if (spare && s.bufferedAmount > FULL) return
    s.send(b)
  }

  private call() {
    this.hangUp()
    this.state = 'calling'
    this.began = this.world.now()
    let s: Socket
    try {
      s = this.socket = this.world.open(this.url)
    } catch {
      this.closed(1006)
      return
    }
    s.binaryType = 'arraybuffer'
    // After `hangUp` it is no longer this one, and nobody listens to what it still has to say.
    s.addEventListener('open', () => {
      if (this.socket === s) this.send(this.group?.join() ?? wire.hello(this.colour, this.name))
    })
    s.addEventListener('message', ({ data }) => {
      if (this.socket !== s || !(data instanceof ArrayBuffer)) return
      this.heard = this.world.now()
      const m = wire.read(data)
      if (m) this.hear(m)
      else if (this.on) this.group?.message(data)
    })
    s.addEventListener('close', ({ code }) => {
      if (this.socket !== s) return
      this.socket = null
      this.closed(code)
    })
  }

  /** Let go of the connection without listening to it any longer. */
  private hangUp() {
    const s = this.socket
    if (!s) return
    this.socket = null
    s.close(1000)
    if (this.state === 'on') this.to.lost()
  }

  private closed(code: number) {
    if (this.state === 'done') return
    if (this.state === 'on') this.to.lost()
    this.waiting = []
    if (this.group) {
      const ms = this.group.closed(code, this.tries++)
      if (ms === null) this.stop()
      else this.retry(ms)
      return
    }
    // Nobody is there to see it, so wait until somebody is.
    if (code === 4000 && this.world.now() - this.seen > PING_S * 1000) {
      this.state = 'away'
      return
    }
    if (code === 4001 || code === 4004) {
      this.state = 'done'
      if (code === 4001) this.to.note('old')
      return
    }
    if (code === 4002) {
      // Riding on without a name is better than riding alone.
      this.name = ''
      this.to.note('name')
    }
    const ms = (AGAIN[code] ?? TROUBLE)(this.world.random(), this.tries)
    if (!AGAIN[code]) this.tries++
    this.retry(ms)
  }

  private retry(ms: number) {
    this.state = 'waiting'
    const mine = this.began
    this.later(ms, () => {
      if (this.state === 'waiting' && this.began === mine) this.call()
    })
  }

  private hear(m: wire.Message) {
    if (m.type === 'welcome') {
      this.state = 'on'
      this.tries = 0
      this.clocks = []
      this.sent.clear()
      this.group?.welcome(m.id)
      this.off = m.unix - this.world.now()
      this.pinged = this.world.now()
      for (let i = 0; i < FIRST_PINGS; i++) this.later(i * FIRST_MS, () => this.ping())
      if (this.watching) this.send(wire.dots(true))
      // Somebody who waits on the mountain is there for the others at once.
      if (this.still) this.repeat()
    } else if (m.type === 'pong') this.tune(m.number, m.unix)
    else if (m.type === 'frame') this.to.frame(m)
    else this.to.dots(m.dots)
  }

  private ping() {
    if (!this.on) return
    this.pinged = this.world.now()
    this.sent.set(++this.pings, this.pinged)
    // An answer that has not come after this long is not coming.
    this.sent.delete(this.pings - KEEP)
    this.send(wire.ping(this.pings))
  }

  /** Set the clock by the answer that was quickest to come back. */
  private tune(number: number, unix: number) {
    const from = this.sent.get(number),
      now = this.world.now()
    if (from === undefined) return
    this.sent.delete(number)
    const way = now - from,
      off = unix + way / 2 - now
    // When this page's own clock was changed, the older answers say nothing any more.
    this.clocks = this.clocks.filter((c) => Math.abs(c.off - off) <= (c.way + way) / 2 + 250).slice(1 - KEEP)
    this.clocks.push({ off, way })
    this.off = this.clocks.reduce((a, b) => (b.way < a.way ? b : a)).off
  }

  /** Say again where the rider is. */
  private repeat() {
    const { pose, chair } = this.last
    this.waiting = []
    if (chair) this.send(wire.chair(...chair))
    else if (pose) {
      // Nobody was put anywhere since the last time.
      this.last.pose = { ...pose, time: wire.low(this.now()), flags: pose.flags & ~wire.MOVED }
      this.move(wire.move([{ ...this.last.pose, flags: pose.flags }]))
    }
  }

  /** Once a second, also while the game's own loop stands still. */
  private tick() {
    const now = this.world.now()
    if (this.on) {
      if (now - this.pinged >= PING_S * 1000) this.ping()
      if (this.still) this.repeat()
    }
    // A mobile handover can leave the old socket open without even a Pong.
    if (
      (this.state === 'calling' && now - this.began > WELCOME_S * 1000) ||
      (this.group && this.on && now - this.heard > (PING_S + 5) * 1000)
    ) {
      this.hangUp()
      this.state = 'calling'
      this.closed(1006)
    }
    if (
      !this.group &&
      (this.state === 'on' || this.state === 'calling' || this.state === 'waiting') &&
      now - this.seen >= AWAY_S * 1000
    ) {
      this.hangUp()
      this.state = 'away'
    }
    if (this.state !== 'done') this.later(1000, () => this.tick())
  }
}
