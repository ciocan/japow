// Blood records the same rounded controls that reach the board. The browser compresses the bytes for the server.
import { MAX_FRAMES, MOVE, type Game } from './module'
export { MAX_FRAMES }

export class Recorder {
  readonly at: number

  constructor(private readonly game: Game) {
    this.at = game.reserve(game.e.jp_record_size())
  }

  reset() {
    this.game.e.jp_record_reset(this.at)
  }

  /** Capture one move without drawing a frame. */
  take(dt: number, steer: number, hold: number, flags: number) {
    const { e } = this.game
    e.jp_capture(this.at, dt, steer, hold, flags)
    return { dt: e.jp_record_dt(this.at), steer: e.jp_record_steer(this.at) }
  }

  get moves() {
    const { e } = this.game,
      n = e.jp_record_length(this.at)
    return n < 0 ? null : new Uint8Array(e.memory.buffer.slice(this.at, this.at + n))
  }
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
