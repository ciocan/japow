// A rider's pose has to survive the way through the live server, and whatever other pages send must not break the picture.

import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { PRACTICE, RIDER_FLOATS, RUN, U, type Game } from '../src/engine/module'
import { BONES, crown, mix, pack, PARTS, POSE_BYTES, real, stand, unpack } from '../src/engine/pose'
import { heightAt } from '../src/engine/resort'
import { mountain, rusutsu, toward, type Mountain } from './hill'
import { dice, loadGame, quantile, start } from './ride'

setDefaultTimeout(60_000)

const hirafu = await mountain('hirafu')

/** Every 40th point of the model, with the bones that carry it. */
function skin(g: Game) {
  const { v, verts } = g.body(0),
    out: number[][] = []
  for (let i = 0; i < verts; i += 40) out.push([...v.subarray(i * RIDER_FLOATS, (i + 1) * RIDER_FLOATS)])
  return out
}
/** Where the bones put a point of the model. */
function carried(p: number[], b: ArrayLike<number>, o: number) {
  const w = [p[13], p[14], 1 - p[13] - p[14]]
  return [0, 4, 8].map((r) =>
    [0, 1, 2].reduce((sum, i) => {
      const at = o + Math.round(p[10 + i]) * 12 + r
      return sum + w[i] * (b[at] * p[0] + b[at + 1] * p[1] + b[at + 2] * p[2] + b[at + 3])
    }, 0),
  )
}

// Rotate an entire real pose a quarter turn around a horizontal axis through the board.
// During a flip both ankles stay inside their boots between live samples.
test('a midair rotation carries the whole rider round the board', async () => {
  const g = await loadGame()
  start(g, 4242, RUN + PRACTICE)
  g.frame(1 / 60, 0, 0, 0, 1.6, 330, 1)
  const local = g.uni.slice(U.rider, U.rider + BONES)
  const startPose = unpack(pack(local), new Float32Array(PARTS))
  // Quarter turn about world X. Keep the centre of the board at zero.
  const spun = local.slice()
  for (let o = 0; o < BONES; o += 12) {
    for (let i = 0; i < 4; i++) {
      const y = local[o + 4 + i],
        z = local[o + 8 + i]
      spun[o + 4 + i] = -z
      spun[o + 8 + i] = y
    }
  }
  const endPose = unpack(pack(spun), new Float32Array(PARTS))
  const pose = new Float32Array(PARTS)
  const b = new Float32Array(BONES),
    a = new Float32Array(BONES)
  stand(startPose, 0, 0, 0, a)
  const points = skin(g)
  for (const k of [0, 0.25, 0.5, 0.75, 1]) {
    stand(mix(startPose, endPose, k, pose), 0, 0, 0, b)
    // Any rigid rotation preserves the distance to the centre, even with easing.
    let worst = 0
    for (const point of points) {
      const from = Math.hypot(...carried(point, a, 0))
      const to = Math.hypot(...carried(point, b, 0))
      worst = Math.max(worst, Math.abs(to - from))
    }
    expect(worst).toBeLessThan(0.006)
  }
})

