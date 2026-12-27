// Grand Hirafu in Niseko, on the east side of Mount Niseko Annupuri.

import { CABIN, PAIR, QUAD, SINGLE, SIX, type Look } from '../../../src/engine/resort'
import type { Dress, Plan, Site } from '../site'

/** The resort's own list of runs, by their names on OpenStreetMap. */
const RUNS: Record<string, string> = {
  Large: 'Large',
  Dynamic: 'Dynamic',
  Shirakaba: 'Shirakaba',
  Center: 'Center',
  Rinkan: 'Rinkan',
  Jumbo: 'Jumbo',
  'Beginners access': 'Beginners Detour',
  Super: 'Super',
  Furiko: 'Furiko',
  Kokutai: 'Kokutai',
  'Ni-kabe': 'Second Wall',
  Green: 'Green',
  Konayuki: 'Konayuki',
  Miharashi: 'Miharashi',
  Holiday: 'Holiday',
  Boyo: 'Boyo',
  Kogen: 'Kogen',
  'King Area Access Pass': 'King Area Access',
  Onsenzawa: 'Onsenzawa',
  Alpen: 'Alpen',
  Sennoki: 'Sennoki',
  Family: 'Family',
}

// Most of this is from plates and photos on signallift1.com, and the rest from remontees-mecaniques.net. See
// docs/resorts/hirafu.md.
const grey = { post: 'grey', round: true, hood: 'none', gear: 'grey' } satisfies Look
/** Chairs bolted to the rope, and machinery in the open at both ends. */
const fixed = { stay: 5, every: 6, ends: ['bare', 'bare'], signs: ['', ''] } satisfies Partial<Plan>
const lifts: Plan[] = [
  {
    // People go up on the left of this one and of the King Gondola.
    seat: QUAD,
    full: 5,
    creep: 1,
    stay: 18,
    every: 6,
    gauge: -5.2,
    osm: 'Ace Family Quad #1',
    name: 'Ace Family Quad',
    real: 841,
    look: grey,
    skins: ['maroon', 'maroon'],
    ends: ['pod', 'pod'],
    signs: ['', ''],
  },
  {
    ...fixed,
    seat: PAIR,
    full: 2,
    creep: 2,
    osm: 'King Holiday Pair #1',
    name: 'King Holiday Pair',
    real: 669,
    look: grey,
  },
  {
    seat: CABIN,
    full: 6,
    creep: 0.6,
    stay: 30,
    every: 12,
    gauge: 6.4,
    osm: 'Ace Gondola',
    name: 'Ace Gondola',
    real: 1677.4,
    // From the survey agency's aerial photo, which was taken while they were being built.
    towers: [
      { x: 1187, z: 457 },
      { x: 954, z: 343 },
      { x: 734, z: 235 },
      { x: 373, z: 55 },
      { x: 331, z: 35 },
      { x: -4, z: -128 },
      { x: -76, z: -165 },
      { x: -125, z: -187 },
    ],
    load: 330, // ten people to a cabin on a rope of 5 cm
    pull: 420_000,
    look: { ...grey, cabin: 'black' },
    skins: ['black', 'black'],
    ends: ['pod', 'hall'],
    high: [0, 13],
    signs: ['ACE GONDOLA', 'ACE GONDOLA'],
  },
  {
    seat: CABIN,
    full: 6,
    creep: 0.6,
    stay: 30,
    every: 12,
    gauge: -5.6,
    osm: 'King Gondola',
    name: 'King Gondola',
    real: 1845.5,
    look: { ...grey, cabin: 'white' },
    skins: ['slate', 'slate'],
    ends: ['hall', 'hall'],
    signs: ['', ''],
  },
  {
    // OpenStreetMap still has the towers of the quad that it replaced in 2025.
    seat: SIX,
    full: 5,
    creep: 1,
    stay: 18,
    every: 7,
    gauge: 6.4,
    osm: 'King Hooded Lift #3',
    name: 'King No.3 Six',
    real: 1352.9,
    look: { ...grey, hood: 'smoke' },
    skins: ['blue', 'black'],
    ends: ['pod', 'hall'],
    signs: ['KING LIFT #3', ''],
  },
  {
    seat: QUAD,
    full: 5,
    creep: 1,
    stay: 18,
    every: 6,
    osm: 'Ace Pair #3',
    name: 'Ace No.3 Quad',
    real: 881,
    // Nobody has published a photo of its top yet, so that is drawn like the bottom.
    look: { ...grey, hood: 'smoke' },
    skins: ['black', 'black'],
    ends: ['pod', 'pod'],
    signs: ['ACE LIFT #3', ''],
  },
  {
    ...fixed,
    seat: PAIR,
    full: 2.4,
    creep: 2.4,
    every: 7,
    osm: 'Ace Pair #4',
    name: 'Ace No.4 Pair',
    real: 722,
    look: { ...grey, post: 'red', gear: 'red' },
  },
  {
    ...fixed,
    seat: PAIR,
    full: 2.2,
    creep: 2.2,
    osm: 'Swinging Monkey',
    name: 'Swinging Monkey',
    real: 530,
    look: { ...grey, gear: 'black' },
  },
  {
    ...fixed,
    seat: SINGLE,
    full: 2.1,
    creep: 2.1,
    osm: 'King Lift #4',
    name: 'King No.4 Single',
    real: 526,
    look: { ...grey, post: 'brown', gear: 'brown' },
  },
]

