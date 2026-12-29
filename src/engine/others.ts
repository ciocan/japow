// The other riders on a resort: where each of them is at the moment that is on the screen. Poses arrive in bursts and late,
// so everybody is shown a little in the past, where there is always a pose on either side to blend between.
// live/PROTOCOL.md says how far back that has to be. crowd.ts draws them.

import { places } from './lift'
import { type Game, LIFT_DAY } from './module'
import { PARTS, POSE_BYTES, turn, unpack } from './pose'
import { CABIN, heightAt, type Resort } from './resort'
import { Workspace } from './resort-module'
import { whole, type Message } from './wire'

const TOP_S = 2.5 // to wait at the top for the first pose after it

/** How somebody sits on a lift that runs to the north. It is from a real ride on the No.1 Quad at Rusutsu. */
export const SITTING = unpack(
  Uint8Array.from(
    'c2ffb8017a00ff0148a76e95f8a24ed508a12821999ed46d18a07881d8a220f908a384c5b7a7f3c556aec47587b37cb789aac7bdf7a42d41a99b3d6918a0e1913997c6e549941ce7f39fa6cd57aa0000'.match(
      /../g,
    )!,
    (b) => Number.parseInt(b, 16),
  ),
  new Float32Array(PARTS),
)

type Frame = Extract<Message, { type: 'frame' }>
type Point = [number, number, number]
interface Shown {
  time: number
  flags: number
  at: Point
  parts: Float32Array
}
interface Ride {
  lift: number
  seat: number
  departed: number
  from: number // when it began, by the server's clock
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
  inside = false
  seated = false
  readonly at: Point = [0, 0, 0] // the board's running surface
  readonly v: Point = [0, 0, 0] // m/s
  readonly parts = new Float32Array(PARTS)
  flags = 0
  /** Counts the times that they were put somewhere else, so that no track leads there. */
  cuts = 0
  delay = 0
  sampled = false
  ride: Ride | null = null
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
  private readonly start = this.work.reserve(10 * 8 + PARTS * 4 + POSE_BYTES)
  private shown = new Float64Array(this.work.buffer, this.start, 10)
  private parts = new Float32Array(this.work.buffer, this.start + 80, PARTS)
  private bytes = new Uint8Array(this.work.buffer, this.start + 80 + PARTS * 4, POSE_BYTES)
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
      const playback = work.e.blood_alloc(size, 16) >>> 0
      if (!playback) throw new Error('No room for another rider')
      work.e.jp_join(playback)
      this.all.set(id, new Other(id, colour & 15, name, playback))
    }
    // A new rider can grow the memory. Never keep a view of the old one.
    if (this.shown.buffer !== work.buffer) {
      this.shown = new Float64Array(work.buffer, this.start, 10)
      this.parts = new Float32Array(work.buffer, this.start + 80, PARTS)
      this.bytes = new Uint8Array(work.buffer, this.start + 80 + PARTS * 4, POSE_BYTES)
    }
    for (const p of m.moves) {
      const r = this.all.get(p.id)
      if (!r || p.pose.length !== POSE_BYTES) continue
      this.bytes.set(p.pose)
      if (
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
      )
        r.sampled = true
    }
    for (const c of m.chairs) {
      const r = this.all.get(c.id)
      if (!r || !this.map.lifts[c.lift]) continue
      // On the same chair they may only have moved over.
      const from = r.ride?.lift === c.lift ? r.ride.from : r.sampled ? at : 0
      r.ride = { lift: c.lift, seat: c.seat, departed: whole(c.departed, now), from }
    }
  }

  private leave(id: number) {
    const r = this.all.get(id)
    if (r) this.work.e.blood_free(r.playback, this.size)
    this.all.delete(id)
  }

  clear() {
    for (const id of this.all.keys()) this.leave(id)
  }

  /** Move everybody to the moment that the next picture shows. `clock` is what the chairs are drawn by, and `mine` the
   *  player's own chair: its lift, and the seconds since it left. */
  step(now: number, ms: number, clock: number, mine: { lift: number; t: number } | null) {
    const { work, shown, parts } = this
    this.time = work.e.jp_tick(this.time, now, ms)
    const own: Other[] = []
    for (const r of this.all.values()) {
      const state = work.e.jp_play(
        r.playback,
        this.time,
        ms,
        r.ride?.from ?? -1,
        shown.byteOffset,
        shown.length,
        parts.byteOffset,
        PARTS,
      )
      r.cuts = shown[7]
      r.delay = shown[8]
      r.seated = r.inside = false
      r.here = !!(state & 1)
      if (state & 4) r.ride = null
      if (state & 2 && r.ride) {
        r.sit = shown[9]
        if (mine?.lift === r.ride.lift && Math.abs(mine.t - this.ridden(r.ride, clock)) < 1) own.push(r)
        else this.seat(r, clock, false, r.ride.seat)
      } else if (r.here) {
        r.flags = shown[6]
        for (let i = 0; i < 3; i++) {
          r.at[i] = shown[i]
          r.v[i] = shown[i + 3]
        }
        r.parts.set(parts)
      }
    }
    // On the player's chair the lowest seat number sits next to them.
    own.sort((a, b) => a.ride!.seat - b.ride!.seat)
    own.forEach((r, i) => this.seat(r, clock, true, i))
  }

  private ridden({ lift, departed }: Ride, clock: number) {
    return this.work.e.jp_ridden(this.time, departed, clock, this.map.lifts[lift].every, LIFT_DAY)
  }

  private seat(r: Other, clock: number, own: boolean, i: number) {
    const ride = r.ride!,
      { seat } = this.map.lifts[ride.lift],
      chair = this.game.riding(ride.lift, this.ridden(ride, clock), TOP_S),
      place = places(seat, own)[i]
    r.seated = true
    r.inside = seat === CABIN && !own
    r.flags = 0
    r.v.fill(0)
    // At the top there is news of them, or they stopped their game on the way. Then they are nowhere.
    r.here = chair !== null && place !== undefined
    if (!chair || !place) return
    const [right, ahead, turned] = place,
      { work, shown, parts } = this
    work.e.jp_place(chair.x, chair.z, chair.dir, right, ahead, shown.byteOffset, shown.length)
    turn(SITTING, chair.dir + turned, parts)
    work.e.jp_sit(
      r.playback,
      heightAt(this.map, shown[0], shown[2]),
      chair.y - chair.drop,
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
