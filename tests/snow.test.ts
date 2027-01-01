// The tracks and the spray of the others on a resort.

import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { GRAB, CUTS, D, PIECE, TRAIL_N, U, type Game } from '../src/engine/module'
import { Others } from '../src/engine/others'
import { pack } from '../src/engine/pose'
import { Workspace } from '../src/engine/resort-module'
import { Snow } from '../src/engine/snow'
import { FALLING, FLYING, low, MOVED, type Moved } from '../src/engine/wire'
import { made, mountain, resort, turn } from './hill'
import { dice, quantile } from './ride'

setDefaultTimeout(60_000)

// The rides start with identical state even when another file has ridden the shared test game.
const rusutsu = await mountain('rusutsu', resort),
  other = await mountain('rusutsu', resort),
  START = 1798416000000,
  TEXEL = 32 / TRAIL_N

type Said = Omit<Moved, 'id' | 'age'> & { t: number }
const where = (g: Game) => [0, 1, 2].map((i) => g.uni[U.org + i] + g.uni[U.rider + 195 + i * 4])

/** Ride for a while, and keep what the page would send: a pose every 100 ms. */
function record(seconds: number, x: number, z: number, dir: number, thumb: (t: number) => [number, number?]) {
  const { ride } = rusutsu,
    said: Said[] = [],
    line: number[][] = []
  rusutsu.put(x, z, dir)
  for (let i = 0; i < seconds * 60; i++) {
    const [steer, flags = 0] = thumb(i / 60)
    ride.fillHill()
    ride.frame(1 / 60, steer, 0, flags, 0.46, 300, 1)
    const h = ride.hud,
      at = where(ride)
    line.push([at[0], at[2], h.dir, h.groom, h.lean, h.air])
    if (i % 6 === 0)
      said.push({
        t: (i * 1000) / 60,
        flags: (i ? 0 : MOVED) | (h.air > 0 ? FLYING : 0) | (h.tumble > 0 ? FALLING : 0),
        at,
        pose: pack(ride.uni, U.rider),
      })
  }
  return { said, line, trail: ride.trail.slice(), end: where(ride), dir: ride.hud.dir }
}

/** Play somebody's ride on a page whose own player does `mine` in the meantime. */
function play(
  seconds: number,
  riders: { id: number; said: Said[]; from: number }[],
  mine: (t: number, g: Game) => [number, number?],
  each = (_g: Game, _puffs: Float32Array) => {},
  spray = 10,
) {
  const g = other.ride,
    others = new Others(resort, g),
    snow = new Snow(g, resort)
  others.frame(
    {
      type: 'frame',
      time: low(START),
      gone: [],
      new: riders.map(({ id }) => ({ id, colour: id % 16, name: '' })),
      moves: [],
      chairs: [],
    },
    START,
  )
  const next = riders.map(() => 0)
  for (let i = 0; i < seconds * 60; i++) {
    const t = (i * 1000) / 60,
      now = START + t,
      moves: Moved[] = []
    // Everything takes 40 ms to come.
    if (i % 12 === 0)
      riders.forEach(({ id, said, from }, k) => {
        for (; next[k] < said.length && said[next[k]].t + from <= t - 40; next[k]++) {
          const s = said[next[k]]
          moves.push({ id, age: Math.round(t - from - s.t), flags: s.flags, at: s.at, pose: s.pose })
        }
      })
    if (moves.length)
      others.frame({ type: 'frame', time: low(Math.round(now)), gone: [], new: [], moves, chairs: [] }, now)
    const [steer, flags = 0] = mine(t / 1000, g)
    g.fillHill()
    g.frame(1 / 60, steer, 0, flags, 0.46, 300, 1)
    others.step(now, 1000 / 60, 0, null)
    const { x, z } = g.hud
    each(g, snow.step(others, now, 1000 / 60, x, z, spray))
  }
  return { others, snow }
}

/** Put the player somewhere and let the snow around them fill with tracks. */
function stand(snow: Snow, others: Others, x: number, z: number, dir: number, now: number) {
  const g = other.ride
  other.put(x, z, dir)
  for (let i = 0; i < 30; i++) {
    g.fillHill()
    g.frame(1 / 60, 0, 2, GRAB, 0.46, 300, 1)
    snow.step(others, now + i * 16, 16, g.hud.x, g.hud.z, 0)
  }
}

