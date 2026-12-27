// The real mountain: whether the map file holds together, and whether it matches what is known about Rusutsu.
// The map is not in git, so these skip themselves on a machine that has not made it with tools/resort/bake.ts.

import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { gunzipSync } from 'node:zlib'
import type { Readout } from '../src/engine/module'
import { heightAt, readResort, writeResort, type Resort } from '../src/engine/resort'
import { dice, loadGame } from './ride'
import { Chairs } from '../src/engine/lift'
import { U } from '../src/engine/module'

setDefaultTimeout(60_000)

const file = Bun.file(new URL('../public/resorts/isola.bin', import.meta.url))
const made = await file.exists()
if (!made) console.log('No map of Isola here, so the resort tests are skipped. bun tools/resort/bake.ts makes one.')
const resort = made ? readResort(gunzipSync(await file.arrayBuffer()).buffer) : (null as unknown as Resort)

const tiny: Resort = {
  cols: 5,
  rows: 4,
  step: 2,
  x0: -4,
  z0: 10,
  base: 550,
  light: [0, 1, 0],
  heights: Uint16Array.from({ length: 20 }, (_, i) => i * 100),
  across: Int16Array.from({ length: 20 }, (_, i) => i - 10),
  groom: new Uint8Array(20).fill(7),
  sun: new Uint8Array(20).fill(8),
  sky: new Uint8Array(20).fill(9),
  trees: [
    { x: -3.5, z: 12.25, tall: 11.5, kind: 1 },
    { x: 2, z: 15, tall: 6, kind: 0 },
    { x: 3, z: 15.0625, tall: 7.25, kind: 2 },
  ],
  lifts: [2, 3].map((points, n) => ({
    name: `No.${n}`,
    seat: n,
    full: 4,
    creep: 1,
    every: 6,
    stay: 22,
    leave: 1.5,
    look: { post: 'navy', hood: 'cream', gear: 'yellow' },
    door: n - 1,
    line: Float32Array.from({ length: points * 3 }, (_, i) => i + n * 100),
    gap: 4,
    gauge: 5.25,
    towers: [{ x: 1, z: 2, ground: 3, top: 12 }],
    sheds: [
      { kind: 'hall', sign: 'No.1', x: 1, z: 2, floor: 3, wide: 20, long: 30, high: 9 },
      { kind: 'dome', sign: '', x: 4, z: 5, floor: 6, wide: 16, long: 12, high: 8 },
    ],
  })),
  names: [{ text: 'Heavenly View', x: 1, z: 2, lift: false }],
  far: { cols: 2, step: 120, x0: -60, z0: -60, heights: Int16Array.of(-1, 0, 900, 1898) },
  start: { x: 0, z: 12, dir: 1.5 },
}

describe('the map file', () => {
  test('comes back as it went in', () => {
    expect(readResort(writeResort(tiny).buffer)).toEqual(tiny)
  })
  test('says so when it is cut short', () => {
    const whole = writeResort(tiny)
    for (const part of [0, 6, 0.1, 0.5, 0.95])
      expect(() => readResort(whole.slice(0, part < 1 ? whole.length * part : part).buffer)).toThrow(
        'The map is damaged',
      )
  })
})

