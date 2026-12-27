// Rusutsu: Mount Isola, East Mountain and West Mountain.

import { CABIN, PAIR, QUAD, type Look } from '../../../src/engine/resort'
import type { Plan, Site } from '../site'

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

// Lengths, speeds and people an hour are from Japanese Wikipedia, and the looks are from videos of each lift, see
// docs/resorts/rusutsu.md.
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
const lifts: Plan[] = [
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

export const rusutsu: Site = {
  name: 'rusutsu',
  files: '',
  origin: { lat: 42.712, lon: 140.93 }, // by the bottom of the Isola No.3 Quad
  osm: '42.68,140.86,42.78,140.98',
  forest: '140.8835,42.697,140.951,42.7605',
  corners: [
    { lat: 42.7605, lon: 140.8835 },
    { lat: 42.697, lon: 140.951 },
  ],
  // A valley in the far north-east lies up to 5 m lower than the base, and is flat here.
  map: { x0: -3640, z0: -5260, cols: 2471, rows: 3131, base: 342, lean: [0, 0, 0] },
  filled: [],
  snow: { deep: [1.9, 2.5], from: [570, 990], smooth: [2.5, 4] },
  // Hardly any in the videos of West Mountain, which is the ground west of -2400.
  firs: (x, y) => (y < 650 ? (x < -2400 ? 0.06 : 0.22) : y < 800 ? 0.085 : 0.01),
  rime: [800, 900],
  view: { lat: 42.71015, lon: 140.92336, up: 995 }, // the top of the Isola No.3 Quad
  houses: [
    { look: 'tower', high: 79, p: tower },
    { look: 'plain', high: 10, p: lobby },
  ],
  dress: (tags, size) =>
    tags.tourism === 'hotel' && size > 2000
      ? { look: 'hotel', high: 17 }
      : size > 500
        ? { look: 'plain', high: size > 1000 ? 12 : 8 }
        : { look: 'lodge', high: Number(tags['building:levels'] ?? 1.6) * 3 },
  roads: {},
  lifts,
  runName: (osm) => osm.replace('-', ' '),
  start: 'Heavenly View',
  check: [
    'Heavenly View',
    'Heavenly Ridge A',
    'Heavenly Ridge B',
    'Isola Grand',
    'Steamboat-A',
    'Steamboat-B',
    'Furikozawa',
    'Tiger',
    'Giant',
  ],
}
