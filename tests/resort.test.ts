// The real mountain: whether the map file holds together, and whether it matches what is known about Rusutsu.
// The map is not in git, so these skip themselves on a machine that has not made it with tools/resort/bake.ts.

import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { aim } from '../src/engine/overview'
import { country, square, summit, textures } from '../src/engine/land'
import { SECTORS } from '../src/engine/layout.gen'
import { Workspace } from '../src/engine/resort-module'
import { Shape, SNOW } from '../src/engine/shape'
import { Scenery } from '../src/engine/scenery'
import { INST, PER, STRIPS, U, UNI } from '../src/engine/module'
import { cut } from '../src/engine/houses'
import { heightAt, indoors, landing, readResort, type Resort, shadows, writeResort } from '../src/engine/resort'
import { file, go, made, put, resort, ride, toward, turn } from './hill'
import { dice } from './ride'
import { RIDES } from './lifts'

setDefaultTimeout(60_000)

const bare: Omit<Resort, 'sun'> = {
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
  shade: new Uint8Array(20).fill(200),
  sky: new Uint8Array(20).fill(9),
  trees: {
    x: Float32Array.of(-3.5, 2, 3),
    z: Float32Array.of(12.25, 15, 15.75),
    tall: Float32Array.of(11.5, 6, 7.25),
    kind: Uint8Array.of(1, 0, 2),
  },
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
    way: 'up',
    line: Float32Array.from({ length: points * 3 }, (_, i) => i + n * 100),
    gap: 4,
    gauge: 5.25,
    towers: [{ x: 1, z: 2, ground: 3, top: 12 }],
    sheds: [
      { kind: 'hall', sign: 'No.1', x: 1, z: 2, floor: 3, wide: 20, long: 30, high: 9 },
      { kind: 'dome', sign: '', x: 4, z: 5, floor: 6, wide: 16, long: 12, high: 8 },
    ],
  })),
  names: [{ text: 'Heavenly View', x: 1, z: 2, lift: false, from: { x: 0, z: 11, dir: 2 } }],
  houses: [{ look: 'lodge', floor: 3, high: 6, p: [0, 11, 2, 11, 2, 13, 0, 13] }],
  roads: [{ wide: 6.5, clear: 0.4, p: [-4, 10, 4, 16] }],
  far: { cols: 2, step: 120, x0: -60, z0: -60, heights: Int16Array.of(-1, 0, 900, 1898) },
  start: { x: 0, z: 12, dir: 1.5 },
}
const tiny: Resort = { ...bare, sun: shadows(bare) }

const scenery = await WebAssembly.compile(
  await Bun.file(new URL('../src/engine/resort.wasm', import.meta.url)).arrayBuffer(),
)