/** Ride about at random, with jumps, flips and trees in the way, and then take a lift. */
function day({ ride, resort, put, go }: Mountain, lift: number, each: () => void) {
  const roll = dice(4711)
  let falls = 0,
    airs = 0,
    chairs = 0
  put(resort.start.x, resort.start.z, resort.start.dir)
  let steer = 0,
    was = 0
  for (let i = 0; i < 90 * 60; i++) {
    if (i % 40 === 0) steer = roll() * 2 - 1
    const { air, x, z, dir } = ride.hud,
      flags = i % 100 === 0 ? 1 : air > 0.02 && air < 0.05 ? (roll() < 0.5 ? 2 : 8) : 0
    ride.fillHill()
    // A row of trees 15 m ahead, every quarter of a minute.
    if (i % 900 === 600)
      ride.plantHill(
        [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap((a) => {
          const at = [x + Math.sin(dir) * 15 + Math.cos(dir) * a, z - Math.cos(dir) * 15 + Math.sin(dir) * a]
          return [at[0], heightAt(resort, at[0], at[1]), at[1], 1, 0, 0, 0]
        }),
      )
    ride.frame(1 / 60, steer, 0, flags, 0.46, 300, 1)
    const h = ride.hud
    if (h.tumble > 0 && was <= 0) falls++
    if (h.air > 0.2) airs++
    was = h.tumble
    if (i % 12 === 0) each()
  }
  const { line, gauge } = resort.lifts[lift],
    n = line.length,
    way = Math.atan2(line[n - 3] - line[0], line[2] - line[n - 1]),
    beside = (s: number) =>
      [
        line[0] + Math.sin(way) * s + (Math.cos(way) * gauge) / 2,
        line[2] - Math.cos(way) * s + (Math.sin(way) * gauge) / 2,
      ] as const
  put(...beside(-2), way)
  for (let i = 0; i < 60 && ride.hud.chair < 0; i++) go(1, toward(...beside(24)))
  go(
    20,
    (_, t) => [Math.sin(t)],
    () => {
      if (ride.hud.chair >= 0) chairs++
      each()
    },
  )
  return { falls, airs, chairs }
}

describe.each([
  ['Rusutsu', rusutsu, 0],
  ['Hirafu', hirafu, 0],
] as const)('a day at %s', (_, m, lift) => {
  test.skipIf(!m.made)('goes there and back within 6 mm', () => {
    const points = skin(m.ride),
      parts = new Float32Array(PARTS),
      bones = new Float32Array(BONES),
      off: number[] = []
    const { falls, airs, chairs } = day(m, lift, () => {
      const f = m.ride.uni,
        b = U.rider + 192
      unpack(pack(f, U.rider), parts)
      expect(real(parts)).toBe(true)
      stand(parts, f[b + 3], f[b + 7], f[b + 11], bones)
      let most = 0
      for (const p of points) {
        const a = carried(p, f, U.rider),
          c = carried(p, bones, 0)
        most = Math.max(most, Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]))
      }
      off.push(most)
    })
    expect(falls).toBeGreaterThan(0)
    expect(airs).toBeGreaterThan(20)
    expect(chairs).toBeGreaterThan(600)
    expect(quantile(off, 0.5)).toBeLessThan(0.003)
    expect(quantile(off, 1)).toBeLessThan(0.006)
  })
})

/** No number may be missing, and every bone still has to be a turn: rows of length 1 that stand square. */
function solid(b: Float32Array) {
  for (let o = 0; o < BONES; o += 12) {
    for (let i = 0; i < 12; i++) if (!Number.isFinite(b[o + i])) return false
    for (let r = 0; r < 3; r++) {
      const s = (r + 1) % 3,
        dot = (p: number, q: number) => [0, 1, 2].reduce((sum, i) => sum + b[o + p * 4 + i] * b[o + q * 4 + i], 0)
      if (Math.abs(dot(r, r) - 1) > 1e-4 || Math.abs(dot(r, s)) > 1e-4) return false
    }
  }
  return true
}

const bytes = (i: number) => {
  const out = crypto.getRandomValues(new Uint8Array(POSE_BYTES))
  // All zeros and all ones are the corners that random bytes never reach.
  return i === 0 ? out.fill(0) : i === 1 ? out.fill(255) : out
}

test('any 80 bytes give a whole body, also halfway to any others', () => {
  const [a, b, m] = [0, 1, 2].map(() => new Float32Array(PARTS)),
    bones = new Float32Array(BONES)
  for (let i = 0; i < 5000; i++) {
    unpack(bytes(i), a)
    unpack(bytes(i + 1), b)
    stand(a, 0, 0, 0, bones)
    expect(solid(bones)).toBe(true)
    stand(mix(a, b, (i % 11) / 10, m), 1000, 200, -3000, bones)
    expect(solid(bones)).toBe(true)
  }
})

test('a pelvis further than 2 m from the board is not a body', () => {
  const bytes = new Uint8Array(POSE_BYTES),
    v = new DataView(bytes.buffer),
    parts = new Float32Array(PARTS)
  for (const [mm, ok] of [
    [1990, true],
    [2010, false],
    [-32768, false],
  ] as const) {
    v.setInt16(2, mm, true)
    expect(real(unpack(bytes, parts))).toBe(ok)
  }
})

test('a name goes over the head, also when the rider leans or falls', () => {
  const off: number[] = [],
    aside: number[] = []
  day(rusutsu, 0, () => {
    const { uni } = rusutsu.ride,
      board = [0, 1, 2].map((i) => uni[U.rider + 195 + i * 4]),
      head = [0, 4, 8].map((r) => uni[U.rider + 24 + r + 1] * 1.72 + uni[U.rider + 24 + r + 3]),
      at = crown(unpack(pack(uni, U.rider), new Float32Array(PARTS)), board[0], board[1], board[2])
    off.push(Math.hypot(...at.map((v, i) => v - head[i])))
    aside.push(Math.hypot(head[0] - board[0], head[2] - board[2]))
  })
  expect(quantile(off, 0.99)).toBeLessThan(0.03)
  // The board is no place to put it: the head is often this far beside it.
  expect(quantile(aside, 0.9)).toBeGreaterThan(0.3)
})