const texel = (trail: Float32Array, x: number, z: number) => {
  const i = Math.floor(x / TEXEL) & (TRAIL_N - 1),
    j = Math.floor(z / TEXEL) & (TRAIL_N - 1)
  return trail[(j * TRAIL_N + i) * 2]
}
/** Across a line, the middle of the trench and how deep it is there. */
function trench(trail: Float32Array, x: number, z: number, dir: number, wide: number) {
  let sum = 0,
    at = 0,
    deep = 0
  for (let k = -wide; k <= wide; k += TEXEL / 2) {
    const h = Math.min(texel(trail, x + Math.cos(dir) * k, z + Math.sin(dir) * k) + 0.004, 0)
    sum -= h
    at -= h * k
    deep = Math.max(deep, -h)
  }
  return { at: sum ? at / sum : NaN, deep }
}

const top = made ? resort.start : { x: 0, z: 0, dir: 0 },
  // Beside Heavenly View, where nobody has pressed the snow.
  lifts = made ? resort.lifts : []

describe.skipIf(!made).each([
  ['on a groomed run', 0],
  ['in powder', 1],
])('a ride played back %s', (_, soft) => {
  // Look for a place where the snow is right for the whole ride.
  const place = () => {
    const roll = dice(41)
    for (let k = 0; k < 60; k++) {
      const l = lifts[k % lifts.length].line,
        r = record(
          7,
          k ? l.at(-3)! + (roll() - 0.5) * 90 : top.x,
          k ? l.at(-1)! + (roll() - 0.5) * 90 : top.z,
          k ? roll() * 6.28 : top.dir,
          (t) => [Math.sin(t * 2.1) * 0.9],
        ),
        late = r.line.slice(-200)
      if (
        late.every((p) => (soft ? p[3] < 0.25 : p[3] > 0.85) && p[5] === 0) &&
        Math.hypot(late[0][0] - r.end[0], late[0][1] - r.end[2]) > 14
      )
        return r
    }
    throw new Error('there is no place for this ride')
  }

  test('leaves its track where the player left their own', () => {
    const r = place()
    // The player waits near the end of that ride, and then stands where it ended.
    other.put(r.end[0] + 30, r.end[2], r.dir + 1.5)
    const { others, snow } = play(8, [{ id: 7, said: r.said, from: 0 }], () => [0])
    others.clear()
    stand(snow, others, r.end[0], r.end[2], r.dir, START + 9000)
    const { trail } = other.ride,
      off: number[] = [],
      deep: number[] = []
    for (const [x, z, dir] of r.line.slice(-200, -20)) {
      const far = Math.max(Math.abs(x - r.end[0]), Math.abs(z - r.end[2]))
      // Near the edge the square has not got it yet, and in the middle the player stands.
      if (far > 13 || far < 3) continue
      const a = trench(r.trail, x, z, dir, 0.5),
        b = trench(trail, x, z, dir, 0.5)
      if (a.deep < 0.004) continue
      off.push(Math.abs(a.at - b.at))
      deep.push(b.deep / a.deep)
    }
    console.log(
      `${soft ? 'powder' : 'groomed'}: ${off.length} places, off by ${(quantile(off, 0.5) * 100).toFixed(1)} cm, at most ${(Math.max(...off) * 100).toFixed(1)} cm, depth ${quantile(deep, 0.5).toFixed(2)} of the player's`,
    )
    expect(off.length).toBeGreaterThan(30)
    expect(quantile(off, 0.5)).toBeLessThan(0.04)
    expect(quantile(off, 0.95)).toBeLessThan(0.12)
    expect(quantile(deep, 0.5)).toBeGreaterThan(0.7)
    expect(quantile(deep, 0.5)).toBeLessThan(1.4)
  })
})

/** Random thumbs, the same ones for the same number. */
const thumbs = (n: number) => {
  const roll = dice(n)
  let steer = 0,
    i = 0
  return (): [number, number] => {
    if (i++ % 40 === 0) steer = roll() * 2 - 1
    return [steer, i % 130 === 0 ? 1 : 0]
  }
}

