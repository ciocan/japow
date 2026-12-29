// Feed the other boards and the snow under them to Blood. The ride cuts the tracks and throws the spray.
import { CUTS, NEIGHBOURS, PIECE, SPRAY, type Game } from './module'
import type { Other, Others } from './others'
import { heightAt, pressedAt, type Resort } from './resort'
import { Workspace } from './resort-module'
import { FLYING } from './wire'

const EMPTY = new Float32Array(0)
export class Snow {
  private readonly work = new Workspace()
  private readonly field: number
  private readonly board: Float64Array
  private readonly last: Float64Array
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
      bytes = size + (15 + 7) * 8 + (CUTS * PIECE + NEIGHBOURS * 2 * SPRAY) * 4,
      at = work.reserve(bytes)
    this.field = at
    new Uint8Array(work.buffer, at, size).fill(0)
    this.board = new Float64Array(work.buffer, at + size, 15)
    this.last = new Float64Array(work.buffer, at + size + 15 * 8, 7)
    this.pieces = new Float32Array(work.buffer, at + size + 22 * 8, CUTS * PIECE)
    this.spray = new Float32Array(work.buffer, this.pieces.byteOffset + this.pieces.byteLength, NEIGHBOURS * 2 * SPRAY)
  }

  fresh() {
    this.work.e.jp_fresh(this.field)
  }

  private follow(r: Other) {
    if (!r.here || r.seated) {
      this.previous.delete(r)
      return
    }
    const { map, board, last } = this,
      [x, , z] = r.at
    board.set(r.at)
    board.set(r.v, 3)
    // The first rotation in a pose is the board's.
    for (let i = 0; i < 4; i++) board[6 + i] = r.parts[3 + i]
    board[10] = heightAt(map, x + 0.5, z) - heightAt(map, x - 0.5, z)
    board[11] = heightAt(map, x, z + 0.5) - heightAt(map, x, z - 0.5)
    board[12] = pressedAt(map, x, z)
    if (r.flags & FLYING) {
      board[13] = heightAt(map, x, z)
      board[14] = (heightAt(map, x + r.v[0] * 0.1, z + r.v[2] * 0.1) - board[13]) * 10
    }
    let before = this.previous.get(r)
    if (!before) {
      before = new Float64Array(last.length)
      this.previous.set(r, before)
    }
    last.set(before)
    this.work.e.jp_follow(this.field, board.byteOffset, board.length, r.cuts, r.flags, last.byteOffset, last.length)
    before.set(last)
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
    for (const r of others.all.values()) this.follow(r)
    // The low bit says that a moving board is close enough to keep the particle pool alive.
    const clouds = e.jp_spray(field, limit, spray.byteOffset, spray.length)
    for (let i = 0; i < clouds >>> 1; i++) {
      const o = i * SPRAY
      game.otherSnow(spray.subarray(o, o + SPRAY - 1), dt, spray[o + SPRAY - 1])
      this.floating = true
    }
    const n = e.jp_tracks(field, pieces.byteOffset, pieces.length)
    if (n) {
      const done = game.otherTracks(Array.from({ length: n }, (_, i) => pieces.subarray(i * PIECE, (i + 1) * PIECE)))
      e.jp_cut(field, done)
    }
    if (!this.floating) return EMPTY
    const puffs = game.otherPuffs(dt)
    if (!puffs.length && !(clouds & 1)) this.floating = false
    return puffs
  }
}