describe('the lists from the resort module', () => {
  test('the ride and the view from above share the trees, in map order within each model', async () => {
    expect(WebAssembly.Module.imports(scenery)).toEqual([])
    const scene = new Scenery(await WebAssembly.instantiate(scenery), tiny)
    const f = new Float32Array(UNI)
    f[U.org] = 2
    f[U.org + 2] = 12
    f[U.view + 15] = 1
    scene.look(f)
    const near = scene.nearby(0, 12)!
    expect(near.length).toBe(21)
    expect([near[0], near[7], near[14]]).toEqual([-3.5, 2, 3])
    expect(near[1]).toBeCloseTo(heightAt(tiny, -3.5, 12.25), 5)
    expect(scene.nearby(0, 23.9)).toBeNull()
    expect(scene.trees(300, 1, false)).toBe(0)
    expect(scene.trees(300, 1, true)).toBe(3)
    expect([...scene.counts]).toEqual([1, 0, 2, 0])
    expect([scene.list[0], scene.list[INST], scene.list[2 * INST]]).toEqual([0, -5.5, 1])
    expect([scene.list[5], scene.list[INST + 5], scene.list[2 * INST + 5]]).toEqual([0, -5, -9])
    expect(scene.groundTiles()).toBe(1)
    expect([...scene.tiles.subarray(0, 3)]).toEqual([-4, 10, 16])
    scene.reset()
    expect(scene.nearby(0, 12)).toHaveLength(21)
    expect(scene.nearby(500, 500)).toHaveLength(0)
    expect(scene.trees(300, 0.01, false)).toBe(3)
    expect([...scene.counts]).toEqual([0, 1, 0, 2])
  })

  test('a distant crown can reach the picture even when its trunk is outside', async () => {
    const scene = new Scenery(await WebAssembly.instantiate(scenery), tiny)
    const f = new Float32Array(UNI)
    // All three share a square. The view covers x from 5 to 7, past every trunk.
    f[U.view] = 1
    f[U.view + 12] = -6
    f[U.view + 15] = 1
    scene.look(f)
    expect(scene.trees(300, 1, true)).toBe(2)
    expect([scene.list[0], scene.list[INST]]).toEqual([2, 3])
    expect(scene.nearby(0, 12)).toHaveLength(21)
  })

  test('a crowded square stops at the end of each buffer and the next picture starts empty', async () => {
    const n = 15_000
    const trees = {
      x: new Float32Array(n),
      z: new Float32Array(n).fill(12),
      tall: new Float32Array(n).fill(7),
      kind: new Uint8Array(n),
    }
    const instance = await WebAssembly.instantiate(scenery)
    const scene = new Scenery(instance, { ...tiny, trees })
    const memory = scene.list.buffer
    scene.look(new Float32Array(UNI))
    expect(scene.nearby(0, 12)).toHaveLength(STRIPS * PER * 7)
    expect(scene.trees(300, 1, true)).toBe(scene.list.length / INST)
    expect(scene.trees(1, 1, true)).toBe(0)
    expect([...scene.counts]).toEqual([0, 0, 0, 0])
    expect(memory).toBe((instance.exports.memory as WebAssembly.Memory).buffer)
  })
})

describe('the map file', () => {
  test('comes back as it went in', () => {
    expect(readResort(writeResort(tiny).buffer)).toEqual(tiny)
  })
  test('zero neighbours and signed distances survive two reads of one file', () => {
    const heights = Uint16Array.of(0, 65535, 0, 10, 2, 1, 0, 19, 0, 9, 0, 1, 7, 2, 6, 9, 65535, 0, 4, 0)
    const across = Int16Array.of(-32768, 32767, 0, -1, 0, 3, 0, -4, 4, 0, 1, -2, 3, 0, 4, 6, 5, -4, 1, 0)
    const sky = Uint8Array.from({ length: 20 }, (_, i) => (i % 5) * 2 + Math.floor(i / 5) * 4)
    const bytes = writeResort({ ...tiny, heights, across, sky }).buffer
    for (let i = 0; i < 2; i++) {
      const map = readResort(bytes)
      expect(map.heights).toEqual(heights)
      expect(map.across).toEqual(across)
      // The final sample is at the edge, with the same four cell spacing as the others.
      expect(map.sky).toEqual(Uint8Array.from({ length: 20 }, (_, j) => (j % 5) * 2 + Math.floor(j / 5) * 3))
    }
  })
  test('the summit shares the survey and can be read twice from the same bytes', () => {
    const peak = { ...tiny.far, heights: Int16Array.of(-32768, 0, 32767, -1), wood: Uint8Array.of(9, 15, 0, 3) }
    const bytes = writeResort({ ...tiny, peak }).buffer
    for (let i = 0; i < 2; i++) {
      const map = readResort(bytes)
      expect(map.peak?.heights).toEqual(peak.heights)
      expect(map.peak?.wood).toEqual(peak.wood)
      expect(map.peak?.heights.buffer === map.heights.buffer).toBe(true)
    }
  })
  test('rejects a forest with more or fewer trees than its squares', () => {
    for (const n of [2, 4]) {
      const bytes = writeResort(tiny)
      const header = new DataView(bytes.buffer).getUint32(4, true)
      const text = new TextDecoder().decode(bytes.subarray(8, 8 + header)).replace('"trees":3', '"trees":' + n)
      bytes.set(new TextEncoder().encode(text), 8)
      expect(() => readResort(bytes.buffer)).toThrow('The map is damaged')
    }
  })
  test('says so when it is cut short', () => {
    const whole = writeResort(tiny)
    for (const part of [0, 6, 0.1, 0.5, 0.95])
      expect(() => readResort(whole.slice(0, part < 1 ? whole.length * part : part).buffer)).toThrow(
        'The map is damaged',
      )
  })
})