describe.skipIf(!made)('Mount Isola', () => {
  test('is as high as it should be', () => {
    let top = 0
    for (const h of resort.heights) if (h > top) top = h
    // The summit is 994 m, and snow lies on it.
    expect(resort.base + top / 100).toBeGreaterThan(989)
    expect(resort.base + top / 100).toBeLessThan(999)
  })

  test('has every lift where it is, as long as it is', () => {
    // Lengths from Japanese Wikipedia, and towers from OpenStreetMap.
    const real = [
      ['No.1 Quad', 1732, 21],
      ['No.2 Quad', 1421, 19],
      ['No.3 Quad', 1660, 25],
      ['No.4 Quad', 1140, 16],
      ['No.5 Pair', 498, 6],
      ['Isola Gondola', 2858, 24],
      ['East Gondola 2', 2071, 15],
      ['East Quad', 1381, 17],
      ['East No.1 Pair', 721, 11],
      ['East No.2 Pair', 810, 11],
      ['Across No.1 Pair', 149, 3],
      ['Across No.2 Pair', 513, 9],
    ]
    expect(resort.lifts.map((l) => l.name)).toEqual(real.map(([name]) => name as string))
    for (const [k, { line, towers, gap }] of resort.lifts.entries()) {
      const n = line.length / 3
      let long = 0
      for (let i = 1; i < n; i++)
        long += Math.hypot(
          line[i * 3] - line[i * 3 - 3],
          line[i * 3 + 1] - line[i * 3 - 2],
          line[i * 3 + 2] - line[i * 3 - 1],
        )
      const [, published, stands] = real[k] as [string, number, number]
      expect(Math.abs(long - published)).toBeLessThan(published * 0.03)
      expect(towers.length).toBe(stands)
      const clear = Array.from(
        { length: n },
        (_, i) => line[i * 3 + 1] - heightAt(resort, line[i * 3], line[i * 3 + 2]),
      )
      expect(clear[0]).toBeLessThan(6)
      expect(clear[n - 1]).toBeLessThan(6)
      // Out on the line a chair hangs 3.5 m under the cable, and people ride underneath.
      const out = Math.ceil(70 / gap)
      expect(Math.min(...clear.slice(out, n - out))).toBeGreaterThan(6.5)
      expect(Math.min(...clear)).toBeGreaterThan(2.8)
    }
  })

  test('keeps its trees off the pressed snow', () => {
    expect(resort.trees.length).toBeGreaterThan(8000)
    const on = resort.trees.filter((t) => {
      const i = Math.round((t.x - resort.x0) / resort.step),
        j = Math.round((t.z - resort.z0) / resort.step)
      return resort.groom[j * resort.cols + i] > 100
    })
    expect(on.length).toBe(0)
  })

  test('is small enough to send to a phone', () => {
    expect(file.size).toBeLessThan(5_000_000)
  })
})

// ── Riding it ────────────────────────────────────────────────────────────────

const ride = await loadGame()
if (made) ride.loadHill(resort)

/** Put the rider somewhere, at rest and facing `dir`, and let them settle on the snow. */
function put(x: number, z: number, dir: number) {
  ride.startHill(x, z, dir)
  return ride.hud
}
/** Ride for a while. `thumb` gives the steering and whether the brake is on. */
function go(
  seconds: number,
  thumb: (h: Readout, t: number) => [steer: number, brake?: boolean],
  each?: (h: Readout) => void,
) {
  for (let i = 0; i < seconds * 60; i++) {
    const [steer, brake] = thumb(ride.hud, i / 60)
    ride.fillHill()
    ride.frame(1 / 60, steer, brake ? 2 : 0, 0, 0.46, 300, 1)
    each?.(ride.hud)
  }
  return ride.hud
}
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** The way down at a point, over 10 m, and how steep it is in degrees. */
function down(x: number, z: number) {
  const dx = heightAt(resort, x + 5, z) - heightAt(resort, x - 5, z),
    dz = heightAt(resort, x, z + 5) - heightAt(resort, x, z - 5)
  return { dir: Math.atan2(-dx, dz), deg: (Math.atan(Math.hypot(dx, dz) / 10) * 180) / Math.PI }
}
/** A place on pressed snow whose slope is between two angles, and the same for 12 m around it. */
function find(least: number, most: number, pressed = 200) {
  const out: { x: number; z: number }[] = []
  for (let j = 30; j < resort.rows - 30; j += 3) {
    for (let i = 30; i < resort.cols - 30; i += 3) {
      const x = resort.x0 + i * resort.step,
        z = resort.z0 + j * resort.step
      const fits = [
        [0, 0],
        [12, 0],
        [-12, 0],
        [0, 12],
        [0, -12],
      ].every(([a, b]) => {
        const g = resort.groom[(j + b / 2) * resort.cols + i + a / 2],
          { deg } = down(x + a, z + b)
        return g >= pressed && deg >= least && deg <= most
      })
      if (fits) out.push({ x, z })
    }
  }
  return out
}

