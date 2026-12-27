// Turns the survey data of Rusutsu's three mountains into the map the game rides: public/resorts/rusutsu.bin.
//   bun tools/resort/map.ts && bun tools/resort/heights.ts && bun tools/resort/canopy.ts && bun tools/resort/horizon.ts
//   bun tools/resort/bake.ts

import { mkdir } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import {
  BIRCH,
  CABIN,
  FIR,
  heightAt,
  PAIR,
  QUAD,
  RIMED,
  writeResort,
  type Building,
  type House,
  type LiftMap,
  type Look,
  type Resort,
  type Shed,
  type Start,
  shadows,
} from '../../src/engine/resort'
import { dice } from '../../tests/ride'
import { DATA, Grid, things, toMap, writePng } from './geo'

const X0 = -3640,
  Z0 = -5260,
  STEP = 2,
  COLS = 2471,
  ROWS = 3131,
  BASE = 342, // The file holds 655 m above this. A valley in the far north-east lies up to 5 m lower, and is flat here.
  PAD = 40 // metres of survey kept around the map, so that nothing is made up at its edge

interface Tree {
  x: number
  z: number
  tall: number
  kind: number
}
interface Point {
  x: number
  z: number
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ramp = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1)
  return t * t * (3 - 2 * t)
}

const survey = await Grid.load('rusutsu-1m'),
  crowns = await Grid.load('canopy-1m'),
  all = await things()

// ── One-metre layers with room around the map ────────────────────────────────

const W = (COLS - 1) * STEP + 2 * PAD + 1,
  H = (ROWS - 1) * STEP + 2 * PAD + 1
const layer = (f: (x: number, z: number) => number) => {
  const v = new Float32Array(W * H)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) v[j * W + i] = f(X0 - PAD + i, Z0 - PAD + j)
  return v
}
const spot = (v: Float32Array, x: number, z: number) => v[(Math.round(z) - Z0 + PAD) * W + Math.round(x) - X0 + PAD]
const bare = layer((x, z) => survey.at(x, z)),
  wood = layer((x, z) => crowns.at(x, z))

function blur(v: Float32Array, sigma: number) {
  const r = Math.ceil(sigma * 3),
    k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma))),
    sum = k.reduce((a, b) => a + b)
  const pass = (from: Float32Array, dx: number, dz: number) => {
    const out = new Float32Array(W * H)
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        let s = 0
        for (let q = -r; q <= r; q++) {
          const a = Math.min(Math.max(i + q * dx, 0), W - 1),
            b = Math.min(Math.max(j + q * dz, 0), H - 1)
          s += from[b * W + a] * k[q + r]
        }
        out[j * W + i] = s / sum
      }
    }
    return out
  }
  return pass(pass(v, 1, 0), 0, 1)
}

/** Metres to the nearest point where `is` holds, near enough. */
function away(is: (i: number) => boolean) {
  const d = Float32Array.from({ length: W * H }, (_, i) => (is(i) ? 0 : 1e6))
  const near = (o: number, p: number, by: number) => {
    if (d[p] + by < d[o]) d[o] = d[p] + by
  }
  for (let j = 1; j < H; j++) {
    for (let i = 1; i < W - 1; i++) {
      const o = j * W + i
      near(o, o - 1, 1)
      near(o, o - W, 1)
      near(o, o - W - 1, Math.SQRT2)
      near(o, o - W + 1, Math.SQRT2)
    }
  }
  for (let j = H - 2; j >= 0; j--) {
    for (let i = W - 2; i > 0; i--) {
      const o = j * W + i
      near(o, o + 1, 1)
      near(o, o + W, 1)
      near(o, o + W + 1, Math.SQRT2)
      near(o, o + W - 1, Math.SQRT2)
    }
  }
  return d
}

// ── Houses and roads ─────────────────────────────────────────────────────────

const inside = (p: Point[], x: number, z: number) => {
  let is = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if (p[i].z > z !== p[j].z > z && x < ((p[j].x - p[i].x) * (z - p[i].z)) / (p[j].z - p[i].z) + p[i].x) is = !is
  return is
}
const sizeOf = (p: Point[]) =>
  Math.abs(p.reduce((sum, a, i) => sum + a.x * p[(i + 1) % p.length].z - p[(i + 1) % p.length].x * a.z, 0) / 2)
const onMap = (p: Point) =>
  p.x > X0 + 10 && p.z > Z0 + 10 && p.x < X0 + (COLS - 1) * STEP - 10 && p.z < Z0 + (ROWS - 1) * STEP - 10

/** The Westin tower is not on OpenStreetMap. On the survey agency's aerial photo it has three wings, 32 m long and 16 m
 *  wide, around a middle at the point given here. */
const wings = [46, 158, 267].map((deg) => {
  const a = (deg * Math.PI) / 180
  return { on: { x: Math.sin(a), z: -Math.cos(a) }, right: { x: Math.cos(a), z: Math.sin(a) } }
})
const MIDDLE = { x: -2017, z: -3966 }
const tower = wings.flatMap(({ on, right }, i) => {
  const next = wings[(i + 1) % 3],
    out = (far: number, aside: number) => ({
      x: MIDDLE.x + on.x * far + right.x * aside,
      z: MIDDLE.z + on.z * far + right.z * aside,
    })
  // Where the right side of this wing meets the left side of the next one.
  const cross = on.x * next.on.z - on.z * next.on.x,
    ox = -8 * (next.right.x + right.x),
    oz = -8 * (next.right.z + right.z),
    t = (ox * next.on.z - oz * next.on.x) / cross
  return [out(32, -8), out(32, 8), out(t, 8)]
})
/** The low building beside it, from the same photo. */
const lobby = [
  [685, 232],
  [735, 265],
  [728, 292],
  [865, 320],
  [855, 405],
  [770, 395],
  [665, 360],
  [622, 320],
].map(([i, j]) => ({ x: -2360 + i * 0.35, z: -4100 + j * 0.35 }))