const at = (x: number, z: number) => (z / 2) * 41 + x / 2
describe('the shadow of a tree', () => {
  const alone = shadows({
    cols: 41,
    rows: 41,
    step: 2,
    x0: 0,
    z0: 0,
    // The sun stands 45 degrees up in the south, so shadows fall to the north.
    light: [0, Math.SQRT1_2, Math.SQRT1_2],
    heights: new Uint16Array(41 * 41).fill(500),
    shade: new Uint8Array(41 * 41).fill(255),
    trees: { x: Float32Array.of(40), z: Float32Array.of(40), tall: Float32Array.of(14), kind: Uint8Array.of(0) },
  })
  test('falls away from the sun and is as long as the tree is tall', () => {
    expect(alone[at(40, 34)]).toBeLessThan(80)
    expect(alone[at(40, 44)]).toBe(255)
    expect(alone[at(40, 22)]).toBe(255)
    expect(alone[at(50, 34)]).toBe(255)
    expect(alone[at(30, 34)]).toBe(255)
  })
})

test('a post, a bent cable and a rim have the right corners, normals and triangles', () => {
  const shape = new Shape()
  shape.box([0, 2, 0], [1, 0, 0], [0, 2, 0], [0, 0, 1], SNOW, 0.5)
  shape.bar(
    [
      [0, 0, 0],
      [0, 1, 0],
      [1, 2, 0],
    ],
    0.25,
    SNOW,
    4,
  )
  shape.hoop([2, 0, 1], 1, 0, 0.7, 1, SNOW, 8)
  const { v, ix } = shape.build(new Workspace())
  expect(v.length).toBe((24 + 12 + 32) * 10)
  expect(ix.length).toBe((6 + 8 + 8) * 6)
  expect([...v.subarray(20, 23)]).toEqual([0.5, 4, 0.5])
  expect(Math.max(...ix)).toBe(v.length / 10 - 1)
  for (let i = 0; i < v.length; i += 10) {
    expect(Math.hypot(v[i + 3], v[i + 4], v[i + 5])).toBeCloseTo(1, 5)
    expect(v[i + 9]).toBe(1)
  }
})

test('an outline is cut into triangles that cover it once', () => {
  // A house in the shape of an L, both ways round.
  const ring: [number, number][] = [
    [0, 0],
    [10, 0],
    [10, 4],
    [4, 4],
    [4, 9],
    [0, 9],
  ]
  for (const p of [ring, ring.toReversed()]) {
    const areas = cut(p).map(([a, b, c]) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2)
    expect(areas.length).toBe(4)
    expect(areas.reduce((a, b) => a + b, 0)).toBeCloseTo(60, 6)
  }
})

describe.skipIf(!made)('Rusutsu', () => {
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
      ['Gondola 1 to East', 1654, 10],
      ['Gondola 1 to West', 1654, 10],
      ['Tower Pair to East', 1183, 19],
      ['Tower Pair to the Westin', 1183, 19],
      ['West Gondola', 1104, 11],
      ['West No.1 Quad', 619, 10],
      ['West No.2 Quad', 924, 12],
      ['West Tiger Pair', 512, 8],
    ]
    expect(resort.lifts.map((l) => l.name)).toEqual(real.map(([name]) => name as string))
    // Somebody has to test riding each of them too.
    expect(RIDES.map(([name]) => name)).toEqual(real.map(([name]) => name as string))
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
    const { x, z } = resort.trees
    expect(x.length).toBeGreaterThan(8000)
    const on = [...x].filter((_, n) => {
      const i = Math.round((x[n] - resort.x0) / resort.step),
        j = Math.round((z[n] - resort.z0) / resort.step)
      return resort.groom[j * resort.cols + i] > 100
    })
    expect(on.length).toBe(0)
  })

  test('is small enough to send to a phone', () => {
    expect(file.size).toBeLessThan(5_000_000)
  })
})

