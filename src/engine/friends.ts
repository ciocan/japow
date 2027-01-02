import type { Choice } from './fox-book'
import { LINES } from './fox-index'
import {
  CREATE,
  hex,
  join,
  leave,
  readGroup,
  turn,
  type Group,
  type Join,
  type Command,
  type Rider,
} from './friend-wire'
import { Live, type Listener, type World } from './live'
import { low, type Newcomer } from './wire'

type Problem = { message: string; reload?: boolean }

type View = {
  group?: Group
  me?: Rider
  online: boolean
  error?: Problem
  ready: boolean
  trouble?: string
  riding: boolean
  ended?: 'finished' | 'out'
  card?: { points: number[]; lost: number; accuracy: number; birds: number }
}

export const START_GAP = 600

export function choice(g: Pick<Group, 'line' | 'draw'>): Choice {
  const line = LINES[g.line]
  return { line, path: g.draw % line.paths }
}

/** Let riders tie. Crossing first matters only for how much time the others have left. */
export function places(riders: Rider[]) {
  const done = riders.filter((r) => r.status === 'finished').sort((a, b) => b.score - a.score)
  const riding = riders.filter((r) => r.status === 'riding').sort((a, b) => b.score - a.score)
  return [...done, ...riding, ...riders.filter((r) => r.status !== 'riding' && r.status !== 'finished')].map((r) => ({
    rider: r,
    place: r.status === 'finished' ? done.findIndex((p) => p.score === r.score) + 1 : 0,
  }))
}

export const riderName = (r: Newcomer) => r.name || 'Rider ' + r.id

const closed: Partial<Record<number, Problem>> = {
  4001: { message: 'You and your friends need the same version.', reload: true },
  4002: { message: 'Please try another name.' },
  4003: { message: 'The mountain is full. Try again in a minute.' },
  4004: { message: 'The group could not read this message.', reload: true },
  4006: { message: 'This group has closed. Ask for a new link.' },
  4007: { message: 'All six places are taken. Try again after someone leaves.' },
}

/** One socket for the whole visit, even when the next run is on the other mountain. */
export class Friends {
  readonly live: Live
  private id = 0
  private state: View = { online: false, ready: false, riding: false }
  private listeners = new Set<() => void>()
  private known = new Map<number, Newcomer>()
  private player?: Pick<Listener, 'frame' | 'lost'>
  private last = 0
  private result?: Extract<Command, { type: 'finish' }> | { type: 'out' }

  constructor(
    url: string,
    private readonly entry: Join,
    world?: World,
  ) {
    this.live = new Live(
      url,
      entry.colour,
      entry.name,
      {
        frame: (m) => {
          for (const id of m.gone) this.known.delete(id)
          for (const r of m.new) {
            r.name = riderName(r)
            this.known.set(r.id, r)
          }
          this.player?.frame(m)
        },
        lost: () => {
          this.known.clear()
          this.player?.lost()
        },
        dots() {},
        note() {},
      },
      world,
      {
        join: () => join(this.entry),
        welcome: (id) => {
          this.id = id
        },
        message: (b) => {
          const group = readGroup(b)
          if (group) this.hear(group)
        },
        move: (data) => {
          const { group, me, online } = this.state
          return group && online && me?.status === 'riding' && !this.result
            ? turn(group.number, { type: 'move', data })
            : null
        },
        closed: (code, tries) => {
          const error =
            closed[code] ??
            (!this.state.group && tries >= 3
              ? { message: 'Could not reach the group. Check your connection and try again.' }
              : undefined)
          this.update({ online: false, error })
          if (error) return null
          // The old socket can take a moment to go away when a phone changes networks.
          return code === 4008 ? 1500 : Math.min(500 * 2 ** tries, 4000)
        },
      },
    )
  }

  get = () => this.state
  subscribe = (notify: () => void) => {
    this.listeners.add(notify)
    return () => {
      this.listeners.delete(notify)
    }
  }
  private update(patch: Partial<View>) {
    this.state = { ...this.state, ...patch }
    for (const notify of this.listeners) notify()
  }

  private hear(group: Group) {
    const me = group.riders.find((p) => p.id === this.id)
    if (!me || (this.entry.key !== CREATE && this.entry.key !== group.key)) return
    this.entry.key = group.key
    const fresh = group.number !== this.state.group?.number || this.id !== this.state.me?.id
    if (fresh) {
      this.last = 0
      this.result = undefined
      this.known.clear()
      this.live.clear()
    }
    const returned = !this.state.online
    this.update({
      group,
      me,
      online: true,
      ...(fresh ? { ready: false, riding: false, trouble: undefined, ended: undefined, card: undefined } : {}),
    })
    // A finish can have been in flight when the phone went offline.
    if (returned && me.status === 'riding' && this.result) this.act(this.result)
  }

  /** The renderer can change after the browser gives back the graphics context. */
  attach(to: Pick<Listener, 'frame' | 'lost'>) {
    this.player = to
    if (this.known.size)
      to.frame({
        type: 'frame',
        time: low(this.live.now()),
        new: [...this.known.values()],
        gone: [],
        moves: [],
        chairs: [],
      })
    return () => {
      if (this.player === to) this.player = undefined
    }
  }

  get choice() {
    return choice(this.state.group!)
  }
  get draw() {
    return this.state.group!.draw
  }
  get colour() {
    return this.state.me!.colour
  }
  get start() {
    return this.state.group!.start + this.state.me!.order * START_GAP
  }

  prepared() {
    this.update({ ready: true, trouble: undefined })
  }
  problem(text: string) {
    this.update({ trouble: text })
    if (text && this.state.me?.status === 'ready') this.act({ type: 'ready', data: 0 })
  }
  riding(on: boolean) {
    if (on !== this.state.riding) this.update({ riding: on })
  }
  go() {
    return this.state.me?.status === 'riding' && this.live.now() >= this.start
  }
  act(command: Command) {
    const { group, online } = this.state
    if (online && group) this.live.command(turn(group.number, command))
  }
  /** Ask the game for distance only twice a second. */
  due() {
    const now = this.live.now()
    if (this.result || !this.state.online || now < this.last + 500 || this.state.me?.status !== 'riding') return false
    this.last = now
    return true
  }
  progress(metres: number, score: number) {
    this.act({ type: 'progress', data: [Math.max(0, Math.round(metres)), score] })
  }
  finish(score?: number, card?: View['card']) {
    if (this.result || this.state.me?.status !== 'riding') return
    this.result = score === undefined ? { type: 'out' } : { type: 'finish', data: score }
    this.act(this.result)
    this.live.clear()
    this.update({ riding: false, ended: score === undefined ? 'out' : 'finished', card })
  }
  leave() {
    this.live.command(leave())
    this.live.stop()
  }
}

export function connect(key: string, line: number, colour: number, name: string) {
  // A local phone comes through the same address as the page, including a development tunnel.
  const base = import.meta.env.DEV
    ? (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host
    : 'wss://live.japow.run'
  const ticket = hex(crypto.getRandomValues(new Uint8Array(16)))
  return new Friends(base + '/ws/fox', { key, line, colour, name, ticket, build: __FOX_BUILD__ })
}