test.skipIf(!made)(
  '36 riders around the player take no particle from them, and never make the page send all of the snow',
  () => {
    for (const m of [rusutsu, other]) m.ride.setLifts(START, true)
    // The same ride alone.
    const g = rusutsu.ride,
      alone: [Float32Array, Float32Array, number][] = [],
      mine = thumbs(12)
    rusutsu.put(top.x, top.z, top.dir)
    for (let i = 0; i < 8 * 60; i++) {
      const [steer, flags] = mine()
      g.fillHill()
      g.frame(1 / 60, steer, 0, flags, 0.46, 300, 1)
      alone.push([g.uni.slice(), g.puffs.slice(0, g.draws[D.puffs] * 12), g.draws[D.rects]])
    }
    const said = Array.from({ length: 6 }, (_, k) => {
      const a = thumbs(12 + k)
      return record(8, top.x + k - 3, top.z, top.dir + (k - 3) * 0.05, a).said
    })
    other.ride.setLifts(START, true)
    other.put(top.x, top.z, top.dir)
    let i = 0,
      most = 0,
      cut = 0,
      whole = 0
    const again = thumbs(12)
    play(
      8,
      Array.from({ length: 36 }, (_, id) => ({ id, said: said[id % 6], from: -Math.floor(id / 6) * 40 })),
      () => again(),
      (g2, puffs) => {
        const [uni, own, rects] = alone[i++],
          n = g2.draws[D.rects]
        expect(Buffer.compare(Buffer.from(uni.buffer), Buffer.from(g2.uni.slice().buffer))).toBe(0)
        expect(Buffer.compare(Buffer.from(own.buffer), Buffer.from(g2.puffs.slice(0, own.length).buffer))).toBe(0)
        cut += n - rects
        most = Math.max(most, puffs.length / 12)
        for (let k = 0; k < n; k++)
          if (g2.draws[D.rects + 3 + k * 4] === TRAIL_N && g2.draws[D.rects + 4 + k * 4] === TRAIL_N) whole++
        expect(n).toBeLessThan(48)
      },
    )
    console.log(`${cut} areas of snow changed by the others in 8 s, and up to ${most} particles of theirs`)
    // Only the first frame, when all of it is new.
    expect(whole).toBe(1)
    expect(cut).toBeGreaterThan(200)
    expect(most).toBeGreaterThan(100)
    expect(most).toBeLessThanOrEqual(1100)
  },
)

test.skipIf(!made)('a line can be followed two minutes later, and not after that', () => {
  const r = record(11, top.x, top.z, top.dir, (t) => [Math.sin(t * 2) * 0.8]),
    far = resort.lifts[0].line,
    g = other.ride,
    others = new Others(resort, g),
    snow = new Snow(g, resort)
  /** How much of the line shows around its middle, for a player who comes there. */
  const shows = (now: number) => {
    const mid = r.line[420]
    stand(snow, others, mid[0], mid[1], r.dir, now)
    // The last piece is still short, so leave it out.
    const near = r.line.slice(0, -20).filter((p) => {
      const d = Math.max(Math.abs(p[0] - g.hud.x), Math.abs(p[1] - g.hud.z))
      return d > 4 && d < 13
    })
    return near.filter((p) => trench(g.trail, p[0], p[1], p[2], 0.5).deep > 0.004).length / near.length
  }
  // The player is somewhere else while it is made.
  other.put(far[0], far[2], 0)
  others.frame(
    { type: 'frame', time: low(START), gone: [], new: [{ id: 1, colour: 0, name: '' }], moves: [], chairs: [] },
    START,
  )
  let next = 0
  for (let i = 0; i < 12 * 60; i++) {
    const t = (i * 1000) / 60,
      moves: Moved[] = []
    for (; next < r.said.length && r.said[next].t <= t; next++) moves.push({ ...r.said[next], id: 1, age: 0 })
    if (moves.length)
      others.frame({ type: 'frame', time: low(Math.round(START + t)), gone: [], new: [], moves, chairs: [] }, START + t)
    others.step(START + t, 1000 / 60, 0, null)
    snow.step(others, START + t, 1000 / 60, far[0], far[2], 10)
  }
  others.clear()
  expect(shows(START + 60_000)).toBeGreaterThan(0.9)
  // Gone out of the square and back again.
  stand(snow, others, far[0], far[2], 0, START + 100_000)
  expect(shows(START + 110_000)).toBeGreaterThan(0.9)
  stand(snow, others, far[0], far[2], 0, START + 120_000)
  expect(shows(START + 133_000)).toBe(0)
})