describe.skipIf(!made)('riding Isola', () => {
  test('has the names of the pistes, each on its own snow', () => {
    const names = resort.names.map((n) => n.text)
    for (const n of [
      'Heavenly View',
      'Heavenly Ridge A',
      'Heavenly Ridge B',
      'Isola Grand',
      'No.3 Quad',
      'Isola Gondola',
    ])
      expect(names).toContain(n)
    expect(new Set(names).size).toBe(names.length)
    // Machines never go to these, so the map has no middle for them.
    const wild = /Spirit|Canyon|Isola [AB]$|Across A|Rusutsu No|Super East/
    for (const { text, x, z, lift } of resort.names) {
      if (lift || wild.test(text)) continue
      const o = Math.round((z - resort.z0) / resort.step) * resort.cols + Math.round((x - resort.x0) / resort.step)
      expect(Math.abs(resort.across[o])).toBeLessThan(500)
    }
  })

  test('stands on the ground of the map', () => {
    const roll = dice(41)
    let worst = 0
    for (let n = 0; n < 60; n++) {
      // Each start is far from the last, so the ground is filled in from nothing.
      const x = -600 + roll() * 1800,
        z = -400 + roll() * 1300
      put(x, z, roll() * 6)
      go(
        0.5,
        () => [0],
        (h) => {
          worst = Math.max(worst, Math.abs(h.ground - heightAt(resort, h.x, h.z)))
        },
      )
    }
    expect(worst).toBeLessThan(0.03)
  })

  test('hands off, the board finds the way down', () => {
    for (const { x, z } of find(12, 20).filter((_, i) => i % 40 === 0)) {
      const { dir } = down(x, z)
      put(x, z, dir + 1.2)
      const h = go(4, () => [0])
      if (h.tumble > 0) continue
      expect(Math.abs(turn(h.dir - down(h.x, h.z).dir))).toBeLessThan(0.45)
    }
  })

  test('a long lean turns all the way round', () => {
    const [{ x, z }] = find(8, 14)
    put(x, z, down(x, z).dir)
    go(3, () => [0])
    const from = ride.hud.dir
    let most = 0
    go(
      12,
      () => [1],
      (h) => {
        most = Math.max(most, Math.abs(h.dir - from))
      },
    )
    expect(most).toBeGreaterThan(Math.PI)
  })

  test('the brake stops the board on a steep piste and holds it there', () => {
    const steep = find(21, 30)
    expect(steep.length).toBeGreaterThan(3)
    for (const { x, z } of steep.filter((_, i) => i % Math.ceil(steep.length / 6) === 0)) {
      put(x, z, down(x, z).dir)
      go(2, () => [0])
      const stopped = go(6, () => [0, true])
      expect(stopped.speed).toBeLessThan(0.3)
      const [px, pz] = [stopped.x, stopped.z]
      const h = go(10, () => [0, true])
      expect(Math.hypot(h.x - px, h.z - pz)).toBeLessThan(0.2)
    }
  })

  test('on the flat the rider skates along', () => {
    const [{ x, z }] = find(0, 2.5)
    put(x, z, down(x, z).dir)
    const h = go(4, () => [0])
    expect(h.speed).toBeGreaterThan(1.5)
    expect(h.speed).toBeLessThan(6)
  })

  test('straight down is fast, and not a rocket', () => {
    const top: number[] = []
    for (const { x, z } of find(13, 24).filter((_, i) => i % 30 === 0)) {
      put(x, z, down(x, z).dir)
      let most = 0
      go(
        20,
        () => [0],
        (h) => {
          most = Math.max(most, h.speed)
        },
      )
      top.push(most)
    }
    expect(Math.max(...top)).toBeGreaterThan(15)
    expect(Math.max(...top)).toBeLessThan(30)
  })

  test('nobody rides off the edge of the map', () => {
    const { x0, z0, cols, rows, step } = resort,
      x1 = x0 + (cols - 1) * step,
      z1 = z0 + (rows - 1) * step
    const edges = [
      [x0 + 60, 0, -Math.PI / 2],
      [x1 - 60, 0, Math.PI / 2],
      [0, z0 + 60, 0],
      [0, z1 - 60, Math.PI],
    ]
    for (const [x, z, dir] of edges) {
      put(x, z, dir)
      go(
        60,
        (h) => [Math.max(-1, Math.min(1, turn(dir - h.dir) * 2))],
        (h) => {
          expect(Number.isFinite(h.x + h.z + h.speed + h.ground)).toBe(true)
          expect(h.x > x0 && h.x < x1 && h.z > z0 && h.z < z1).toBe(true)
        },
      )
    }
  })
})