const outlines = all
  .filter((t) => t.tags?.building && t.geometry)
  .map((t) => ({ t, p: t.geometry!.map(toMap).slice(0, -1) }))
const ends = all
  .filter((t) => /^(chair_lift|gondola)$/.test(t.tags?.aerialway ?? '') && t.geometry)
  .flatMap((t) => [t.geometry![0], t.geometry![t.geometry!.length - 1]].map(toMap))
const houses: House[] = [
  { look: 'tower' as const, high: 79, p: tower },
  { look: 'plain' as const, high: 10, p: lobby },
  ...outlines
    // Stations and the huts beside them are drawn with their lifts, and people ride through them.
    .filter(({ p }) => !ends.some((e) => inside(p, e.x, e.z) || p.some((q) => Math.hypot(q.x - e.x, q.z - e.z) < 26)))
    .filter(({ p }) => p.every(onMap) && sizeOf(p) > 40)
    .map(({ t, p }) => {
      const size = sizeOf(p)
      if (t.tags?.tourism === 'hotel' && size > 2000) return { look: 'hotel' as const, high: 17, p }
      return size > 500
        ? { look: 'plain' as const, high: size > 1000 ? 12 : 8, p }
        : { look: 'lodge' as const, high: Number(t.tags?.['building:levels'] ?? 1.6) * 3, p }
    }),
].map(({ look, high, p }) => ({
  look,
  high,
  // The snow lies about 2 m deep around it, and the floor is at the lowest corner.
  floor: Math.min(...p.map((q) => survey.at(q.x, q.z))) + 1 - BASE,
  p: p.flatMap((q) => [q.x, q.z].map((v) => Math.round(v * 10) / 10)),
}))
/** 1 in a house and 3 m around it, where no tree stands. */
const built = new Uint8Array(W * H)
for (const { p } of houses) {
  const ring = Array.from({ length: p.length / 2 }, (_, i) => ({ x: p[i * 2], z: p[i * 2 + 1] })),
    xs = ring.map((q) => q.x),
    zs = ring.map((q) => q.z)
  for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++)
      if (inside(ring, x, z))
        for (let b = -3; b <= 3; b++)
          built.fill(1, (z + b - Z0 + PAD) * W + x - X0 + PAD - 3, (z + b - Z0 + PAD) * W + x - X0 + PAD + 4)
}

/** Metres wide, and how much asphalt the ploughs leave in sight. */
const ROADS: Record<string, [number, number]> = {
  trunk: [11, 0.85],
  tertiary: [6.5, 0.45],
  residential: [5.5, 0.3],
}
const roads = all
  .filter((t) => t.geometry && ROADS[t.tags?.highway ?? ''])
  .map((t) => ({ way: ROADS[t.tags!.highway], p: t.geometry!.map(toMap) }))
  .filter(({ p }) => p.some(onMap))
  .map(({ way: [wide, clear], p }) => ({ wide, clear, p: p.flatMap((q) => [Math.round(q.x), Math.round(q.z)]) }))

// ── Pistes ───────────────────────────────────────────────────────────────────

const named = (name: string) => {
  const t = all.find((q) => q.tags?.['name:en'] === name)
  if (!t?.geometry) throw new Error(`no ${name} on the map`)
  return t.geometry.map(toMap)
}
const lines = all
  .filter((t) => t.tags?.['piste:type'] && t.geometry && t.tags['piste:difficulty'] !== undefined)
  .map((t) => ({ wild: t.tags?.['piste:grooming'] === 'backcountry', p: t.geometry!.map(toMap) }))

/** How far a point is from the nearest groomed piste, less than 0 on its left going down. */
const REACH = 60
const across = new Float32Array(W * H).fill(1e6)
for (const { wild, p } of lines) {
  if (wild) continue
  const down = survey.at(p[0].x, p[0].z) >= survey.at(p[p.length - 1].x, p[p.length - 1].z) ? p : p.toReversed()
  for (let n = 1; n < down.length; n++) {
    const a = down[n - 1],
      b = down[n],
      dx = b.x - a.x,
      dz = b.z - a.z,
      l2 = dx * dx + dz * dz
    const i0 = Math.max(Math.floor(Math.min(a.x, b.x) - REACH) - X0 + PAD, 0),
      i1 = Math.min(Math.ceil(Math.max(a.x, b.x) + REACH) - X0 + PAD, W - 1),
      j0 = Math.max(Math.floor(Math.min(a.z, b.z) - REACH) - Z0 + PAD, 0),
      j1 = Math.min(Math.ceil(Math.max(a.z, b.z) + REACH) - Z0 + PAD, H - 1)
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const x = i + X0 - PAD - a.x,
          z = j + Z0 - PAD - a.z,
          t = Math.min(Math.max((x * dx + z * dz) / l2, 0), 1),
          d = Math.hypot(x - dx * t, z - dz * t)
        if (d < Math.abs(across[j * W + i])) across[j * W + i] = dx * z - dz * x > 0 ? d : -d
      }
    }
  }
}
const treeless = away((i) => wood[i] >= 3)
/** 1 where the machines go: the cleared ground beside the line, up to 3 m from the trees. */
const pressed = across.map((d, i) => ramp(3, 7, treeless[i]) * ramp(52, 44, Math.abs(d)))

// ── Snow ─────────────────────────────────────────────────────────────────────

const soft = blur(bare, 2.5),
  flat = blur(bare, 4)
