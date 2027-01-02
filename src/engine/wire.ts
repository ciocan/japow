// The messages of the live server as bytes. live/PROTOCOL.md says what is in them. Nothing here reads or sends anything.
// Places are in metres here, and in steps of 1/256 m on the way.

export const VERSION = 1
/** The bits of a pose's flags. */
export const MOVED = 1, // just put somewhere else
  FLYING = 2,
  FALLING = 4

const POSE = 80, // bytes that the server passes on without looking
  STEPS = 256, // to a metre
  FAR = 2 ** 23

/** Where a rider is and how they stand, `time` in the low 32 bits of the server's clock. */
export interface Pose {
  time: number
  flags: number
  at: ArrayLike<number>
  pose: Uint8Array
}
export interface Newcomer {
  id: number
  colour: number
  name: string
}
export interface Moved {
  id: number
  age: number // ms before the time of the Frame, and less than 0 for a clock that is ahead
  flags: number
  at: number[]
  pose: Uint8Array
}
export interface Seated {
  id: number
  lift: number
  seat: number
  departed: number // low 32 bits
}
export type Message =
  | { type: 'welcome'; version: number; id: number; unix: number; riders: number }
  | { type: 'frame'; time: number; gone: number[]; new: Newcomer[]; moves: Moved[]; chairs: Seated[] }
  | { type: 'dots'; dots: [x: number, z: number][] }
  | { type: 'pong'; number: number; unix: number; riders: number }

/** The low 32 bits of a time in ms. */
export const low = (unix: number) => unix % 2 ** 32
/** The whole time that these low bits belong to, going by a clock that is less than 24 days off. */
export const whole = (time: number, now: number) => now + ((time - low(now)) | 0)

/** A place in the steps of the messages, held to what fits. */
export const at = (p: ArrayLike<number>) =>
  [0, 1, 2].map((i) => Math.min(Math.max(Math.round(p[i] * STEPS) || 0, -FAR), FAR - 1))

// ── From the page ────────────────────────────────────────────────────────────

function put(v: DataView, o: number, p: ArrayLike<number>) {
  at(p).forEach((n, i) => {
    v.setUint16(o + i * 3, n & 0xffff, true)
    v.setInt8(o + i * 3 + 2, n >> 16)
  })
}

export function hello(colour: number, name: string) {
  const text = new TextEncoder().encode(name)
  return new Uint8Array([1, VERSION, colour, text.length, ...text])
}

/** Up to four poses, the oldest first. */
export function move(poses: Pose[]) {
  const one = 14 + POSE,
    b = new Uint8Array(2 + poses.length * one),
    v = new DataView(b.buffer)
  b.set([2, poses.length])
  poses.forEach((p, i) => {
    const o = 2 + i * one
    v.setUint32(o, p.time, true)
    v.setUint8(o + 4, p.flags)
    put(v, o + 5, p.at)
    b.set(p.pose, o + 14)
  })
  return b
}

export function chair(lift: number, departed: number, p: ArrayLike<number>) {
  const b = new Uint8Array(15),
    v = new DataView(b.buffer)
  b.set([3, lift])
  v.setUint32(2, departed, true)
  put(v, 6, p)
  return b
}

export function ping(number: number) {
  const b = new Uint8Array(5)
  b[0] = 4
  new DataView(b.buffer).setUint32(1, number, true)
  return b
}

export const dots = (on: boolean) => new Uint8Array([5, on ? 1 : 0])

// ── To the page ──────────────────────────────────────────────────────────────

/** Reads one number after the other. Past the end it throws, and `read` answers that. */
export class Reader {
  private i = 0
  private readonly v: DataView
  constructor(private readonly b: ArrayBufferLike) {
    this.v = new DataView(b)
  }
  private on(n: number) {
    this.i += n
    return this.i - n
  }
  get done() {
    return this.i === this.v.byteLength
  }
  u8 = () => this.v.getUint8(this.on(1))
  u16 = () => this.v.getUint16(this.on(2), true)
  i16 = () => this.v.getInt16(this.on(2), true)
  u32 = () => this.v.getUint32(this.on(4), true)
  u64 = () => Number(this.v.getBigUint64(this.on(8), true))
  metres = () => {
    const o = this.on(3)
    return (this.v.getUint16(o, true) + this.v.getInt8(o + 2) * 65536) / STEPS
  }
  raw = (n: number) => new Uint8Array(this.b, this.on(n), n)
  text = () => new TextDecoder().decode(this.raw(this.u8()))
  many = <T>(n: number, one: () => T) => Array.from({ length: n }, one)
}

const READ: Record<number, (r: Reader) => Message> = {
  0x81: (r) => ({ type: 'welcome', version: r.u8(), id: r.u16(), unix: r.u64(), riders: r.u16() }),
  0x82: (r) => ({
    type: 'frame',
    time: r.u32(),
    gone: r.many(r.u8(), r.u16),
    new: r.many(r.u8(), () => ({ id: r.u16(), colour: r.u8(), name: r.text() })),
    moves: r.many(r.u8(), () => ({
      id: r.u16(),
      age: r.i16(),
      flags: r.u8(),
      at: [r.metres(), r.metres(), r.metres()],
      pose: r.raw(POSE),
    })),
    chairs: r.many(r.u8(), () => ({ id: r.u16(), lift: r.u8(), seat: r.u8(), departed: r.u32() })),
  }),
  0x83: (r) => ({ type: 'dots', dots: r.many(r.u16(), () => [r.i16(), r.i16()]) }),
  0x84: (r) => ({ type: 'pong', number: r.u32(), unix: r.u64(), riders: r.u16() }),
}

/** What a message says, or null when it is not one of the server's. */
export function read(b: ArrayBufferLike): Message | null {
  try {
    const r = new Reader(b),
      m = READ[r.u8()]?.(r)
    return m && r.done ? m : null
  } catch {
    return null
  }
}