test.skipIf(!made)('nonsense from other pages never spoils the snow', () => {
  const roll = dice(77),
    g = other.ride,
    others = new Others(resort, g),
    snow = new Snow(g, resort)
  other.put(top.x, top.z, top.dir)
  let now = START
  others.frame(
    {
      type: 'frame',
      time: low(now),
      gone: [],
      new: Array.from({ length: 20 }, (_, id) => ({ id, colour: 0, name: '' })),
      moves: [],
      chairs: [],
    },
    now,
  )
  for (let i = 0; i < 1200; i++) {
    now += 16
    const { x, z } = g.hud,
      moves = Array.from({ length: 4 }, (): Moved => {
        const pose = crypto.getRandomValues(new Uint8Array(80))
        pose.fill(1, 0, 6)
        return {
          id: Math.floor(roll() * 20),
          age: Math.floor(roll() * 300),
          flags: Math.floor(roll() * 8),
          at: [x + (roll() - 0.5) * 30, g.hud.ground + (roll() - 0.5) * 60, z + (roll() - 0.5) * 30],
          pose,
        }
      })
    if (i % 6 === 0) others.frame({ type: 'frame', time: low(now), gone: [], new: [], moves, chairs: [] }, now)
    g.fillHill()
    g.frame(1 / 60, Math.sin(i / 40), 0, 0, 0.46, 300, 1)
    others.step(now, 16, 0, null)
    const puffs = snow.step(others, now, 16, g.hud.x, g.hud.z, 10)
    if (i % 100 === 0) expect(puffs.every(Number.isFinite)).toBe(true)
  }
  let least = 0,
    most = 0
  for (let i = 0; i < g.trail.length; i += 2) {
    least = Math.min(least, g.trail[i])
    most = Math.max(most, g.trail[i])
  }
  expect(g.trail.every(Number.isFinite)).toBe(true)
  // Half a metre is as deep as anybody sinks.
  expect(least).toBeGreaterThan(-0.51)
  expect(most).toBeLessThan(0.35)
  expect(turn(g.hud.dir)).toBeFinite()
})

test.skipIf(!made)("another board's landing follows its yaw even when it travels sideways", () => {
  const g = other.ride
  const work = new Workspace(),
    { e } = work,
    size = e.jp_snow_size(),
    field = work.reserve(size + 22 * 8 + CUTS * PIECE * 4),
    p = new Float64Array(work.buffer, field + size, 15),
    last = new Float64Array(work.buffer, p.byteOffset + p.byteLength, 7),
    out = new Float32Array(work.buffer, last.byteOffset + last.byteLength, CUTS * PIECE)
  for (const angle of [0, Math.PI / 2, -0.8, Math.PI]) {
    other.put(top.x, top.z, top.dir)
    g.fillHill()
    g.frame(1 / 60, 0, 0, 0, 1.6, 330, 1)
    const x = g.hud.x + 4,
      z = g.hud.z
    new Uint8Array(work.buffer, field, size).fill(0)
    last.fill(0)
    e.jp_snow(field, x, z, START)
    p[0] = x
    p[2] = z
    p[5] = -14
    p[6] = Math.cos(angle / 2)
    p[8] = Math.sin(angle / 2)
    p[12] = 1
    const sample = (flags: number) => e.jp_follow(field, p.byteOffset, p.length, 0, flags, last.byteOffset, last.length)
    sample(0)
    p[4] = -6
    sample(FLYING)
    p[4] = 0
    sample(0)
    // The snowfield visits one of five rows per frame.
    let n = 0
    for (let i = 0; i < 5 && !n; i++) n = e.jp_tracks(field, out.byteOffset, out.length)
    expect(n).toBe(1)
    expect(g.otherTracks(out.subarray(0, PIECE))).toBe(1)
    const along = Math.cos(angle),
      across = Math.sin(angle)
    for (const side of [-1, 1]) {
      expect(texel(g.trail, x + side * across * 0.3, z + side * along * 0.3)).toBeGreaterThanOrEqual(-0.001)
      expect(texel(g.trail, x + side * along * 0.46, z - side * across * 0.46)).toBeLessThan(-0.005)
    }
  }
})

test('after the history wraps only the latest 200 pieces in a cell can be cut', () => {
  const work = new Workspace(),
    { e } = work,
    size = e.jp_snow_size(),
    field = work.reserve(size + 22 * 8 + CUTS * PIECE * 4),
    p = new Float64Array(work.buffer, field + size, 15),
    last = new Float64Array(work.buffer, p.byteOffset + p.byteLength, 7),
    out = new Float32Array(work.buffer, last.byteOffset + last.byteLength, CUTS * PIECE)
  e.jp_snow(field, 0, 0, START)
  p[6] = 1
  for (let i = 0; i < 65540; i++) {
    p[0] = i % 2
    p[12] = i / 65540
    e.jp_follow(field, p.byteOffset, p.length, 0, 0, last.byteOffset, last.length)
  }
  const collected = () => {
    const seen: number[] = []
    for (let i = 0; i < 70; i++) {
      const n = e.jp_tracks(field, out.byteOffset, out.length)
      for (let j = 0; j < n; j++) seen.push(Math.round(out[j * PIECE + 5] * 65540))
      e.jp_cut(field, (1 << n) - 1)
    }
    return seen
  }
  const expected = Array.from({ length: 200 }, (_, i) => 65340 + i)
  expect(collected()).toEqual(expected)
  e.jp_fresh(field)
  expect(collected()).toEqual(expected)
  e.jp_fresh(field)
  e.jp_snow(field, 0, 0, START + 120001)
  expect(collected()).toEqual([])
})