/** Buildings that people know. OpenStreetMap has their outlines, and photos show the rest. */
const KNOWN: Record<string, Dress> = {
  'Rest House Ace Hill': { look: 'plain', high: 5, wall: [0.36, 0.35, 0.33] },
  '1000m Hut': { look: 'lodge', high: 4.5, wall: [0.1, 0.06, 0.04] },
  'Mountain Centre': { look: 'plain', high: 7, wall: [0.7, 0.7, 0.68] },
  'Mountain Center Annex': { look: 'plain', high: 7, wall: [0.04, 0.042, 0.045] },
  'Hirafu Welcome Center': { look: 'plain', high: 8, wall: [0.16, 0.09, 0.05] },
  'Niseko Prince Hotel Hirafutei': { look: 'plain', high: 19, wall: [0.62, 0.55, 0.42] },
}
/** The newer hotels and flats are dark or grey. */
const NEW: [number, number, number][] = [
  [0.07, 0.072, 0.078],
  [0.3, 0.3, 0.29],
  [0.16, 0.12, 0.09],
  [0.5, 0.49, 0.46],
]

export const hirafu: Site = {
  name: 'hirafu',
  files: 'hirafu/',
  origin: { lat: 42.866, lon: 140.682 }, // between the tops of the two gondolas
  osm: '42.83,140.63,42.91,140.75',
  forest: '140.645,42.845,140.72,42.895',
  corners: [
    { lat: 42.8806, lon: 140.6536 },
    { lat: 42.8539, lon: 140.7082 },
  ],
  map: { x0: -2240, z0: -1550, cols: 2151, rows: 1411, base: 200, lean: [700, -0.19, -0.13] },
  // The survey was flown while the top of the Ace Gondola was a building pit. Photos of the finished station show it level
  // with the ground around it to the west and north.
  filled: [
    {
      y: 811,
      p: [
        { x: -180, z: -232 },
        { x: -150, z: -234 },
        { x: -132, z: -216 },
        { x: -146, z: -176 },
        { x: -186, z: -186 },
      ],
    },
  ],
  // Holiday and other runs are tracks cut into the slope, 8 m wide or less, and more would round their edges off.
  snow: { deep: [1.8, 3], from: [300, 1000], smooth: [2, 2.2] },
  firs: (_x, y) => (y < 600 ? 0.12 : y < 900 ? 0.08 : 0.02),
  rime: [750, 900],
  view: { lat: 42.87083, lon: 140.66238, up: 1182 }, // the top of the Ace No.4 Pair
  peak: { lat: 42.8267, lon: 140.8114, reach: 4600, step: 40 }, // Mount Yotei
  houses: [],
  dress(tags, size, at) {
    const known = KNOWN[tags['name:en'] ?? tags.name ?? '']
    if (known) return known
    // King Bell, the green rest house by the King Gondola, has no name on the map.
    if (Math.hypot(at.x + 107, at.z + 520) < 40) return { look: 'plain', high: 6, wall: [0.03, 0.09, 0.06] }
    const wall = NEW[Math.abs(Math.round(at.x + at.z)) % NEW.length],
      stays = /hotel|apartment/.test(`${tags.building} ${tags.tourism}`)
    // Few of them have their storeys on the map. Five is a guess for the large ones, and three for the rest.
    if (stays && size > 300)
      return { look: 'plain', high: Number(tags['building:levels'] ?? (size > 700 ? 5 : 3)) * 3.2, wall }
    return size > 500
      ? { look: 'plain', high: 7, wall }
      : { look: 'lodge', high: Number(tags['building:levels'] ?? 2) * 3 }
  },
  roads: { primary: [11, 0.7], secondary: [9, 0.6], unclassified: [6, 0.35] },
  lifts,
  // Annupuri next door has runs of the same names. They lie west of the last lift and south of the first.
  runName: (osm, at) => (at.x > -1700 && at.z < 900 ? (RUNS[osm] ?? null) : null),
  facing: -Math.PI / 2, // the town lies in the east
  start: 'Shirakaba',
  check: ['Super', 'Center', 'Holiday', 'Green', 'Miharashi', 'Large', 'Jumbo', 'Konayuki', 'Alpen'],
}
