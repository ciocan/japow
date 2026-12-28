// What the others on a resort do to the snow: tracks and spray. The page only gets poses, and works out the rest from
// them. The snow keeps tracks in a square of 32 m around the player, so the lines are remembered here for two minutes and
// cut when the square reaches them. Then somebody can follow a friend's line down.

import { PIECE, type Game } from './module'
import type { Other, Others } from './others'
import { heightAt, pressedAt, type Resort } from './resort'
import { FALLING, FLYING } from './wire'

const KEEP_MS = 120_000,
  MOST = 65_536, // pieces to remember
  NEAR = 14.9, // metres from the player at which a piece fits into the square, with the snow it throws up
  GONE = 15.2,
  CELL = 8,
  FINE_M = 40, // closer than this to the player, a track grows in short pieces
  SHORT = 0.5,
  LONG = 1,
  CUTS = 4, // in one frame
  ROWS = 5, // of cells, which reach over the whole square
  FULL = 200, // pieces in a cell. More than ten lines through 8 m are one mess, and the oldest can go
  FRESH_MS = 500,
  SPRAY_M = 50

/** What the ride of another rider feels like, from how the board lies and moves. */
export interface Feel {
  dir: number
  lean: number // in radians, more than 0 to the right
  across: number // how far the board is turned across its way, as a sine
  groom: number
  sink: number // metres
}
export function feel(map: Resort, r: Pick<Other, 'at' | 'v' | 'parts'>): Feel {
  const [x, , z] = r.at,
    // The board's own rotation comes first after the pelvis.
    [w, i, j, k] = r.parts.subarray(3, 7),
    nose = [1 - 2 * (j * j + k * k), 2 * (i * k - w * j)],
    up = [2 * (i * j - w * k), 2 * (j * k + w * i)],
    dir = Math.hypot(r.v[0], r.v[2]) > 0.5 ? Math.atan2(r.v[0], -r.v[2]) : Math.atan2(nose[0], -nose[1]),
    right = [Math.cos(dir), Math.sin(dir)],
    dx = heightAt(map, x + 0.5, z) - heightAt(map, x - 0.5, z),
    dz = heightAt(map, x, z + 0.5) - heightAt(map, x, z - 0.5),
    steep = Math.hypot(dx, 1, dz),
    // From how far the board's top points to the right, less what the slope does.
    tip = up[0] * right[0] + up[1] * right[1] + (dx * right[0] + dz * right[1]) / steep,
    lean = Math.asin(Math.min(Math.max(tip, -1), 1)),
    groom = pressedAt(map, x, z),
    edge = Math.min(Math.abs(lean), 1)
  return {
    dir,
    lean,
    across: Math.min(Math.abs(nose[0] * right[0] + nose[1] * right[1]), 1),
    groom,
    // The height of the board says little about how deep it is. In 1,500 frames of powder the lean said more.
    sink: (0.18 + 0.11 * edge ** 1.5) * (1 - groom),
  }
}

interface Last {
  x: number
  z: number
  lean: number
  cuts: number
  flags: number
  hit: number // how fast they came down, in m/s
}

export class Snow {
  private readonly pieces = new Float32Array(MOST * PIECE)
  private readonly born = new Float64Array(MOST)
  private readonly cell = new Int32Array(MOST)
  private readonly cut = new Uint8Array(MOST)
  /** Pieces are counted from 0 on, and take turns in the lists above. */
  private first = 0
  private next = 0
  private readonly cells = new Map<number, number[]>()
  private readonly last = new Map<Other, Last>()
  private at = { x: Infinity, z: Infinity }
  private floating = false
  private due: number[] = [] // pieces to cut in the next frames
  private row = 0

  constructor(
    private readonly game: Game,
    private readonly map: Resort,
  ) {}

  /** The snow around the player is new, so everything has to be cut again. */
  fresh() {
    this.cut.fill(0)
    this.due = []
  }

  private key = (x: number, z: number) => ((Math.floor(x / CELL) & 0xffff) << 16) | (Math.floor(z / CELL) & 0xffff)

  private drop() {
    const n = this.first++,
      key = this.cell[n % MOST],
      list = this.cells.get(key)
    // Each list is in the order of time, as they all are. From a full one it may be gone already.
    if (list?.[0] === n) list.shift()
    if (!list?.length) this.cells.delete(key)
  }

  private add(piece: number[], now: number) {
    if (this.next - this.first === MOST) this.drop()
    const n = this.next++,
      i = n % MOST,
      key = this.key((piece[0] + piece[2]) / 2, (piece[1] + piece[3]) / 2)
    this.pieces.set(piece, i * PIECE)
    this.born[i] = now
    this.cut[i] = 0
    this.cell[i] = key
    const list = this.cells.get(key)
    if (!list) this.cells.set(key, [n])
    else if (list.push(n) > FULL) list.shift()
  }

