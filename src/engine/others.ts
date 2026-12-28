// The other riders on a resort: where each of them is at the moment that is on the screen. Poses arrive in bursts and late,
// so everybody is shown a little in the past, where there is always a pose on either side to blend between.
// live/PROTOCOL.md says how far back that has to be. crowd.ts draws them.

import { Chairs, drop, places } from './lift'
import { LIFT_DAY } from './module'
import { mix, PARTS, POSE_BYTES, real, turn, unpack } from './pose'
import { CABIN, heightAt, type Resort } from './resort'
import { MOVED, whole, type Message } from './wire'

const START_MS = 350, // how far in the past a new rider is shown
  MOST_MS = 1000,
  LEAST_MS = 150,
  SPARE_MS = 30, // more than the worst delay of late
  SHRINK = 0.03, // of the time that passes. More would show as a change of speed.
  RECENT_MS = 6000, // the worst delay is of the last two of these
  GAP_M = 30, // further than this between two poses is a jump
  STILL_M = 0.05,
  SIT_MS = 500, // to sit down on a chair
  TOP_S = 2.5, // to wait at the top for the first pose after it
  POSES = 24 // to keep of one rider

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
  delay = START_MS
  poses: Shown[] = []
  ride: Ride | null = null
  way: Way | null = null
  private worst = [0, 0]
  private since = 0

  constructor(
    readonly id: number,
    readonly colour: number,
    readonly name: string,
  ) {}

  /** A pose has come. `time` is the moment that the picture shows, without this rider's delay. */
  add(p: Shown, time: number) {
    const last = this.poses.at(-1)
    if (last && p.time < last.time) return
    if (last?.time === p.time) this.poses.pop()
    else if (last) this.late(time - last.time, broken(last, p) || near(last.at, p.at), time)
    this.poses.push(p)
    if (this.poses.length > POSES) this.poses.shift()
  }

  /** The picture ran out of poses `ms` after the last one, unless the delay is longer than that. */
  private late(ms: number, still: boolean, time: number) {
    if (time - this.since > RECENT_MS) {
      this.worst = [0, this.worst[0]]
      this.since = time
    }
    // From one pose to the same one there is nothing to blend.
    if (still) return
    const need = Math.min(ms, MOST_MS)
    this.worst[0] = Math.max(this.worst[0], need)
    // They stood still at the last pose, so going on from there does not show.
    if (need > this.delay) this.delay = need
  }

  /** Come closer to now, if the last poses were quick enough for that. */
  shrink(ms: number) {
    const want = Math.max(Math.max(...this.worst) + SPARE_MS, LEAST_MS)
    if (this.worst[0] && this.worst[1] && this.delay > want) this.delay = Math.max(this.delay - ms * SHRINK, want)
  }
}

const near = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < STILL_M
/** Whether nobody may glide from one pose to the next. */
const broken = (a: Shown, b: Shown) =>
  (b.flags & MOVED) !== 0 || Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) > GAP_M

/** Rounds the way through the poses. Straight lines between them would leave corners in the track. */
function between(poses: Shown[], i: number, before: Way | null): Way {
  const [a, b, c] = [poses[i], poses[i + 1], poses[i + 2]],
    ms = b.time - a.time
  const straight = [0, 1, 2].map((k) => (b.at[k] - a.at[k]) / ms) as Point,
    out = before?.b === a ? before.into : straight,
    into = c && !broken(b, c) ? ([0, 1, 2].map((k) => (c.at[k] - a.at[k]) / (c.time - a.time)) as Point) : straight
  return { a, b, out, into }
}