/** Two metres and more of it by February, deeper towards the top. A groomer packs its share down. */
const depth = (y: number, p: number) => mix(1.9, 2.5, ramp(570, 990, y)) * (1 - 0.12 * p)
const snow = bare.map((_, i) => {
  const y = mix(soft[i], flat[i], pressed[i])
  return y + depth(y, pressed[i])
})

// ── Lifts ────────────────────────────────────────────────────────────────────

const GAP = 6,
  CLEAR = 7.5, // the cable over the snow, so that a chair passes over people's heads
  LOAD = 215, // newtons a metre: the cable with its chairs
  PULL = 150_000 // newtons along it

/** How each lift runs and looks. Lengths, speeds and people an hour are from Japanese Wikipedia, and the looks are from
 *  videos of each lift, see docs/resorts/rusutsu.md. */
interface Plan extends Pick<LiftMap, 'name' | 'seat' | 'full' | 'creep' | 'stay' | 'every' | 'look'> {
  osm: string
  real: number // metres of cable
  ends: [Building, Building]
  signs: [string, string]
  /** What the way back is called, on a lift that people ride in both directions. */
  back?: string
  /** Where people go from the bottom and the top of such a lift, when that is not the nearest piste. */
  toward?: [Point, Point]
}
const quad = { seat: QUAD, full: 4, creep: 1, stay: 22, every: 6 },
  navy: Look = { post: 'navy', hood: 'cream', gear: 'yellow' }
const pair = {
  seat: PAIR,
  stay: 5,
  every: 6,
  look: { post: 'brown', hood: 'none', gear: 'brown' },
  ends: ['bare', 'bare'],
  signs: ['', ''],
} satisfies Partial<Plan>
const LIFTS: Plan[] = [
  {
    ...quad,
    osm: 'Isola No1 Quad',
    name: 'No.1 Quad',
    real: 1732,
    look: navy,
    ends: ['hall', 'hall'],
    signs: ['', ''],
  },
  {
    ...quad,
    osm: 'Isola No2 Quad',
    name: 'No.2 Quad',
    real: 1421,
    look: navy,
    ends: ['hall', 'hall'],
    signs: ['', ''],
  },
  {
    ...quad,
    osm: 'Isola No3 Quad',
    name: 'No.3 Quad',
    real: 1660,
    look: { post: 'brown', hood: 'white', gear: 'blue' },
    ends: ['hall', 'hall'],
    signs: ['ISOLA No.3 QUAD BASE STATION', ''],
  },
  {
    ...quad,
    full: 5,
    osm: 'Isola No4 Quad',
    name: 'No.4 Quad',
    real: 1140,
    look: { post: 'brown', hood: 'cream', gear: 'blue' },
    ends: ['dome', 'stilts'],
    signs: ['No.4 QUAD BASE STATION', ''],
  },
  {
    // Its chairs are bolted to the rope, so they never slow down.
    seat: PAIR,
    full: 2.3,
    creep: 2.3,
    stay: 5,
    every: 7,
    osm: 'Isola No5 Pair Lift',
    name: 'No.5 Pair',
    real: 498,
    look: { post: 'brown', hood: 'none', gear: 'blue' },
    ends: ['roof', 'roof'],
    signs: ['', ''],
  },
  {
    // It may go at 5 m/s, but a rider timed 12 min 30 s, which is this.
    seat: CABIN,
    full: 4.15,
    creep: 0.6,
    stay: 35,
    every: 12,
    osm: 'Isola Gondola',
    name: 'Isola Gondola',
    real: 2858,
    look: { post: 'green', hood: 'white', gear: 'yellow' },
    ends: ['gable', 'hall'],
    signs: ['Mt. ISOLA BASE STATION', ''],
  },
  {
    // Timed at 8 min 40 s.
    seat: CABIN,
    full: 4.54,
    creep: 0.6,
    stay: 35,
    every: 12,
    osm: 'East Gondola No.2',
    name: 'East Gondola 2',
    real: 2071,
    look: { post: 'green', hood: 'white', gear: 'yellow' },
    ends: ['gable', 'hall'],
    signs: ['', ''],
  },
  {
    ...quad,
    osm: 'East Quad',
    name: 'East Quad',
    real: 1381,
    look: { post: 'brown', hood: 'none', gear: 'yellow' },
    ends: ['bare', 'bare'],
    signs: ['', ''],
  },
  { ...pair, full: 1.6, creep: 1.6, osm: 'East No1 Pair Lift', name: 'East No.1 Pair', real: 721 },
  { ...pair, full: 2.3, creep: 2.3, osm: 'East No2 Pair Lift', name: 'East No.2 Pair', real: 810 },
  { ...pair, full: 1.8, creep: 1.8, osm: 'Across No1 Pair Lift', name: 'Across No.1 Pair', real: 149 },
  { ...pair, full: 1.8, creep: 1.8, osm: 'Across No2 Pair Lift', name: 'Across No.2 Pair', real: 513 },
  {
    // Timed at 6 min 30 s. It crosses Route 230, and people ride it both ways.
    seat: CABIN,
    full: 5,
    creep: 0.6,
    stay: 35,
    every: 12,
    osm: 'East Gondola No.1',
    name: 'Gondola 1 to East',
    back: 'Gondola 1 to West',
    toward: [
      { x: -2493, z: -4136 },
      { x: -1525, z: -2775 },
    ],
    real: 1654,
    look: { post: 'green', hood: 'none', gear: 'yellow' },
    ends: ['hall', 'none'],
    signs: ['', ''],
  },
  {
    seat: PAIR,
    full: 4,
    creep: 1,
    stay: 20,
    every: 7,
    osm: 'Tower Pair Lift',
    name: 'Tower Pair to East',
    back: 'Tower Pair to the Westin',
    toward: [
      { x: -2100, z: -3950 },
      { x: -1537, z: -2759 },
    ],
    real: 1183,
    look: { post: 'green', hood: 'cream', gear: 'brown' },
    ends: ['roof', 'roof'],
    signs: ['', ''],
  },
  {
    seat: CABIN,
    full: 4,
    creep: 0.6,
    stay: 30,
    every: 12,
    osm: 'West Gondola',
    name: 'West Gondola',
    real: 1104,
    look: { post: 'green', hood: 'none', gear: 'brown' },
    ends: ['hall', 'hall'],
    signs: ['', ''],
  },
  {
    ...quad,
    osm: 'West No.1 Quad',
    name: 'West No.1 Quad',
    real: 619,
    look: { post: 'grey', hood: 'none', gear: 'brown' },
    ends: ['bare', 'deck'],
    signs: ['', ''],
  },
  {
    ...quad,
    osm: 'West No.2 Quad',
    name: 'West No.2 Quad',
    real: 924,
    look: { post: 'grey', hood: 'cream', gear: 'brown' },
    ends: ['bare', 'hall'],
    signs: ['', ''],
  },
  {
    ...pair,
    full: 2.3,
    creep: 2.3,
    every: 7,
    osm: 'West Tiger Pair Lift',
    name: 'West Tiger Pair',
    real: 512,
    look: { post: 'grey', hood: 'none', gear: 'brown' },
  },
]
// The module's clock starts again every 84 seconds, and that has to fall between two chairs.
for (const l of LIFTS) if (84 % l.every) throw new Error(`${l.name}: 84 s is not a whole number of chairs`)
const pylons = all.filter((t) => t.tags?.aerialway === 'pylon').map((t) => toMap({ lat: t.lat!, lon: t.lon! })),
  buildings = outlines.map(({ p }) => p)