// ── Riding it ────────────────────────────────────────────────────────────────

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

describe.skipIf(!made)('riding Rusutsu', () => {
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
    const wild = /Spirit|Canyon|Isola [AB]$|Across A|Rusutsu No|Super East|Tree Run|Tiger|Natural|Sky/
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

test.skipIf(!made)('the ride starts outside the stations', () => {
  for (const { sheds } of resort.lifts)
    for (const s of sheds)
      expect(Math.hypot(resort.start.x - s.x, resort.start.z - s.z)).toBeGreaterThan(Math.hypot(s.long, s.wide) / 2)
})

describe.skipIf(!made)('starting from any place', () => {
  const { x0, z0, cols, rows, step } = made ? resort : bare,
    roll = dice(77)
  const spots = Array.from({ length: 120 }, () => ({
    x: x0 + roll() * (cols - 1) * step,
    z: z0 + roll() * (rows - 1) * step,
  }))

  test('puts the rider close by, on open snow', () => {
    const { trees, houses } = resort
    for (const { x, z } of spots) {
      const at = landing(resort, x, z)
      const inside = (v: number, low: number, n: number) => Math.min(Math.max(v, low + 60), low + (n - 1) * step - 60)
      expect(Math.hypot(at.x - inside(x, x0, cols), at.z - inside(z, z0, rows))).toBeLessThan(61)
      for (let i = 0; i < trees.x.length; i++)
        if (Math.abs(trees.x[i] - at.x) < 2)
          expect(Math.hypot(trees.x[i] - at.x, trees.z[i] - at.z)).toBeGreaterThan(1.7)
      expect(houses.some((h) => indoors(h, at.x, at.z))).toBe(false)
    }
  })

  test('the ride goes on from there without a fall', () => {
    let fell = 0
    for (const { x, z } of spots) {
      const at = landing(resort, x, z)
      put(at.x, at.z, at.dir)
      const h = go(2, () => [0])
      expect(Number.isFinite(h.x + h.z + h.ground)).toBe(true)
      expect(Math.hypot(h.x - at.x, h.z - at.z)).toBeLessThan(40)
      if (h.tumble > 0) fell++
    }
    // Between the trees somebody who does not steer hits one now and then.
    expect(fell).toBeLessThan(spots.length * 0.15)
  })

  test('on a piste the rider looks down it', () => {
    const view = resort.names.find((n) => n.text === 'Heavenly View')!.from,
      at = landing(resort, view.x, view.z)
    expect(Math.abs(turn(at.dir - view.dir))).toBeLessThan(0.3)
  })

  test('every name starts at the top of its piste, or in the line for its lift', () => {
    for (const { text, lift, from } of resort.names) {
      put(from.x, from.z, from.dir)
      // The readout still belongs to the last ride until a frame has run.
      go(0.1, () => [0])
      if (lift) {
        for (let i = 0; i < 20 && ride.hud.chair < 0; i++) go(1, () => [0])
        expect(ride.hud.chair).toBeGreaterThanOrEqual(0)
        expect(resort.lifts[ride.hud.lift].name).toBe(text)
        continue
      }
      const high = heightAt(resort, from.x, from.z),
        h = go(30, () => [0])
      expect([text, h.ground < high - 1]).toEqual([text, true])
    }
  })
})

describe.skipIf(!made)('the houses', () => {
  test('stop whoever rides into them', () => {
    const hotel = resort.houses.find((h) => h.look === 'hotel')!,
      tower = resort.houses.find((h) => h.look === 'tower')!
    for (const h of [hotel, tower]) {
      const n = h.p.length / 2,
        mx = h.p.reduce((sum, v, i) => sum + (i % 2 ? 0 : v), 0) / n,
        mz = h.p.reduce((sum, v, i) => sum + (i % 2 ? v : 0), 0) / n
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2,
          at = landing(resort, mx + Math.sin(a) * 110, mz + Math.cos(a) * 110)
        put(at.x, at.z, Math.atan2(mx - at.x, at.z - mz))
        go(50, toward(mx, mz), (q) => {
          expect(indoors(h, q.x, q.z)).toBe(false)
        })
      }
    }
  })
})

test('the ground, the country and a peak each cover the last point of their grid', () => {
  // WebGL takes the square before the country reuses the buffer.
  const tile = square(tiny)
  expect(tile.ix.reduce((a, b) => Math.max(a, b), 0)).toBe(tile.v.length / 3 - 1)
  const far = country(tiny)
  expect(far.ix.length).toBe(far.sector * SECTORS)
  expect(far.ix.reduce((a, b) => Math.max(a, b), 0)).toBe(far.v.length / 7 - 1)
  expect(far.v.every(Number.isFinite)).toBe(true)
  const peak = summit(tiny.far, tiny.base, new Workspace())
  expect(Array.from(peak.ix)).toEqual([0, 2, 1, 1, 2, 3])
  expect(peak.v[1]).toBe(-551)
  expect(peak.v[22]).toBe(1348)
})

test('the view from above keeps the lakeshore between grid points and the shade behind the ridge', () => {
  const cols = 19,
    step = 120,
    n = cols * cols,
    at = (i: number, j: number) => i + j * cols
  const heights = new Int16Array(n).fill(100)
  const wood = new Uint8Array(n).fill(140)
  // Two level cells are water. A single cell at that height on the
  // slope is dry. Keep the samples separate even on the last row.
  heights[at(2, 1)] = heights[at(3, 1)] = heights[at(0, 3)] = 84
  heights[at(17, 18)] = heights[at(18, 18)] = 0
  heights[at(9, 9)] = 650
  wood[at(5, 6)] = 247
  const far = { ...tiny.far, cols, step, heights, wood }
  const map: Resort = { ...tiny, far, light: [0.8, 0.6, 0] }
  const { relief, side } = country(map)
  expect(side).toBe(cols)
  expect(relief).toHaveLength(4 * n)
  const sample = (x: number, z: number) => Array.from(relief.subarray(4 * at(x, z), 4 * at(x, z) + 4))
  expect(sample(2, 1)[3]).toBe(255)
  expect(sample(3, 1)[3]).toBe(255)
  expect(sample(0, 3)[3]).toBe(0)
  expect(sample(18, 18)[3]).toBe(255)
  expect(sample(5, 6)[2]).toBe(247)
  expect(sample(5, 7)[2]).toBe(140)
  expect(sample(9, 9)[1]).toBeGreaterThan(sample(9, 10)[1])
  expect(sample(6, 9)[0]).toBe(0)
  expect(sample(12, 9)[0]).toBe(153)
  const old = relief.slice()
  const west: Resort = { ...map, light: [-0.8, 0.6, 0] }
  const changed = country(west).relief
  expect(changed[4 * at(6, 9)]).toBe(153)
  expect(changed[4 * at(12, 9)]).toBe(0)
  expect(country(map).relief).toEqual(old)
})

test('a view down a fox line skips the distant rings and keeps every point inside the picture', async () => {
  const scene = new Scenery(await WebAssembly.instantiate(scenery), tiny)
  const { v, ix, bounds } = country(tiny)
  expect(bounds).toBeDefined()
  scene.sky.set(bounds)
  const f = new Float32Array(UNI)
  for (const [aspect, pitch, yaw] of [
    [390 / 844, 1.34, 0.9],
    [844 / 390, 1.43, -1.8],
    [1.6, 0.68, 0],
  ]) {
    const c = aim({ x: 850, y: 100, z: -1000, pitch, yaw, far: 2450 }, aspect)
    f.set(c.view, U.view)
    f.set(c.eye, U.eye)
    f.set([-850, -100, 1000], U.org)
    f.set([...c.right, c.tan, ...c.up, aspect, ...c.ahead], U.basis)
    scene.look(f)
    const end = scene.horizon(f, 0, 0),
      seen = new Uint8Array(v.length / 7)
    let stop = -1,
      drawn = 0
    for (let i = 1; i < end; i += 2) {
      const start = scene.spans[i],
        count = scene.spans[i + 1]
      expect(start).toBeGreaterThan(stop)
      expect(count).toBeGreaterThan(0)
      expect((start % 6) + (count % 6)).toBe(0)
      stop = start + count
      expect(stop).toBeLessThanOrEqual(ix.length)
      for (let j = start; j < stop; j++) seen[ix[j]] = 1
      drawn += count
    }
    if (pitch > 1) expect(drawn).toBeLessThan(ix.length * 0.7)
    // Project the whole grid independently, including the seam shared by two rings.
    let inside = 0,
      missed = 0
    const m = f.subarray(U.view, U.view + 16)
    for (let k = 0; k < v.length; k += 7) {
      const x = v[k] - f[U.org],
        z = v[k + 2] - f[U.org + 2]
      const dx = x - c.eye[0],
        dz = z - c.eye[2]
      const y = v[k + 1] - f[U.org + 1] - (dx * dx + dz * dz) / 14640000
      const w = m[3] * x + m[7] * y + m[11] * z + m[15]
      if (
        w < 20 ||
        Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > w ||
        Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > w
      )
        continue
      inside++
      if (!seen[k / 7]) missed++
    }
    expect(inside).toBeGreaterThan(100)
    expect(missed).toBe(0)
  }
})

test('the wider survey reuses space for the skyline and keeps its middle square', () => {
  const cols = 567
  const heights = new Int16Array(cols * cols).fill(120)
  const wood = new Uint8Array(cols * cols)
  const first = Math.floor((cols - 256) / 2)
  wood[cols * first + first] = 241
  wood[cols * (first + 255) + first + 255] = 17
  const map = { ...tiny, far: { ...tiny.far, cols, heights, wood } }
  const { relief, side } = country(map)
  expect(side).toBe(256)
  expect(relief.byteLength).toBe(256 * 1024)
  expect(relief[2]).toBe(241)
  expect(relief.at(-2)).toBe(17)
})

test('the cover carries the survey and the asphalt in map order', () => {
  const r = { ...tiny, roads: [{ p: [-4, 10, 4, 10], wide: 2, clear: 0.5 }] }
  let cells = 0
  textures(r, (row, n, slope, cover) => {
    cells += r.cols * n
    expect(slope.every(Number.isFinite)).toBe(true)
    for (let i = 0; i < cover.length / 4; i++) {
      const o = row * r.cols + i
      expect(Array.from(cover.subarray(i * 4, i * 4 + 4))).toEqual([
        r.groom[o],
        r.sun[o],
        r.sky[o],
        o < r.cols ? 127 : 0,
      ])
    }
  })
  expect(cells).toBe(r.heights.length)
})

test('only the nearest visible name can take a place on the screen', () => {
  const work = new Workspace(),
    at = work.reserve(1024)
  const metadata = new Float64Array(work.buffer, at, 11)
  metadata.set([5, 4, 2, -4, 10])
  const h = new Uint16Array(work.buffer, at + 88, 20)
  h.fill(0)
  const view = new Float64Array(work.buffer, at + 128, 22)
  view[15] = 1
  view[17] = 10
  view[18] = 10
  const rows = new Float64Array(work.buffer, at + 320, 14)
  const check = () => {
    rows.set([0, 0, 0, 0, 0, 5, 20, 0, 0, 0, 0, 0, 2, 20])
    work.e.jp_names(at, h.byteOffset, h.length, view.byteOffset, view.length, 390, 699, rows.byteOffset, rows.length)
    return [rows[2], rows[9]]
  }
  expect(check()).toEqual([0, 1])
  h.fill(2000)
  expect(check()).toEqual([0, 0])
})
