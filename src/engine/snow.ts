// Feed the other boards and the snow under them to Blood. The ride cuts the tracks and throws the spray.
import { CUTS, NEIGHBOURS, PIECE, SPRAY, type Game } from './module'
import type { Other, Others } from './others'
import type { Resort } from './resort'
import { Workspace } from './resort-module'
import { survey } from './survey'

const ROW = 24 // board and snow, cut number, flags and seven values from the previous frame
const EMPTY = new Float32Array(0)
export class Snow {
  private readonly work = new Workspace()
  private readonly field: number
  private readonly boards: Float64Array
  private readonly history: Float64Array[] = []
  private readonly pieces: Float32Array
  private readonly spray: Float32Array
  private readonly previous = new WeakMap<Other, Float64Array>()
  private floating = false

  constructor(
    private readonly game: Game,
    private readonly map: Resort,
  ) {
    const { work } = this,
      size = work.e.jp_snow_size(),
      bytes = size + ROW * NEIGHBOURS * 8 + (CUTS * PIECE + NEIGHBOURS * 2 * SPRAY) * 4,
      at = work.reserve(bytes)
    this.field = at
    new Uint8Array(work.buffer, at, size).fill(0)
    this.boards = new Float64Array(work.buffer, at + size, ROW * NEIGHBOURS)
    this.pieces = new Float32Array(work.buffer, at + size + this.boards.byteLength, CUTS * PIECE)
    this.spray = new Float32Array(work.buffer, this.pieces.byteOffset + this.pieces.byteLength, NEIGHBOURS * 2 * SPRAY)
  }

  fresh() {
    this.work.e.jp_fresh(this.field)
  }

  private follow(r: Other) {
    if (!r.here || r.seated || r.opacity < 0.2) {
      this.previous.delete(r)
      return
    }
    const { boards, history } = this
    const o = history.length * ROW
    boards.set(r.at, o)
    boards.set(r.v, o + 3)
    for (let i = 0; i < 4; i++) boards[o + 6 + i] = r.parts[3 + i]
    boards[o + 15] = r.cuts
    boards[o + 16] = r.flags
    let before = this.previous.get(r)
    if (!before) {
      before = new Float64Array(7)
      this.previous.set(r, before)
    }
    boards.set(before, o + 17)
    history.push(before)
  }

  private flush() {
    const { boards, history } = this
    if (!history.length) return
    const n = history.length * ROW
    survey(this.map).surfaces(boards.subarray(0, n))
    this.work.e.jp_follow_all(this.field, boards.byteOffset, n)
    for (let i = 0; i < history.length; i++) {
      const before = history[i]
      for (let j = 0; j < 7; j++) before[j] = boards[i * ROW + 17 + j]
    }
    history.length = 0
  }

  step(others: Others, now: number, ms: number, x: number, z: number, limit: number) {
    const {
        work: { e },
        field,
        game,
        spray,
        pieces,
      } = this,
      dt = Math.min(ms, 50) / 1000
    e.jp_snow(field, x, z, now)
    for (const r of others.all.values()) {
      this.follow(r)
      if (this.history.length === NEIGHBOURS) this.flush()
    }
    this.flush()
    // The low bit says that a moving board is close enough to keep the particle pool alive.
    const clouds = e.jp_spray(field, limit, spray.byteOffset, spray.length)
    if (clouds >>> 1) {
      game.clouds(spray.subarray(0, (clouds >>> 1) * SPRAY), dt)
      this.floating = true
    }
    const n = e.jp_tracks(field, pieces.byteOffset, pieces.length)
    if (n) {
      const done = game.otherTracks(pieces.subarray(0, n * PIECE))
      e.jp_cut(field, done)
    }
    if (!this.floating) return EMPTY
    const puffs = game.otherPuffs(dt)
    if (!puffs.length && !(clouds & 1)) this.floating = false
    return puffs
  }
}