/** Which way the nearest groomed piste runs, a little way down from a point. */
function downFrom(at: Point) {
  let best = { d: Infinity, dir: 0 }
  for (const { wild, p } of lines) {
    if (wild) continue
    const down = survey.at(p[0].x, p[0].z) >= survey.at(p[p.length - 1].x, p[p.length - 1].z) ? p : p.toReversed()
    for (let n = 0; n < down.length - 1; n++) {
      const d = Math.hypot(down[n].x - at.x, down[n].z - at.z)
      if (d >= best.d) continue
      const to = down.slice(n + 1).find((q) => Math.hypot(q.x - at.x, q.z - at.z) > 45) ?? down[down.length - 1]
      best = { d, dir: Math.atan2(to.x - at.x, at.z - to.z) }
    }
  }
  return best.dir
}

const rigs = LIFTS.map(({ osm, real, ends: kinds, signs, back, toward, ...how }) => {
  const mapped = named(osm),
    ends = [mapped[0], mapped[mapped.length - 1]].toSorted((a, b) => survey.at(a.x, a.z) - survey.at(b.x, b.z)),
    [first, last] = ends,
    long = Math.hypot(last.x - first.x, last.z - first.z),
    ux = (last.x - first.x) / long,
    uz = (last.z - first.z) / long,
    rise = survey.at(last.x, last.z) - survey.at(first.x, first.z)
  // OpenStreetMap's lines stop short of the wheels inside the stations, so the cable goes on to its real length.
  // The published length has the sag of the cable in it, which is under a hundredth.
  const more = Math.max(real * 0.993 - Math.hypot(long, rise), 0),
    FROM = -more * 0.55,
    TO = long + more * 0.45
  const along = (s: number): Point => ({ x: first.x + ux * s, z: first.z + uz * s })
  /** Metres along the lift, and to the right of it. */
  const beside = (p: Point) => ({
    s: (p.x - first.x) * ux + (p.z - first.z) * uz,
    off: -(p.x - first.x) * uz + (p.z - first.z) * ux,
  })
  const posts = pylons
    .map(beside)
    .filter((p) => Math.abs(p.off) < 4 && p.s > 5 && p.s < long)
    .toSorted((a, b) => a.s - b.s)
    .map((p) => {
      const q = along(p.s),
        ground = spot(snow, q.x, q.z)
      return { x: q.x, z: q.z, s: p.s, ground, top: ground + 9 }
    })
  const hang = how.seat === CABIN ? 3.3 : 4.2, // the cable over the floor of a station
    floors = [FROM, TO].map((s) => spot(snow, along(s).x, along(s).z))
  const held = [
    { s: FROM - 0.01, top: floors[0] + hang },
    { s: 0, top: floors[0] + hang },
    ...posts,
    { s: long - 2, top: floors[1] + hang },
    { s: TO + 0.01, top: floors[1] + hang },
  ].toSorted((a, b) => a.s - b.s)
  /** Height of the cable: straight between its supports, less the sag of its own weight. */
  const cable = (s: number) => {
    let n = 1
    while (n < held.length - 1 && held[n].s < s) n++
    const a = held[n - 1],
      b = held[n],
      t = (s - a.s) / (b.s - a.s)
    return mix(a.top, b.top, t) - (LOAD * (s - a.s) * (b.s - s)) / (2 * PULL)
  }
  // Where the ground climbs inside a station, the cable there goes up with it.
  for (const [k, from] of [FROM, TO - 20].entries()) {
    const low = Math.max(
        ...Array.from({ length: 21 }, (_, i) => spot(snow, along(from + i).x, along(from + i).z) - cable(from + i)),
      ),
      up = Math.max(low + hang - 0.3, 0)
    for (const h of k ? held.slice(-2) : held.slice(0, 2)) h.top += up
  }
  // Raise whichever towers stand beside a stretch that hangs too low.
  for (let round = 0; round < 400; round++) {
    let low = 0,
      at = 0
    for (let s = 60; s < long - 45; s += 2) {
      const q = along(s),
        miss = CLEAR - (cable(s) - spot(snow, q.x, q.z))
      if (miss > low) [low, at] = [miss, s]
    }
    if (low < 0.05) break
    const near = posts.toSorted((a, b) => Math.abs(a.s - at) - Math.abs(b.s - at))
    near[0].top += low * 0.6
    near[1].top += low * 0.3
  }
  const count = Math.floor((TO - FROM) / GAP) + 1,
    line = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const s = FROM + ((TO - FROM) * i) / (count - 1),
      q = along(s)
    line.set([q.x, cable(s) - BASE, q.z], i * 3)
  }
  /** A station, squared up with the lift. OpenStreetMap has the outlines of most of them. */
  const station = (top: 0 | 1): Shed => {
    const end = ends[top],
      kind = kinds[top],
      around = buildings
        .map((p) => ({ p: p.map(beside), away: Math.min(...p.map((q) => Math.hypot(q.x - end.x, q.z - end.z))) }))
        .toSorted((q, r) => q.away - r.away)[0],
      known = around.away < 26 && (kind === 'hall' || kind === 'gable')
    // Without an outline the wheels are at one end, and the rest covers the chairs that come in.
    const least = kind === 'dome' ? 20 : kind === 'stilts' ? 18 : kind === 'hall' ? 24 : 12,
      s = known ? around.p.map((q) => q.s) : top ? [TO + 2 - least, TO + 2] : [FROM - 2, FROM - 2 + least],
      wide = known ? 2 * Math.min(...[Math.min, Math.max].map((f) => Math.abs(f(...around.p.map((q) => q.off))))) : 0
    const from = Math.min(...s),
      to = Math.max(...s),
      middle = along((from + to) / 2)
    return {
      kind,
      sign: signs[top],
      x: middle.x,
      z: middle.z,
      floor: floors[top] - BASE,
      wide: Math.min(Math.max(16, wide), 26),
      long: known ? Math.min(Math.max(to - from, 20), 45) : to - from,
      high: kind === 'gable' ? 17 : top ? 8.5 : 9.5,
    }
  }
  const sheds: [Shed, Shed] = [station(0), station(1)]
  /** How people leave the top, or the bottom on the way back. */
  const exit = (top: 0 | 1) => {
    const out = (m: number) => along(top ? TO + m : FROM - m),
      end = out(0),
      ahead = top ? Math.atan2(ux, -uz) : Math.atan2(-ux, uz),
      to = toward?.[top],
      leave = to ? Math.atan2(to.x - end.x, end.z - to.z) : downFrom(end)
    const shed = sheds[top],
      far = (shed.x - end.x) * Math.sin(ahead) - (shed.z - end.z) * Math.cos(ahead) + shed.long / 2,
      steps = Math.ceil((Math.max(far, 9) + 12) / 3)
    // The steepest four metres on the way out, to just past the building. Nobody can skate up more than about 11 degrees.
    const climb = Math.max(
      ...Array.from({ length: steps }, (_, i) => {
        const m = i * 3 - 6,
          [a, b] = [out(m), out(m + 4)]
        return (spot(snow, b.x, b.z) - spot(snow, a.x, a.z)) / 4
      }),
    )
    return { leave, door: climb > 0.19 ? Math.sign(Math.sin(leave - ahead)) : 0 }
  }
  const map: LiftMap = {
    ...how,
    line,
    gap: (TO - FROM) / (count - 1),
    gauge: 5.2,
    towers: posts.map((p) => ({ x: p.x, z: p.z, ground: p.ground - BASE, top: p.top - BASE })),
    sheds,
    ...exit(1),
    way: back ? 'both' : 'up',
  }
  const clear = Math.min(
    ...Array.from(
      { length: Math.floor(long - 120) },
      (_, i) => cable(i + 65) - 3.5 - spot(snow, along(i + 65).x, along(i + 65).z),
    ),
  )
  console.log(
    `${how.name}: cable ${Math.hypot(TO - FROM, rise).toFixed(0)} m of ${real}, ${posts.length} towers up to ${Math.max(...posts.map((p) => p.top - p.ground)).toFixed(0)} m, seats clear the snow by ${clear.toFixed(1)}, stations ${map.sheds.map((q) => `${q.kind} ${q.long.toFixed(0)} by ${q.wide.toFixed(0)}`).join(' and ')}, off ${['on the left', 'straight on', 'on the right'][map.door + 1]}`,
  )
  // The way back runs on the other side of the same cable.
  const returns: LiftMap | null = back
    ? {
        ...map,
        name: back,
        line: Float32Array.from(line, (_, i) => line[(count - 1 - Math.floor(i / 3)) * 3 + (i % 3)]),
        sheds: [map.sheds[1], map.sheds[0]],
        ...exit(0),
        way: 'back',
      }
    : null
  return { map, returns, posts, along, beside, FROM, TO, long }
})
/** Every lift, with each way back right after its own. */
const lifts = rigs.flatMap(({ map, returns }) => (returns ? [map, returns] : [map]))