/** Ride straight at a point, braking above 2.5 m/s. */
const toward =
  (x: number, z: number) =>
  (h: Readout): [number, boolean?] => {
    const off = turn(Math.atan2(x - h.x, h.z - z) - h.dir)
    return [Math.max(-1, Math.min(1, off * 2)), h.speed > 2.5]
  }

/** The shortest and the longest that each ride may take, in seconds. */
const RIDES: [string, number, number][] = [
  // Timed by a rider at 7 min 20 s.
  ['No.1 Quad', 396, 484],
  ['No.2 Quad', 350, 420],
  // Riders and lists say six and a half to seven and three quarter minutes.
  ['No.3 Quad', 385, 465],
  ['No.4 Quad', 225, 285],
  ['No.5 Pair', 195, 235],
  // Timed at 12 min 30 s.
  ['Isola Gondola', 675, 825],
  // Timed at 8 min 40 s.
  ['East Gondola 2', 468, 572],
  ['East Quad', 345, 420],
  ['East No.1 Pair', 405, 495],
  ['East No.2 Pair', 317, 387],
  ['Across No.1 Pair', 60, 90],
  ['Across No.2 Pair', 245, 310],
]
describe.skipIf(!made).each(RIDES)('the lift %s', (name, least, most) => {
  const lift = made ? resort.lifts.find((l) => l.name === name)! : null
  const { line, gauge, full } = lift ?? { line: new Float32Array(6), gauge: 0, full: 0 },
    n = line.length / 3
  const [ax, az, bx, bz] = [line[0], line[2], line[n * 3 - 3], line[n * 3 - 1]],
    way = Math.atan2(bx - ax, az - bz)
  /** A place beside the lift: metres along it from the bottom, and to the right of its middle. */
  const beside = (s: number, right: number) => [
    ax + Math.sin(way) * s + Math.cos(way) * right,
    az - Math.cos(way) * s + Math.sin(way) * right,
  ]
  const UP = gauge / 2 // people go up on the right

  function board() {
    const [x, z] = beside(-2, UP),
      [tx, tz] = beside(24, UP)
    put(x, z, way)
    go(1, toward(tx, tz))
    for (let i = 0; i < 40 && ride.hud.chair < 0; i++) go(1, toward(tx, tz))
    return ride.hud.chair >= 0 && resort.lifts[ride.hud.lift].name === name
  }

  test('takes as long as the real one and leaves the rider ready to go', () => {
    expect(board()).toBe(true)
    const chairs = new Chairs(lift!)
    let secs = 0,
      high = 0
    while (ride.hud.chair >= 0 && secs < 1000) {
      const h = go(1, () => [0])
      if (h.chair > 0.1 && h.chair < 0.9) high = Math.max(high, h.speed)
      // The page draws the chairs from the clock, and the rider has to be sitting on one of them.
      if (h.chair >= 0) {
        const near = chairs.at(ride.uni[U.misc + 3], h.chair).filter((c) => c.own)
        expect(near.length).toBe(1)
        expect(Math.hypot(near[0].x - h.x, near[0].z - h.z)).toBeLessThan(0.2)
      }
      secs++
    }
    expect(secs).toBeGreaterThan(least)
    expect(secs).toBeLessThan(most)
    expect(Math.abs(high - full)).toBeLessThan(full * 0.1)
    const h = go(6, () => [0])
    expect(h.chair).toBe(-1)
    expect(h.tumble).toBeLessThanOrEqual(0)
    expect(Math.hypot(h.x - bx, h.z - bz)).toBeLessThan(60)
    expect(Math.abs(h.ground - heightAt(resort, bx, bz))).toBeLessThan(12)
    expect(h.speed).toBeGreaterThan(0.5)
  })

  test('sends a rider who does nothing out of the station, round it and down', () => {
    const [, top] = lift!.sheds
    const inside = (x: number, z: number) => {
      const s = (x - top.x) * Math.sin(way) - (z - top.z) * Math.cos(way),
        off = (x - top.x) * Math.cos(way) + (z - top.z) * Math.sin(way)
      return Math.abs(s) < top.long / 2 && Math.abs(off) < top.wide / 2
    }
    expect(board()).toBe(true)
    ride.skipLift()
    while (ride.hud.chair >= 0) go(1, () => [0])
    let out = Infinity,
      high = 0
    const h = go(
      75,
      () => [0],
      (q) => {
        high = Math.max(high, q.ground)
        if (inside(q.x, q.z)) expect(out).toBe(Infinity)
        else out = Math.min(out, q.clock)
        expect(q.chair).toBe(-1)
      },
    )
    expect(out).toBeLessThan(Infinity)
    expect(Math.hypot(h.x - top.x, h.z - top.z)).toBeGreaterThan(60)
    expect(h.ground).toBeLessThan(high - 5)
  })

  test('lets the rider skip to the top', () => {
    expect(board()).toBe(true)
    go(3, () => [0])
    ride.skipLift()
    let secs = 0
    while (ride.hud.chair >= 0 && secs++ < 60) go(1, () => [0])
    expect(secs).toBeLessThan(50)
    expect(Math.hypot(ride.hud.x - bx, ride.hud.z - bz)).toBeLessThan(60)
  })

  test('leaves alone whoever comes the wrong way', () => {
    const [x, z] = beside(60, UP),
      [tx, tz] = beside(-60, UP)
    put(x, z, way + Math.PI)
    go(
      25,
      (h) => [Math.max(-1, Math.min(1, turn(Math.atan2(tx - h.x, h.z - tz) - h.dir) * 2))],
      (h) => {
        expect(h.chair).toBe(-1)
      },
    )
  })

  test('hangs clear of the trees', () => {
    const long = Math.hypot(bx - ax, bz - az)
    for (const t of resort.trees) {
      const s = (t.x - ax) * Math.sin(way) - (t.z - az) * Math.cos(way),
        off = Math.abs((t.x - ax) * Math.cos(way) + (t.z - az) * Math.sin(way))
      // A chair is 2.4 m wide, and a birch reaches out by 0.35 of its height.
      if (s > 0 && s < long && off < 20) expect(off - t.tall * 0.35).toBeGreaterThan(gauge / 2 + 1.2)
    }
  })
})

test.skipIf(!made)('the ride starts outside the stations', () => {
  for (const { sheds } of resort.lifts)
    for (const s of sheds)
      expect(Math.hypot(resort.start.x - s.x, resort.start.z - s.z)).toBeGreaterThan(Math.hypot(s.long, s.wide) / 2)
})
