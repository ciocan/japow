// The other riders on a resort: where each of them is at the moment that is on the screen. Poses arrive in bursts and late,
// so everybody is shown a little in the past, where there is always a pose on either side to blend between.
// live/PROTOCOL.md says how far back that has to be. crowd.ts draws them.

import { places } from './lift'
import { type Game, LIFT_DAY, NEIGHBOURS } from './module'
import { BONES, PARTS, POSE_BYTES, stand, turn, unpack } from './pose'
import { CABIN, heightAt, type Resort } from './resort'
import { Workspace } from './resort-module'
import { whole, type Message } from './wire'

const TOP_S = 2.5 // to wait at the top for the first pose after it

// Two places facing north, three seconds after boarding the No.1
// Quad and the Isola Gondola at Rusutsu. The cabin bench is deeper.
function passenger(bytes: string) {
  return unpack(
    Uint8Array.from(bytes.match(/../g)!, (b) => Number.parseInt(b, 16)),
    new Float32Array(PARTS),
  )
}
export const SITTING = passenger(
  '00000e027801ff01289ed401f89fd60108a0d80108a0ae05b8a0f2a928a0daa587a3c2e5d39b3dc7e3a655722ab374dbf9a66b32e8a3da55989cc321fca33f4bfc98588ec58c793bf6988eae779b0000',
)
const INSIDE = passenger(
  '00004802cc01ff0108a0d40108a0da01b89fe101589fd2e9b799f3a928a0e39987a2d2c9939c129bb3a52f12aab35553e9a6c266a8a5e271289cc629bca312634c9a2eea558c54af2699c19a679a0000',
)

type Frame = Extract<Message, { type: 'frame' }>
type Point = [number, number, number]
interface Shown {
  time: number
  flags: number
  at: Point
  parts: Float32Array
}
/** The way from one pose to the next. It is settled when it begins, so that a pose that comes later cannot bend it. */
interface Way {
  a: Shown
  b: Shown
  out: Point // how fast it leaves the one, in m/ms, and arrives at the other
  into: Point
}

export class Other {
  /** Whether there is a body to draw, and whether they sit in a cabin that hides it. */
  here = false
  opacity = 1
  inside = false
  seated = false
  kit = 0
  riding: Game | null = null
  cabin = false
  facing = 0
  right = 0
  readonly at: Point = [0, 0, 0] // the board's running surface
  readonly v: Point = [0, 0, 0] // m/s
  readonly parts = new Float32Array(PARTS)
  private readonly body = new Float32Array(BONES)
  private built = false
  private ox = 0
  private oy = 0
  private oz = 0

  // The name and the model use the same pose relative to the camera origin.
  bones(x: number, y: number, z: number) {
    if (!this.built || this.ox !== x || this.oy !== y || this.oz !== z) {
      this.ox = x
      this.oy = y
      this.oz = z
      stand(this.parts, this.at[0] - x, this.at[1] - y, this.at[2] - z, this.body)
      this.kit =
        this.seated && this.riding
          ? this.riding.onBench(this.body, this.cabin ? 2 : 1, this.facing, this.right, this.sit)
          : 0
      this.built = true
    }
    return this.body
  }

  moved() {
    this.built = false
  }

  flags = 0
  /** Counts the times that they were put somewhere else, so that no track leads there. */
  cuts = 0
  delay = 0
  lift = -1
  seconds = 0
  seat = 0
  sit = 1

  constructor(
    readonly id: number,
    readonly colour: number,
    readonly name: string,
    readonly playback: number,
  ) {}
}

/** Where the way is, k of the way along, and how fast. */
export function along({ a, b, out, into }: Way, k: number, at: Point, v: Point) {
  const work = new Workspace(),
    start = work.reserve(18 * 8),
    values = new Float64Array(work.buffer, start, 18)
  values.set([...a.at, ...b.at, ...out, ...into])
  work.e.jp_along(start, 3, start + 24, 3, start + 48, 3, start + 72, 3, b.time - a.time, k, start + 96, 6)
  for (let i = 0; i < 3; i++) {
    at[i] = values[12 + i]
    v[i] = values[15 + i]
  }
}

export class Others {
  readonly all = new Map<number, Other>()
  /** The moment on the screen for somebody without a delay, by the server's clock. */
  time = 0
  private readonly work = new Workspace()
  private readonly size = this.work.e.jp_playback_size()
  // Reserve the protocol maximum once. A seat can overwrite the single pose scratch space during playback.
  private readonly pool = this.work.reserve(
    NEIGHBOURS * (this.size + 14 * 8 + PARTS * 4 + 8) + 13 * 8 + PARTS * 4 + POSE_BYTES,
  )
  private readonly slots = Array.from({ length: NEIGHBOURS }, (_, i) => NEIGHBOURS - 1 - i)
  private readonly results = new Float64Array(this.work.buffer, this.pool + this.size * NEIGHBOURS, 14 * NEIGHBOURS)
  private readonly poses = new Float32Array(
    this.work.buffer,
    this.results.byteOffset + this.results.byteLength,
    PARTS * NEIGHBOURS,
  )
  private readonly active = new Uint32Array(this.work.buffer, this.poses.byteOffset + this.poses.byteLength, NEIGHBOURS)
  private readonly start = this.active.byteOffset + this.active.byteLength
  private readonly shown = new Float64Array(this.work.buffer, this.start, 13)
  private readonly parts = new Float32Array(this.work.buffer, this.start + 104, PARTS)
  private readonly bytes = new Uint8Array(this.work.buffer, this.start + 104 + PARTS * 4, POSE_BYTES)
  private readonly seats = new Uint32Array(this.work.buffer, this.bytes.byteOffset + POSE_BYTES, NEIGHBOURS)
  constructor(
    private readonly map: Resort,
    private readonly game: Game,
  ) {}