// ── Trees ────────────────────────────────────────────────────────────────────

const forest = (
  (await Bun.file(`${DATA}forest.geojson`).json()) as {
    features: {
      properties: Record<string, string>
      geometry: { type: string; coordinates: number[][][] | number[][][][] }
    }[]
  }
).features.map((f) => ({
  name: f.properties['凡例名'],
  shapes: ((f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][]).map(
    (rings) => rings.map((r) => r.map(([lon, lat]) => toMap({ lat, lon }))),
  ),
}))
const holds = (rings: Point[][], x: number, z: number) => {
  let is = false
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if (r[i].z > z !== r[j].z > z && x < ((r[j].x - r[i].x) * (z - r[i].z)) / (r[j].z - r[i].z) + r[i].x) is = !is
    }
  }
  return is
}
const patches = forest.flatMap((f) =>
  f.shapes.map((rings) => {
    const xs = rings[0].map((q) => q.x),
      zs = rings[0].map((q) => q.z)
    return { name: f.name, rings, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] }
  }),
)
const kindAt = (x: number, z: number) =>
  patches.find(({ rings, box }) => x >= box[0] && z >= box[1] && x <= box[2] && z <= box[3] && holds(rings, x, z))
    ?.name ?? ''

const roll = dice(20261227),
  trees: Tree[] = []
{
  // Buckets of 8 m, to ask for neighbours.
  const bins = new Map<number, Tree[]>(),
    bin = (x: number, z: number) => Math.floor((x - X0) / 8) + 1000 * Math.floor((z - Z0) / 8)
  const free = (x: number, z: number, r: number) => {
    for (let b = -1; b <= 1; b++)
      for (let a = -1; a <= 1; a++)
        for (const t of bins.get(bin(x, z) + a + 1000 * b) ?? []) if (Math.hypot(t.x - x, t.z - z) < r) return false
    return true
  }
  const towers = rigs.flatMap((r) => [...r.posts, r.along(r.FROM), r.along(0), r.along(r.long), r.along(r.TO)])
  const add = (x: number, z: number, tall: number, room: number) => {
    if (x < X0 + 4 || z < Z0 + 4 || x > X0 + (COLS - 3) * STEP || z > Z0 + (ROWS - 3) * STEP) return
    if (spot(pressed, x, z) > 0.02 || built[(Math.round(z) - Z0 + PAD) * W + Math.round(x) - X0 + PAD]) return
    if (!free(x, z, room)) return
    // A lift has a lane of its own through the forest: 3.8 m to the outside of a chair, and then room for the crown,
    // which reaches 0.35 of the height of a birch.
    const lane = Math.max(6.5, 4.4 + tall * 0.35)
    if (towers.some((p) => Math.abs(p.x - x) < 7 && Math.hypot(p.x - x, p.z - z) < 7)) return
    for (const r of rigs) {
      const { s, off } = r.beside({ x, z })
      if (Math.abs(off) < lane && s > r.FROM && s < r.TO) return
    }
    const y = spot(bare, x, z),
      name = kindAt(x, z)
    const firs = /トドマツ植林/.test(name)
      ? 0.95
      : /トドマツ/.test(name)
        ? 0.5
        : y < 650
          ? x < -2400 // hardly any in the videos of West Mountain
            ? 0.06
            : 0.22
          : y < 800
            ? 0.085
            : 0.01
    const kind = roll() < firs ? FIR : roll() < ramp(800, 900, y) ? RIMED : BIRCH
    const t = { x, z, tall, kind }
    trees.push(t)
    const b = bin(x, z)
    bins.set(b, [...(bins.get(b) ?? []), t])
  }
  // First a tree on every peak of the canopy, the tallest first.
  const smooth = blur(wood, 0.8),
    peaks: Tree[] = []
  for (let j = 3; j < H - 3; j++) {
    for (let i = 3; i < W - 3; i++) {
      const o = j * W + i,
        h = smooth[o]
      if (h < 2.5) continue
      let top = true
      for (let b = -2; b <= 2 && top; b++) for (let a = -2; a <= 2; a++) if (smooth[o + b * W + a] > h) top = false
      if (top) peaks.push({ x: i + X0 - PAD, z: j + Z0 - PAD, tall: Math.max(wood[o], 3), kind: BIRCH })
    }
  }
  for (const p of peaks.toSorted((a, b) => b.tall - a.tall)) add(p.x, p.z, p.tall, 2.5)
  const seen = trees.length
  // The canopy map runs crowns that touch together, so fill in between. How far apart trees stand is a guess, for
  // somebody who has ridden there to judge: 4.5 m where they are small and 7 m where they are tall.
  for (let n = 0; n < ((COLS - 1) * (ROWS - 1) * STEP * STEP) / 10; n++) {
    const x = X0 + roll() * (COLS - 1) * STEP,
      z = Z0 + roll() * (ROWS - 1) * STEP,
      h = spot(wood, x, z)
    if (h > 3.5) add(x, z, h * mix(0.75, 1.05, roll()), 3.5 + 0.2 * h)
  }
  console.log(`trees: ${seen} on peaks of the canopy, ${trees.length} in all`)
}

