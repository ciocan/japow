// What a player did in a run, frame by frame. The server rides it again to find the score, so the game has to be given
// exactly what is written here: `Recorder.take` rounds the controls first and the ride gets the rounded ones.

import { MAX_FRAMES, MOVE, TICK, type Game } from './module'
export { MAX_FRAMES }

export class Recorder {
  private bytes = new DataView(new ArrayBuffer(MOVE * 8192))
  private frames = 0
  private readonly at: number

  constructor(private readonly game: Game) {
    this.at = game.reserve(3 * 8)
  }

  reset() {
    this.frames = 0
    new Float64Array(this.game.e.memory.buffer, this.at, 3).fill(0)
  }

  /** Write the four bytes from Blood. The first double keeps the fraction of a tick left for next time. */
  take(dt: number, steer: number, hold: number, flags: number) {
    const { e } = this.game,
      move = e.jp_record(this.at, 3, dt, steer, hold, flags),
      rounded = new Float64Array(e.memory.buffer, this.at, 3)
    if (this.frames < MAX_FRAMES) {
      const at = this.frames * MOVE
      if (at === this.bytes.byteLength) {
        const more = new Uint8Array(at * 2)
        more.set(new Uint8Array(this.bytes.buffer))
        this.bytes = new DataView(more.buffer)
      }
      this.bytes.setUint32(at, move, true)
    }
    this.frames++
    return { dt: rounded[1], steer: rounded[2] }
  }

  get moves() {
    return this.frames > MAX_FRAMES ? null : new Uint8Array(this.bytes.buffer.slice(0, this.frames * MOVE))
  }
}

/** Seconds that a recording lasts, and how often a second its steering turns back on itself. */
export function measure(moves: Uint8Array) {
  let ticks = 0,
    turns = 0,
    way = 0,
    from = 0
  for (let i = 0; i < moves.length; i += MOVE) {
    ticks += moves[i] + moves[i + 1] * 256
    const steer = (moves[i + 2] << 24) >> 24
    // A resting thumb trembles by a step or two, which is not a turn.
    if (Math.abs(steer - from) < 6) continue
    const now = Math.sign(steer - from)
    if (way && now !== way) turns++
    way = now
    from = steer
  }
  const secs = ticks / TICK
  return { secs, turns: secs ? turns / secs : 0 }
}

const PLAIN = 0,
  DEFLATED = 1

async function through(bytes: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream, most: number) {
  const reader = new Blob([bytes]).stream().pipeThrough(by).getReader(),
    parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    // Each part waits for the one before it.
    // oxlint-disable-next-line no-await-in-loop
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > most) {
      void reader.cancel()
      throw new Error('too long')
    }
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/**
 * Make a recording small enough to send. Most frames are like the one before, so what changed is mostly zeros, and
 * those zip well once the times, the steering and the buttons are kept apart.
 */
export async function pack(moves: Uint8Array) {
  const n = moves.length / MOVE,
    columns = new Uint8Array(moves.length)
  let ticks = 0,
    steer = 0
  for (let i = 0; i < n; i++) {
    const at = i * MOVE,
      now = moves[at] + moves[at + 1] * 256,
      step = (now - ticks) & 0xffff
    columns[i] = step & 255
    columns[n + i] = step >> 8
    columns[2 * n + i] = moves[at + 2] - steer
    columns[3 * n + i] = moves[at + 3]
    ticks = now
    steer = moves[at + 2]
  }
  // Safari got this in 16.4. Without it the recording goes as it is.
  const zips = typeof CompressionStream !== 'undefined',
    body = zips ? await through(columns, new CompressionStream('deflate-raw'), Infinity) : columns
  const out = new Uint8Array(body.length + 1)
  out[0] = zips ? DEFLATED : PLAIN
  out.set(body, 1)
  return out
}

/** Undo `pack`. Throws if the bytes are not a recording, or hold more than one may. */
export async function unpack(packed: Uint8Array) {
  const most = MAX_FRAMES * MOVE,
    body = packed.slice(1)
  if (packed[0] !== PLAIN && packed[0] !== DEFLATED) throw new Error('not a recording')
  const columns = packed[0] === PLAIN ? body : await through(body, new DecompressionStream('deflate-raw'), most)
  if (columns.length > most) throw new Error('too long')
  if (!columns.length || columns.length % MOVE) throw new Error('not a recording')
  const n = columns.length / MOVE,
    moves = new Uint8Array(columns.length)
  let ticks = 0,
    steer = 0
  for (let i = 0; i < n; i++) {
    ticks = (ticks + columns[i] + columns[n + i] * 256) & 0xffff
    steer = (steer + columns[2 * n + i]) & 255
    moves.set([ticks & 255, ticks >> 8, steer, columns[3 * n + i]], i * MOVE)
  }
  return moves
}