  /** Somebody came, left or moved. `now` is the server's time. */
  frame(m: Frame, now: number) {
    const at = whole(m.time, now)
    if (!this.all.size) this.time = now
    const { work, size } = this
    for (const id of m.gone) this.leave(id)
    for (const { id, colour, name } of m.new) {
      this.leave(id)
      const slot = this.slots.pop()
      if (slot === undefined) continue
      const playback = this.pool + slot * size
      work.e.jp_join(playback)
      this.all.set(id, new Other(id, colour & 15, name, playback))
    }
    for (const p of m.moves) {
      const r = this.all.get(p.id)
      if (!r || p.pose.length !== POSE_BYTES) continue
      this.bytes.set(p.pose)
      work.e.jp_add(
        r.playback,
        at - p.age,
        p.flags,
        p.at[0],
        p.at[1],
        p.at[2],
        this.bytes.byteOffset,
        POSE_BYTES,
        this.time,
      )
    }
    for (const c of m.chairs) {
      const r = this.all.get(c.id)
      if (!r || !this.map.lifts[c.lift]) continue
      const { every, seat } = this.map.lifts[c.lift]
      work.e.jp_board(r.playback, c.lift, c.seat, whole(c.departed, now), at, every, Number(seat === CABIN))
    }
  }

  private leave(id: number) {
    const r = this.all.get(id)
    if (r) this.slots.push((r.playback - this.pool) / this.size)
    this.all.delete(id)
  }

  clear() {
    for (const id of this.all.keys()) this.leave(id)
  }

  /** Move everybody to the moment that the next picture shows. `clock` is what the chairs are drawn by, and `mine` the
   *  player's own chair: its lift, and the seconds since it left. */
  step(now: number, ms: number, clock: number, mine: { lift: number; t: number } | null) {
    const { work, active, results, poses } = this
    this.time = work.e.jp_tick(this.time, now, ms)
    if (!this.all.size) return
    const own: Other[] = []
    let n = 0
    for (const r of this.all.values()) active[n++] = (r.playback - this.pool) / this.size
    work.e.jp_players(
      this.pool,
      NEIGHBOURS,
      active.byteOffset,
      n,
      this.time,
      ms,
      clock,
      LIFT_DAY,
      mine?.lift ?? -1,
      mine?.t ?? 0,
      results.byteOffset,
      results.length,
      poses.byteOffset,
      poses.length,
    )
    let k = 0
    for (const r of this.all.values()) {
      r.moved()
      const o = k * 14,
        p = k++ * PARTS,
        state = results[o + 13]
      r.cuts = results[o + 7]
      r.delay = results[o + 8]
      r.seated = r.inside = false
      r.here = !!(state & 1)
      if (state & 2) {
        r.seated = true
        r.inside = !!(state & 8)
        r.sit = results[o + 9]
        r.lift = results[o + 10]
        r.seconds = results[o + 11]
        r.seat = results[o + 12]
        if (state & 4) {
          if (own.length >= this.seats.length) {
            r.here = false
            continue
          }
          this.seats[own.length] = r.seat
          own.push(r)
        } else this.seat(r, false, r.seat)
      } else if (r.here) {
        r.flags = results[o + 6]
        for (let i = 0; i < 3; i++) {
          r.at[i] = results[o + i]
          r.v[i] = results[o + i + 3]
        }
        r.parts.set(poses.subarray(p, p + PARTS))
      }
    }
    own.forEach((r, i) => this.seat(r, true, work.e.jp_chair_rank(this.seats.byteOffset, own.length, i)))
  }

  private seat(r: Other, own: boolean, i: number) {
    const { seat } = this.map.lifts[r.lift],
      chair = this.game.riding(r.lift, r.seconds, TOP_S),
      place = places(seat, own)[i]
    r.flags = 0
    r.v.fill(0)
    // At the top there is news of them, or they stopped their game on the way. Then they are nowhere.
    r.here = chair !== null && place !== undefined
    if (!chair || !place) return
    const [right, ahead, turned] = place,
      { work, shown, parts } = this
    work.e.jp_place(chair.x, chair.z, chair.dir, right, ahead, shown.byteOffset, shown.length)
    r.cabin = seat === CABIN
    r.riding = this.game
    r.facing = chair.dir + turned
    r.right = turned > Math.PI / 2 ? -right : right
    turn(r.cabin ? INSIDE : SITTING, r.facing, parts)
    work.e.jp_sit(
      r.playback,
      heightAt(this.map, shown[0], shown[2]),
      chair.y - chair.drop + (seat === CABIN ? 0.024 : 0.012),
      r.sit,
      shown.byteOffset,
      shown.length,
      parts.byteOffset,
      PARTS,
    )
    for (let i = 0; i < 3; i++) r.at[i] = shown[i]
    r.parts.set(parts)
  }
}