// ── Light ────────────────────────────────────────────────────────────────────

// Half past ten on a February morning: the sun 27 degrees up in the south-south-east.
const bearing = (152 * Math.PI) / 180,
  up = (27 * Math.PI) / 180
const light: Resort['light'] = [Math.sin(bearing) * Math.cos(up), Math.sin(up), -Math.cos(bearing) * Math.cos(up)]
// The mountain shades itself. The page works out the shadows of the trees, see `shadows` in src/engine/resort.ts.
const lit = layer(() => 1)
for (let j = 0; j < H; j++) {
  for (let i = 0; i < W; i++) {
    const o = j * W + i
    for (let s = 6; s < 420; s += s < 60 ? 4 : 12) {
      const a = Math.round(i + (light[0] / Math.cos(up)) * s),
        b = Math.round(j + (light[2] / Math.cos(up)) * s)
      if (a < 0 || b < 0 || a >= W || b >= H) break
      const over = snow[b * W + a] - snow[o] - s * Math.tan(up)
      if (over > 0) {
        lit[o] = Math.min(lit[o], 1 - ramp(0, 1.5, over))
        if (lit[o] === 0) break
      }
    }
  }
}
const shade = blur(lit, 0.7),
  cover = blur(
    wood.map((h, i) => (built[i] ? 0 : ramp(3, 8, h))),
    5,
  )

// ── Put it together ──────────────────────────────────────────────────────────