/** Where the way is, `k` of the way along, and how fast. */
export function along({ a, b, out, into }: Way, k: number, at: Point, v: Point) {
  const ms = b.time - a.time,
    k2 = k * k,
    k3 = k2 * k
  for (let i = 0; i < 3; i++) {
    const p = a.at[i],
      q = b.at[i],
      s = out[i] * ms,
      e = into[i] * ms
    at[i] = (2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * s + (3 * k2 - 2 * k3) * q + (k3 - k2) * e
    v[i] = (((6 * k2 - 6 * k) * (p - q) + (3 * k2 - 4 * k + 1) * s + (3 * k2 - 2 * k) * e) / ms) * 1000
  }
}

export class Others {
  readonly all = new Map<number, Other>()
  /** The moment on the screen for somebody without a delay, by the server's clock. */
  time = 0
  private readonly chairs: Chairs[]

  constructor(private readonly map: Resort) {
    this.chairs = map.lifts.map((l) => new Chairs(l))
  }

  /** Somebody came, left or moved. `now` is the server's time. */
  frame(m: Frame, now: number) {
    const at = whole(m.time, now)
    if (!this.all.size) this.time = now
    for (const id of m.gone) this.all.delete(id)
    for (const { id, colour, name } of m.new) this.all.set(id, new Other(id, colour & 15, name))
    for (const p of m.moves) {
      const r = this.all.get(p.id)
      if (!r || p.pose.length !== POSE_BYTES) continue
      const parts = unpack(p.pose, new Float32Array(PARTS))
      // The server never looks into a pose, so this may be nonsense.
      if (real(parts)) r.add({ time: at - p.age, flags: p.flags, at: p.at as Point, parts }, this.time)
    }
    for (const c of m.chairs) {
      const r = this.all.get(c.id)
      if (!r || !this.chairs[c.lift]) continue
      // On the same chair they may only have moved over.
      const from = r.ride?.lift === c.lift ? r.ride.from : r.poses.length ? at : 0
      r.ride = { lift: c.lift, seat: c.seat, departed: whole(c.departed, now), from }
    }
  }

  clear() {
    this.all.clear()
  }

  /** Move everybody to the moment that the next picture shows. `clock` is what the chairs are drawn by, and `mine` the
   *  player's own chair: its lift, and the seconds since it left. */
  step(now: number, ms: number, clock: number, mine: { lift: number; t: number } | null) {
    // A steady step from picture to picture. The time that the browser gives is only right to the millisecond or worse.
    this.time += ms
    const off = now - this.time
    this.time = Math.abs(off) > 250 ? now : this.time + off * 0.05
    const taken = new Map<string, Other[]>()
    for (const r of this.all.values()) {
      r.shrink(ms)
      const t = this.time - r.delay
      this.move(r, t)
      if (!r.ride) continue
      // The first pose after a ride says that they got off, and until then they sit.
      const after = r.poses.find((p) => p.time > r.ride!.from)
      if (after && t >= after.time) {
        r.ride = null
        r.poses = r.poses.filter((p) => p.time >= after.time)
        r.way = null
        r.cuts++
        this.move(r, t)
      } else if (t >= r.ride.from) this.sit(r, clock, mine, taken)
    }
    // Everybody on the player's chair is only known now, and the lowest number sits next to them.
    for (const [key, sitting] of taken) {
      const own = key === 'own'
      sitting.sort((a, b) => a.ride!.seat - b.ride!.seat)
      sitting.forEach((r, i) => this.seat(r, clock, own, own ? i : r.ride!.seat))
    }
  }

  private move(r: Other, t: number) {
    const { poses } = r
    r.seated = r.inside = false
    if (!poses.length) {
      r.here = false
      return
    }
    r.here = true
    let i = 0
    while (i + 1 < poses.length && poses[i + 1].time <= t) {
      if (broken(poses[i], poses[i + 1])) r.cuts++
      i++
    }
    if (i) poses.splice(0, i)
    const a = poses[0],
      b = poses[1]
    r.flags = a.flags
    if (!b || t < a.time || broken(a, b)) {
      // When there is no news they stand where they were.
      r.at[0] = a.at[0]
      r.at[1] = a.at[1]
      r.at[2] = a.at[2]
      r.v.fill(0)
      r.parts.set(a.parts)
      return
    }
    if (r.way?.a !== a || r.way.b !== b) r.way = between(poses, 0, r.way)
    const k = Math.min((t - a.time) / (b.time - a.time), 1)
    along(r.way, k, r.at, r.v)
    mix(a.parts, b.parts, k, r.parts)
  }

  /** Seconds since a chair left, by the clock that the chairs are drawn with. */
  private ridden({ lift, departed }: Ride, clock: number) {
    const { every } = this.map.lifts[lift],
      into = clock % every,
      // The clock on the screen may still be a little behind the server's, so take the nearest chair.
      since = (((clock * 1000 - (departed % LIFT_DAY)) % LIFT_DAY) + LIFT_DAY) % LIFT_DAY,
      whole = Math.round((this.time - departed - since) / LIFT_DAY) * (LIFT_DAY / 1000)
    return Math.round((since / 1000 + whole - into) / every) * every + into
  }

  private sit(r: Other, clock: number, mine: { lift: number; t: number } | null, taken: Map<string, Other[]>) {
    const ride = r.ride!,
      own = mine?.lift === ride.lift && Math.abs(mine.t - this.ridden(ride, clock)) < 1,
      key = own ? 'own' : String(r.id)
    taken.set(key, [...(taken.get(key) ?? []), r])
  }

  private seat(r: Other, clock: number, own: boolean, i: number) {
    const ride = r.ride!,
      { seat } = this.map.lifts[ride.lift],
      chair = this.chairs[ride.lift].riding(this.ridden(ride, clock), TOP_S),
      place = places(seat, own)[i]
    r.seated = true
    r.inside = seat === CABIN && !own
    r.flags = 0
    r.v.fill(0)
    // At the top there is news of them, or they stopped their game on the way. Then they are nowhere.
    r.here = chair !== null && place !== undefined
    if (!chair || !place) return
    const [right, ahead, turned] = place,
      s = Math.sin(chair.dir),
      c = Math.cos(chair.dir)
    const last = r.poses[0],
      k = last ? Math.min((this.time - r.delay - ride.from) / SIT_MS, 1) : 1
    r.at[0] = chair.x + c * right + s * ahead
    r.at[2] = chair.z + s * right - c * ahead
    // Inside a station the board slides along the floor.
    r.at[1] = Math.max(chair.y - drop(seat), heightAt(this.map, r.at[0], r.at[2]))
    turn(SITTING, chair.dir + turned, r.parts)
    if (k >= 1) return
    for (let a = 0; a < 3; a++) r.at[a] = last.at[a] + (r.at[a] - last.at[a]) * k
    mix(last.parts, r.parts, k, r.parts)
  }
}