  /** Follow one rider for a frame. Returns a burst of snow that they set off: 1 a jump, 2 a landing, 3 a fall. */
  private follow(r: Other, now: number): [burst: number, how: number] {
    const was = this.last.get(r)
    if (!r.here || r.seated) {
      this.last.delete(r)
      return [0, 0]
    }
    const [x, y, z] = r.at,
      flying = (r.flags & FLYING) !== 0,
      same = was !== undefined && was.cuts === r.cuts
    let burst: [number, number] = [0, 0]
    if (same && flying) {
      if (!(was.flags & FLYING)) burst = [1, 0]
      // How fast the slope comes up to them.
      const slope = (heightAt(this.map, x + r.v[0] * 0.1, z + r.v[2] * 0.1) - heightAt(this.map, x, z)) * 10
      was.hit = Math.max(slope - r.v[1], 0)
    }
    if (same && !flying) {
      const fell = (r.flags & ~was.flags & FALLING) !== 0,
        landed = (was.flags & FLYING) !== 0,
        long = Math.hypot(x - was.x, z - was.z),
        least = Math.hypot(x - this.at.x, z - this.at.z) < FINE_M ? SHORT : LONG
      if (!fell && !landed && long < least) {
        was.flags = r.flags
        return burst
      }
      const f = feel(this.map, r),
        weight = Math.min(was.hit / 9, 1)
      if (fell) burst = [3, 0.7]
      else if (landed && weight > 0.12) burst = [2, weight]
      if (burst[0]) {
        const [size, deep] = fell ? [0.6, 0.3] : [0.34 + 0.38 * weight, 0.12 + 0.3 * weight]
        this.add([x, z, x, z, 0, f.groom, 0, 0, size, deep * (1 - 0.78 * f.groom), 0], now)
      }
      if (long < least && !landed) {
        was.flags = r.flags
        return burst
      }
      if (!landed) {
        // A body that rolls over leaves a flat, wide track, whatever its board does.
        const down = (r.flags & FALLING) !== 0,
          lean = down ? 0 : f.lean
        this.add([was.x, was.z, x, z, lean, f.groom, f.sink, down ? 0.6 : f.across, 0, 0, was.lean], now)
      }
      this.last.set(r, { x, z, lean: f.lean, cuts: r.cuts, flags: r.flags, hit: 0 })
      return burst
    }
    this.last.set(r, { x, z, lean: 0, cuts: r.cuts, flags: r.flags, hit: same ? was.hit : 0 })
    // Something under the snow would be odd, and so would a cloud from a place where nobody has been.
    return y > heightAt(this.map, x, z) - 2 ? burst : [0, 0]
  }

  /** Look through one row of cells for pieces that the square around the player still misses. The next frame takes the
   *  next row, so a crowd in one place cannot make a frame long. */
  private look(now: number) {
    const { x, z } = this.at,
      { pieces, cut } = this,
      found: { i: number; far: number }[] = [],
      row = (this.row = (this.row + 1) % ROWS) - 2
    for (let a = -2; a <= 2; a++)
      for (const n of this.cells.get(this.key(x + a * CELL, z + row * CELL)) ?? []) {
        const i = n % MOST,
          p = i * PIECE,
          far = Math.max(
            Math.abs(pieces[p] - x),
            Math.abs(pieces[p + 1] - z),
            Math.abs(pieces[p + 2] - x),
            Math.abs(pieces[p + 3] - z),
          )
        if (far > GONE) cut[i] = 0
        else if (!cut[i] && far < NEAR) found.push({ i, far: far - (now - this.born[i] < FRESH_MS ? 8 : 0) })
      }
    // The ones that show most first.
    found.sort((a, b) => a.far - b.far)
    for (const { i } of found.slice(0, CUTS * ROWS)) {
      this.due.push(i)
      cut[i] = 1
    }
  }

  /** After a frame that took `ms`. `spray` is how many of the nearest may throw snow, seen from the player at x, z.
   *  Returns the snow in the air. */
  step(others: Others, now: number, ms: number, x: number, z: number, spray: number) {
    const dt = Math.min(ms, 50) / 1000,
      { game } = this
    // The square jumps with the player, and then its snow is new.
    if (Math.hypot(x - this.at.x, z - this.at.z) > 6) this.fresh()
    this.at = { x, z }
    while (this.first < this.next && now - this.born[this.first % MOST] > KEEP_MS) this.drop()
    for (const r of this.last.keys()) if (others.all.get(r.id) !== r) this.last.delete(r)

    const near: { r: Other; far: number }[] = []
    for (const r of others.all.values()) {
      const [burst, how] = this.follow(r, now),
        far = Math.hypot(r.at[0] - x, r.at[2] - z)
      if (!r.here || r.seated || far > SPRAY_M) continue
      if (burst && spray) {
        const p = pressedAt(this.map, r.at[0], r.at[2])
        game.otherSnow([...r.at, ...r.v, how, 0, p, 0, 0], dt, burst)
        this.floating = true
      }
      if (!(r.flags & (FLYING | FALLING)) && Math.hypot(...r.v) > 1.5) near.push({ r, far })
    }
    near.sort((a, b) => a.far - b.far)
    for (const { r } of near.slice(0, spray)) {
      const f = feel(this.map, r)
      game.otherSnow([...r.at, ...r.v, f.dir, f.lean, f.groom, f.sink, f.across], dt)
      this.floating = true
    }

    if (this.due.length < CUTS * ROWS) this.look(now)
    const some = this.due.splice(0, CUTS)
    if (some.length) {
      const done = game.otherTracks(some.map((i) => this.pieces.subarray(i * PIECE, (i + 1) * PIECE)))
      some.forEach((i, k) => (this.cut[i] = (done >> k) & 1))
    }
    if (!this.floating) return new Float32Array(0)
    const puffs = game.otherPuffs(dt)
    // Snow behind the camera is not in the list, so go on until nobody is near either.
    if (!puffs.length && !near.length) this.floating = false
    return puffs
  }
}