const grid = (f: (o: number) => number) => {
  const v = new Float32Array(COLS * ROWS)
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) v[j * COLS + i] = f((j * STEP + PAD) * W + i * STEP + PAD)
  return v
}
for (const y of snow) if (y < BASE - 6 || y > BASE + 655) throw new Error(`${y} m does not fit in the map`)
/** Metres to the nearest piste or lift. */
const ridden = new Uint8Array(W * H)
const mark = (a: Point, b: Point) => {
  const l = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))
  for (let m = 0; m <= l; m++) {
    const i = Math.round(mix(a.x, b.x, m / (l || 1))) - X0 + PAD,
      j = Math.round(mix(a.z, b.z, m / (l || 1))) - Z0 + PAD
    if (i >= 0 && j >= 0 && i < W && j < H) ridden[j * W + i] = 1
  }
}
for (const { p } of lines) for (let i = 1; i < p.length; i++) mark(p[i - 1], p[i])
for (const r of rigs) mark(r.along(r.FROM), r.along(r.TO))
const remote = away((i) => ridden[i] === 1)
/** The snow in centimetres. Far from every piste and lift only every other point is measured, and the ones between them
 *  lie halfway. Those pack to almost nothing, because `squeeze` guesses them. */
const FINE = 260
const cm = (y: number) => Math.max((y - BASE) * 100, 0)
const ground = (() => {
  const calm = blur(snow, 2),
    fine = grid((o) => cm(mix(snow[o], calm[o], ramp(FINE - 60, FINE, remote[o])))),
    lone = grid((o) => remote[o]),
    out = Uint16Array.from(fine, (y, o) => (lone[o] > FINE ? Math.round(y / 4) * 4 : Math.round(y)))
  for (let j = 0; j < ROWS - 1; j++) {
    for (let i = 0; i < COLS - 1; i++) {
      const o = j * COLS + i,
        a = i % 2,
        b = (j % 2) * COLS
      if (lone[o] <= FINE || (!a && !b)) continue
      out[o] = Math.round((out[o - a - b] + out[o + a - b] + out[o - a + b] + out[o + a + b]) / 4)
    }
  }
  return out
})()
const byte = (v: Float32Array) => Uint8Array.from(v, (x) => Math.round(Math.min(Math.max(x, 0), 1) * 255))
const land = await Grid.load('horizon-60m'),
  farCols = Math.floor((land.cols - 1) / 2) + 1
/** The top of a piste, far enough down it to be clear of the stations and towers there. */
const topOf = (line: Point[]): Start => {
  const down = survey.at(line[0].x, line[0].z) >= survey.at(line[line.length - 1].x, line[line.length - 1].z),
    p = down ? line : line.toReversed()
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i],
      l = Math.hypot(b.x - a.x, b.z - a.z)
    for (let m = 0; m < l; m++) {
      const x = a.x + ((b.x - a.x) * m) / l,
        z = a.z + ((b.z - a.z) * m) / l
      const clear = lifts.every(
        ({ sheds, towers }) =>
          sheds.every((q) => Math.hypot(x - q.x, z - q.z) > Math.hypot(q.wide, q.long) / 2 + 8) &&
          towers.every((q) => Math.hypot(x - q.x, z - q.z) > 3),
      )
      if (clear) return { x, z, dir: Math.atan2(b.x - a.x, a.z - b.z) }
    }
  }
  return { ...p[0], dir: Math.atan2(p[1].x - p[0].x, p[0].z - p[1].z) }
}
/** Where people wait for a lift. BOARD_M in game/lift.blood is as far from the end of the cable. */
const queue = ({ line, gauge }: LiftMap): Start => {
  const n = line.length,
    dir = Math.atan2(line[n - 3] - line[0], line[2] - line[n - 1])
  return {
    x: line[0] + Math.sin(dir) * 12 + Math.cos(dir) * (gauge / 2),
    z: line[2] - Math.cos(dir) * 12 + Math.sin(dir) * (gauge / 2),
    dir,
  }
}
/** The pistes that lie on the map, and the lifts. Each name stands halfway along the longest line that has it. */
const measured = all
  .filter((t) => t.tags?.['piste:type'] && t.tags['name:en'] && t.geometry)
  .map((t) => ({ text: t.tags!['name:en'].replace('-', ' '), p: t.geometry!.map(toMap) }))
  .filter(({ p }) =>
    p.every((q) => q.x > X0 && q.z > Z0 && q.x < X0 + (COLS - 1) * STEP && q.z < Z0 + (ROWS - 1) * STEP),
  )
  .map(({ text, p }) => {
    const lengths = p.map((q, i) => (i ? Math.hypot(q.x - p[i - 1].x, q.z - p[i - 1].z) : 0))
    return { text, p, lengths, sum: lengths.reduce((a, b) => a + b, 0) }
  })
  .toSorted((a, b) => b.sum - a.sum)
const names = measured
  .filter((m, i) => measured.findIndex((o) => o.text === m.text) === i)
  .map(({ text, p, lengths, sum }) => {
    let left = sum / 2,
      i = 1
    while (i < p.length - 1 && left > lengths[i]) left -= lengths[i++]
    const k = left / lengths[i]
    return { text, x: mix(p[i - 1].x, p[i].x, k), z: mix(p[i - 1].z, p[i].z, k), lift: false, from: topOf(p) }
  })
