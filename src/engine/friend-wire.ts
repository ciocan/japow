// The private messages on /ws/fox. See live/PROTOCOL.md and the Rust examples in it.
import { LINES } from './fox-index'
import { hello, Reader } from './wire'

const phases = ['waiting', 'riding', 'results'] as const
const states = ['waiting', 'ready', 'riding', 'finished', 'out', 'next'] as const

export type Vote = 0 | 1 | 2
export type Rider = {
  id: number
  colour: number
  name: string
  connected: boolean
  status: (typeof states)[number]
  order: number
  vote: Vote
  metres: number
  score: number
}
export type Group = {
  type: 'group'
  key: string
  number: number
  draw: number
  line: number
  host: number
  phase: (typeof phases)[number]
  start: number
  until: number
  riders: Rider[]
}

export const SEATS = 6,
  CREATE = '0'.repeat(32)
export const hex = (b: Uint8Array) => Array.from(b, (n) => n.toString(16).padStart(2, '0')).join('')
const bytes = (hex: string, n: number) => {
  if (hex.length !== n * 2 || !/^[0-9a-f]+$/.test(hex)) throw Error('Invalid invitation')
  return Uint8Array.from({ length: n }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16))
}

/** A missing fragment means a new group. A damaged invitation must never make a new one. */
export function invitation(hash: string) {
  if (!hash) return CREATE
  const key = hash.slice(1).toLowerCase()
  return /^#[\da-f]{32}$/i.test(hash) && key !== CREATE ? key : null
}

export type Join = {
  line: number
  colour: number
  name: string
  key: string
  ticket: string
  build: string
}

export function join(j: Join) {
  return new Uint8Array([
    0x10,
    j.line,
    ...bytes(j.build, 6),
    ...bytes(j.key, 16),
    ...bytes(j.ticket, 16),
    ...hello(j.colour, j.name),
  ])
}

export type Command =
  | { type: 'ready'; data: 0 | 1 }
  | { type: 'pick'; data: number }
  | { type: 'start' | 'out' }
  | { type: 'progress'; data: [metres: number, score: number] }
  | { type: 'finish'; data: number }
  | { type: 'vote'; data: 1 | 2 }
  | { type: 'move'; data: Uint8Array }

const tags = { ready: 0x11, pick: 0x12, start: 0x13, progress: 0x14, finish: 0x15, out: 0x16, vote: 0x17, move: 0x18 }
const sizes = { ready: 1, pick: 1, start: 0, progress: 6, finish: 4, out: 0, vote: 1 }

export function turn(number: number, cmd: Command) {
  const b = new Uint8Array(5 + (cmd.type === 'move' ? cmd.data.length : sizes[cmd.type])),
    v = new DataView(b.buffer)
  b[0] = tags[cmd.type]
  v.setUint32(1, number, true)
  switch (cmd.type) {
    case 'ready':
    case 'pick':
    case 'vote':
      b[5] = cmd.data
      break
    case 'progress':
      v.setUint16(5, cmd.data[0], true)
      v.setUint32(7, cmd.data[1], true)
      break
    case 'finish':
      v.setUint32(5, cmd.data, true)
      break
    case 'move':
      b.set(cmd.data, 5)
  }
  return b
}

export const leave = () => new Uint8Array([0x19])

export function readGroup(buffer: ArrayBufferLike): Group | null {
  try {
    const r = new Reader(buffer)
    if (r.u8() !== 0x90) return null
    const key = hex(r.raw(16)),
      number = r.u32(),
      draw = r.u32(),
      line = r.u8(),
      host = r.u8(),
      phase = phases[r.u8()],
      start = r.u64(),
      until = r.u64(),
      count = r.u8()
    if (
      !phase ||
      key === CREATE ||
      !LINES[line] ||
      count < 1 ||
      count > SEATS ||
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(until)
    )
      return null
    const riders: Rider[] = []
    for (let i = 0; i < count; i++) {
      const id = r.u8(),
        colour = r.u8(),
        here = r.u8(),
        status = states[r.u8()],
        order = r.u8(),
        vote = r.u8(),
        metres = r.u16(),
        score = r.u32(),
        name = r.text()
      if (
        id < 1 ||
        id > SEATS ||
        riders.some((p) => p.id === id) ||
        colour >= 16 ||
        here > 1 ||
        !status ||
        order >= SEATS ||
        (vote !== 0 && vote !== 1 && vote !== 2)
      )
        return null
      riders.push({ id, colour, connected: !!here, status, order, vote, metres, score, name })
    }
    if (!r.done || !riders.some((p) => p.id === host)) return null
    return { type: 'group', key, number, draw, line, host, phase, start, until, riders }
  } catch {
    return null
  }
}