for (const l of lifts) {
  // Halfway along, or closer to where it starts when there is another name on the same cable.
  const i = Math.floor((l.line.length / 3) * (l.way === 'up' ? 0.5 : 0.25)) * 3
  names.push({ text: l.name, x: l.line[i], z: l.line[i + 2], lift: true, from: queue(l) })
}
const made: Omit<Resort, 'sun'> = {
  cols: COLS,
  rows: ROWS,
  step: STEP,
  x0: X0,
  z0: Z0,
  base: BASE,
  light,
  heights: ground,
  across: Int16Array.from(
    grid((o) => across[o]),
    (d) => Math.round(Math.min(Math.max(d, -300), 300) * 100),
  ),
  groom: byte(grid((o) => pressed[o])),
  // 16 steps of shadow are enough for the eye, and pack much smaller than 256.
  shade: byte(grid((o) => Math.round(shade[o] * 15) / 15)),
  sky: byte(grid((o) => 1 - 0.5 * cover[o])),
  trees: {
    x: Float32Array.from(trees, (t) => t.x),
    z: Float32Array.from(trees, (t) => t.z),
    tall: Float32Array.from(trees, (t) => t.tall),
    kind: Uint8Array.from(trees, (t) => t.kind),
  },
  lifts,
  names,
  houses,
  roads,
  far: {
    cols: farCols,
    step: land.step * 2,
    x0: land.x0,
    z0: land.z0,
    heights: Int16Array.from({ length: farCols * farCols }, (_, i) =>
      Math.round(land.v[Math.floor(i / farCols) * 2 * land.cols + (i % farCols) * 2]),
    ),
  },
  start: names.find((n) => n.text === 'Heavenly View')!.from,
}
const resort: Resort = { ...made, sun: shadows(made) }

// ── Does it still have the real slopes? ──────────────────────────────────────

const deg = (rise: number, run: number) => (Math.atan2(rise, run) * 180) / Math.PI
const off: Record<'ridden' | 'remote', number[]> = { ridden: [], remote: [] }
while (off.ridden.length < 3000 || off.remote.length < 1000) {
  const x = X0 + 40 + roll() * ((COLS - 1) * STEP - 80),
    z = Z0 + 40 + roll() * ((ROWS - 1) * STEP - 80),
    a = roll() * Math.PI * 2,
    bx = x + Math.cos(a) * 30,
    bz = z + Math.sin(a) * 30
  const real = deg(survey.at(bx, bz) - survey.at(x, z), 30),
    now = deg(heightAt(resort, bx, bz) - heightAt(resort, x, z), 30)
  off[spot(remote, x, z) < FINE - 60 ? 'ridden' : 'remote'].push(Math.abs(real - now))
}
for (const [where, limit] of [
  ['ridden', 1],
  ['remote', 1.5],
] as const) {
  const v = off[where].toSorted((a, b) => a - b),
    share = (k: number) => v[Math.floor((v.length - 1) * k)]
  console.log(
    `inclines over 30 m against the survey, ${where}: half within ${share(0.5).toFixed(2)} deg, 95% within ${share(0.95).toFixed(2)}, most ${share(1).toFixed(1)}`,
  )
  if (share(0.95) > limit) throw new Error('The snow has changed the slopes too much')
}
for (const name of [
  'Heavenly View',
  'Heavenly Ridge A',
  'Heavenly Ridge B',
  'Isola Grand',
  'Steamboat-A',
  'Steamboat-B',
  'Furikozawa',
  'Tiger',
  'Giant',
]) {
  const p = named(name)
  let run = 0,
    steep = 0
  const h: number[] = []
  for (let n = 1; n < p.length; n++) {
    const d = Math.hypot(p[n].x - p[n - 1].x, p[n].z - p[n - 1].z)
    for (let s = 0; s < d; s++) h.push(heightAt(resort, mix(p[n - 1].x, p[n].x, s / d), mix(p[n - 1].z, p[n].z, s / d)))
  }
  for (let n = 1; n < h.length; n++) run += Math.hypot(1, h[n] - h[n - 1])
  for (let n = 30; n < h.length; n++) steep = Math.max(steep, Math.abs(h[n] - h[n - 30]))
  console.log(
    `${name}: ${run.toFixed(0)} m, ${deg(Math.abs(h[0] - h[h.length - 1]), h.length).toFixed(1)} deg on average, ${deg(steep, 30).toFixed(1)} at the steepest`,
  )
}
const out = new URL('../../public/resorts/', import.meta.url).pathname
await mkdir(out, { recursive: true })
const packed = gzipSync(writeResort(resort), { level: 9 })
await Bun.write(`${out}rusutsu.bin`, packed)
console.log(`${out}rusutsu.bin, ${(packed.length / 1e6).toFixed(2)} MB`)

// A picture of it, to look at: sunlit snow, blue where it is pressed, and the trees.
const data = new Uint8Array(COLS * ROWS * 3)
for (let j = 1; j < ROWS - 1; j++) {
  for (let i = 1; i < COLS - 1; i++) {
    const o = j * COLS + i,
      h = resort.heights
    const dx = (h[o + 1] - h[o - 1]) / 400,
      dz = (h[o + COLS] - h[o - COLS]) / 400
    const n = (-dx * light[0] + light[1] - dz * light[2]) / Math.hypot(dx, 1, dz)
    const s = 60 + 190 * Math.max(n, 0) * 1.4 * (resort.sun[o] / 255) + 20 * (resort.sky[o] / 255),
      p = resort.groom[o] / 255
    data.set(
      [s - 40 * p, s - 15 * p, s + 10].map((c) => Math.min(Math.max(c, 0), 255)),
      o * 3,
    )
  }
}
const inks = [
  [20, 90, 40],
  [140, 90, 50],
  [120, 130, 190],
]
for (const t of trees)
  data.set(inks[t.kind], (Math.round((t.z - Z0) / STEP) * COLS + Math.round((t.x - X0) / STEP)) * 3)
for (const p of rigs.flatMap((r) => r.posts))
  data.set([230, 30, 20], (Math.round((p.z - Z0) / STEP) * COLS + Math.round((p.x - X0) / STEP)) * 3)
await Bun.write(`${DATA}baked.png`, writePng({ w: COLS, h: ROWS, channels: 3, data }))
