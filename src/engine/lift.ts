// The lifts as the page draws them: towers, cables, stations, chairs and cabins. game/lift.blood runs them, and the two
// have to agree on where the chairs are. The shapes and colours come from photos and videos of each lift, see
// docs/resorts/rusutsu.md.

import { CABIN, type LiftMap, type Look, PAIR, QUAD, type Shed, SINGLE, SIX } from './resort'
import { type Paint, Shape, SNOW, type Triple, up, v } from './shape'

const GATHER_S = 4, // seconds to change between creeping and full speed
  OFF_M = 6 // metres before the end of the cable at which people get off

const POSTS: Record<Look['post'], Paint> = {
    brown: [0.034, 0.027, 0.024, 0],
    navy: [0.022, 0.031, 0.055, 0],
    green: [0.016, 0.045, 0.036, 0],
    grey: [0.13, 0.145, 0.16, 0],
    red: [0.42, 0.06, 0.02, 0],
  },
  HOODS: Record<Exclude<Look['hood'], 'none'>, Paint> = {
    white: [0.72, 0.74, 0.75, 5],
    cream: [0.68, 0.64, 0.46, 5],
    smoke: [0.07, 0.08, 0.095, 0],
  },
  GEARS: Record<Look['gear'], Paint> = {
    blue: [0.15, 0.27, 0.37, 0],
    yellow: [0.46, 0.36, 0.07, 0],
    brown: [0.05, 0.036, 0.032, 0],
    grey: [0.2, 0.22, 0.24, 0],
    red: [0.42, 0.06, 0.02, 0],
    black: [0.025, 0.026, 0.03, 0],
  },
  SKINS: Record<NonNullable<Shed['skin']>, Paint> = {
    blue: [0.05, 0.16, 0.36, 5],
    maroon: [0.12, 0.03, 0.026, 5],
    black: [0.02, 0.021, 0.024, 0],
    slate: [0.17, 0.21, 0.26, 0],
  },
  STEEL: Paint = [0.3, 0.32, 0.34, 0],
  FRAME: Paint = [0.52, 0.54, 0.56, 5],
  SEAT: Paint = [0.018, 0.018, 0.02, 0],
  SMOKE: Paint = [0.035, 0.042, 0.05, 5],
  CLAD: Paint = [0.36, 0.39, 0.41, 0],
  PANEL: Paint = [0.1, 0.33, 0.6, 0],
  YELLOW: Paint = [0.5, 0.29, 0.02, 0],
  COLUMN: Paint = [0.03, 0.07, 0.21, 0],
  BROWN: Paint = [0.066, 0.05, 0.045, 0],
  RUST: Paint = [0.13, 0.05, 0.04, 0],
  GLASS: Paint = [0.012, 0.014, 0.018, 5],
  DARK: Paint = [0.05, 0.055, 0.06, 0],
  INK: Paint = [0.03, 0.035, 0.05, 0],
  WHITE: Paint = [0.86, 0.87, 0.88, 0],
  RED: Paint = [0.38, 0.012, 0.026, 5],
  TINT: Paint = [0.045, 0.03, 0.026, 5],
  SHADE: Paint = [0.05, 0.062, 0.078, 0] // glass that does not catch the sun

/** Everything that stands still, in metres on the map. */
function standing(map: LiftMap) {
  const m = new Shape()
  // The way back hangs on a cable that is drawn already.
  if (map.way === 'back') return m
  const { line, towers, look, door } = map,
    gauge = Math.abs(map.gauge),
    n = line.length / 3
  const flat = Math.hypot(line[n * 3 - 3] - line[0], line[n * 3 - 1] - line[2]),
    on = [(line[n * 3 - 3] - line[0]) / flat, (line[n * 3 - 1] - line[2]) / flat],
    right = [-on[1], on[0]]
  for (const side of [-1, 1]) {
    const cable: Triple[] = Array.from({ length: n }, (_, i) => [
      line[i * 3] + right[0] * side * gauge * 0.5,
      line[i * 3 + 1],
      line[i * 3 + 2] + right[1] * side * gauge * 0.5,
    ])
    m.bar(cable, 0.035, DARK, 4)
  }
  for (const t of towers) {
    const high = t.top - t.ground + 2
    // One square post that narrows on its way up, and stands two metres deep in the snow.
    if (look.round)
      m.bar(
        [
          [t.x, t.ground - 2, t.z],
          [t.x, t.top - 0.3, t.z],
        ],
        0.42,
        POSTS[look.post],
        10,
      )
    else m.box([t.x, t.ground - 2 + high / 2, t.z], v(0.5, right), up(high / 2), v(0.5, on), POSTS[look.post], 0.68)
    m.box([t.x, t.top - 0.42, t.z], v(gauge / 2 + 0.35, right), up(0.2), v(0.24, on), STEEL)
    for (const side of [-1, 1]) {
      const x = t.x + right[0] * side * gauge * 0.5,
        z = t.z + right[1] * side * gauge * 0.5
      // The row of wheels under the cable, and the ledge beside it that people stand on.
      m.box([x, t.top - 0.16, z], v(0.09, right), up(0.13), v(1.5, on), STEEL)
      m.box(
        [x - right[0] * side * 0.45, t.top - 0.2, z - right[1] * side * 0.45],
        v(0.2, right),
        up(0.03),
        v(1.1, on),
        STEEL,
      )
    }
    // The frame on top that lifts the cable off its wheels: a beam as long as the arm below, on zigzag legs.
    const beam = gauge / 2 + 0.25,
      over = (a: number, y: number): Triple => [t.x + right[0] * a, t.top - 0.25 + y, t.z + right[1] * a]
    m.box(over(0, 2), v(beam, right), up(0.08), v(0.08, on), STEEL)
    for (const side of [-1, 1]) {
      m.bar([over(side * beam * 0.97, 1.95), over(side * beam * 0.5, 0)], 0.065, STEEL, 4)
      m.bar([over(side * beam * 0.5, 0), over(side * 0.06, 1.95)], 0.055, STEEL, 4)
    }
  }
  const draws = { hall: shed, gable: shed, pod, dome: round, stilts: box, roof: cover, bare: open, deck, none: gears }
  for (const [k, s] of map.sheds.entries()) {
    // Every station faces its lift.
    const face = k ? on.map((a) => -a) : on
    // Seen from the front of the top station, the lift's right is on the left.
    const o = k ? n * 3 - 3 : 0,
      end = (line[o] - s.x) * face[0] + (line[o + 2] - s.z) * face[1]
    draws[s.kind](m, s, face, [-face[1], face[0]], look, gauge, end, k ? -door : 0)
  }
  return m
}

/** The big wheel at the `end` of the cable, the rails that carry the chairs past it, and the legs under them. */
function gears(
  m: Shape,
  { x, z, floor, long }: Shed,
  on: number[],
  right: number[],
  look: Look,
  gauge: number,
  end: number,
) {
  const paint = GEARS[look.gear],
    at = (a: number, y: number, b: number): Triple => [
      x + right[0] * a + on[0] * b,
      floor + y,
      z + right[1] * a + on[1] * b,
    ]
  const y = 4.75,
    reach = Math.max(Math.min(long / 2 - end - 1, 16), 7) // metres of rail
  m.hoop(at(0, 0, end), gauge / 2 + 0.3, floor + y, gauge / 2 - 0.1, floor + y, paint)
  m.hoop(at(0, 0, end), gauge / 2 + 0.3, floor + y - 0.3, gauge / 2 + 0.3, floor + y, paint)
  m.box(at(0, y + 0.3, end + reach / 2), v(0.3, right), up(0.3), v(reach / 2, on), paint)
  for (const side of [-1, 1])
    m.box(at((side * gauge) / 2, y, end + reach / 2), v(0.14, right), up(0.16), v(reach / 2, on), paint)
  for (const b of [end + 1.5, end + reach * 0.85]) m.box(at(0, 2.2, b), v(0.45, right), up(2.4), v(0.35, on), paint)
}

/** A long hall of grey sheets around the end of the lift, open at both ends. The gondola's has a steep pointed front with a
 *  ladder up each edge, a yellow panel and blue columns. */
function shed(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number, door: number) {
  const { x, z, floor, wide, long, high, kind, sign } = s,
    steep = kind === 'gable',
    GATE = 5.2, // metres from the middle to the side of the opening
    DOOR = 5.4, // and up to its top
    clad = s.skin ? SKINS[s.skin] : CLAD
  const at = (a: number, y: number, b: number): Triple => [
    x + right[0] * a + on[0] * b,
    floor + y,
    z + right[1] * a + on[1] * b,
  ]
  const w = wide / 2,
    l = long / 2,
    eave = steep ? 6 : high * 0.72,
    // Up to the slope of the roof.
    rise = (a: number) => high - ((high - eave) * Math.abs(a)) / w
  for (const side of [-1, 1]) {
    // The shader turns a face towards whoever looks at it, so each wall is drawn once.
    if (door === side) {
      // A wide doorway beside the end of the cable.
      const [p, q] = [Math.max(end - 3, -l), Math.min(end + 9, l)],
        lintel = Math.min(3.4, eave - 0.4)
      for (const [a, b, y] of [
        [-l, p, -2],
        [p, q, lintel],
        [q, l, -2],
      ])
        m.face([at(side * w, y, a), at(side * w, y, b), at(side * w, eave, b), at(side * w, eave, a)], clad)
    } else m.face([at(side * w, -2, -l), at(side * w, -2, l), at(side * w, eave, l), at(side * w, eave, -l)], clad)
    // The roof, with a winter of snow on it. Snow slides off a steep one.
    m.face(
      [
        at(side * (w + 0.5), eave - 0.3, -l - 0.6),
        at(side * (w + 0.5), eave - 0.3, l + 0.6),
        at(0, high, l + 0.6),
        at(0, high, -l - 0.6),
      ],
      steep ? clad : DARK,
    )
    if (!steep)
      m.box(
        at((side * w) / 2, (eave + high) / 2 + 0.42, 0),
        [(right[0] * w) / 2, ((high - eave) / 2) * -side, (right[1] * w) / 2],
        [0, 0.28, 0],
        [on[0] * (l + 0.5), 0, on[1] * (l + 0.5)],
        SNOW,
      )
    for (const b of [-l, l]) {
      m.face([at(side * GATE, -2, b), at(side * w, -2, b), at(side * w, eave, b), at(side * GATE, eave, b)], clad)
      m.face([at(0, DOOR, b), at(side * GATE, DOOR, b), at(side * GATE, rise(GATE), b), at(0, high, b)], clad)
      m.face(
        [at(side * GATE, eave, b), at(side * w, eave, b), at(side * w, eave, b), at(side * GATE, rise(GATE), b)],
        clad,
      )
    }
    if (steep) {
      // A ladder of black steel up the edge of the front.
      const edge = (k: number, off: number): Triple =>
        at(side * (w + 0.7) * (1 - k), eave - 0.4 + (high - eave + 0.8) * k + off, l + 0.7)
      m.bar([edge(0, 0.5), edge(1, 0.5)], 0.08, INK, 4)
      m.bar([edge(0, -0.7), edge(1, -0.7)], 0.08, INK, 4)
      for (let k = 0.04; k < 1; k += 0.07) m.bar([edge(k, 0.5), edge(k, -0.7)], 0.05, INK, 4)
      for (let a = GATE + 0.6; a < w; a += 2.4)
        m.box(at(side * a, -0.3, l + 0.35), v(0.32, right), up(1.5), v(0.32, on), COLUMN)
    }
  }
  if (sign || steep) {
    // The panel stands beside the opening on the pointed front, and over it on a low one.
    const [a, y, half, tall] = steep
        ? [-(GATE + w) / 2, 3.6, (w - GATE) / 2 - 0.2, 2.2]
        : [0, (DOOR + rise(GATE)) / 2, GATE, (rise(GATE) - DOOR) / 2],
      out = l + 0.06
    m.box(at(a, y, out), v(half, right), up(tall), v(0.03, on), steep ? YELLOW : s.skin ? INK : PANEL)
    const lines = steep ? [sign.slice(0, sign.indexOf('BASE')).trim(), sign.slice(sign.indexOf('BASE'))] : [sign],
      size = Math.min(tall * 0.55, (half * 2.05) / Math.max(...lines.map((t) => t.length)))
    if (sign)
      lines.forEach((t, i) =>
        m.words(
          t,
          at(a, y + (lines.length > 1 ? (0.5 - i) * size * 1.7 : 0), out + 0.05),
          [-right[0], 0, -right[1]],
          [0, 1, 0],
          size,
          steep ? INK : WHITE,
        ),
      )
  }
  // A tall hall has another floor on top, with windows all the way round.
  if (!steep && high > 11)
    for (const side of [-1, 1]) {
      m.box(at(side * w, eave - 1.7, 0), v(0.06, right), up(1.1), v(l - 1, on), GLASS)
      m.box(at(0, eave - 1.7, side * l), v(w - 1, right), up(1.1), v(0.06, on), GLASS)
    }
  gears(m, s, on, right, look, gauge, end)
}

/** Machinery under a long cover on two legs, with a band of dark glass along it and a hut beside it. */
function pod(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number, door: number) {
  const at = (a: number, y: number, b: number): Triple => [
      s.x + right[0] * a + on[0] * b,
      s.floor + y,
      s.z + right[1] * a + on[1] * b,
    ],
    skin = s.skin ? SKINS[s.skin] : CLAD,
    w = gauge / 2 + 1.3,
    from = end - gauge / 2 - 0.9, // it covers the wheel behind the end of the cable
    to = s.long / 2,
    mid = (from + to) / 2,
    half = (to - from) / 2
  m.box(at(0, 4.62, mid), v(w - 0.15, right), up(0.12), v(half - 0.2, on), WHITE)
  m.box(at(0, 5.05, mid), v(w, right), up(0.33), v(half, on), GLASS)
  m.box(at(0, 5.95, mid), v(w + 0.06, right), up(0.6), v(half + 0.06, on), skin, 0.86)
  m.box(at(0, 6.68, mid), v(w * 0.84, right), up(0.14), v(half * 0.86, on), SNOW, 0.9)
  for (const b of [end + 1, to - 2.4]) m.box(at(0, 1.3, b), v(0.42, right), up(3.4), v(0.55, on), GEARS[look.gear])
  for (const side of [-1, 1])
    m.box(at((side * gauge) / 2, 4.4, mid), v(0.13, right), up(0.12), v(half - 0.4, on), GEARS[look.gear])
  if (s.sign)
    m.words(
      s.sign,
      at(0, 5.85, to + 0.14),
      [-right[0], 0, -right[1]],
      [0, 1, 0],
      Math.min(0.62, (w * 2.6) / s.sign.length),
      WHITE,
    )
  hut(m, s, on, door > 0 ? right.map((a) => -a) : right, end + 5)
}

/** Machinery in the open, and a log hut for whoever runs it. */
function open(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number, door: number) {
  gears(m, s, on, right, look, gauge, end)
  // The hut stands on the side where nobody gets off.
  hut(m, s, on, door > 0 ? right.map((a) => -a) : right, end + 7)
}

/** Machinery on a platform of steel that stands out over the slope, with a red-brown hut on it. */
function deck(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number) {
  gears(m, s, on, right, look, gauge, end)
  const at = (a: number, y: number, b: number): Triple => [
    s.x + right[0] * a + on[0] * b,
    s.floor + y,
    s.z + right[1] * a + on[1] * b,
  ]
  m.box(at(1, -0.22, end + 5), v(6.4, right), up(0.16), v(8, on), DARK)
  for (const a of [-5, 1, 7])
    for (const b of [end - 2, end + 5, end + 12]) m.box(at(a, -4, b), v(0.16, right), up(3.7), v(0.16, on), DARK)
  for (const a of [-5.3, 7.3]) {
    m.bar([at(a, 1, end - 2.8), at(a, 1, end + 12.8)], 0.04, STEEL, 4)
    for (let b = end - 2.8; b <= end + 13; b += 2.6) m.bar([at(a, 0, b), at(a, 1, b)], 0.04, STEEL, 4)
  }
  m.box(at(5.7, 1.35, end + 3), v(1.3, right), up(1.35), v(1.9, on), RUST)
  m.box(at(5.7, 2.8, end + 3), v(1.6, right), up(0.14), v(2.2, on), SNOW)
}

/** A hut of logs beside the place where people wait. */
function hut(m: Shape, { x, z, floor }: Shed, on: number[], right: number[], b: number) {
  const at = (a: number, y: number, c: number): Triple => [
    x + right[0] * a + on[0] * c,
    floor + y,
    z + right[1] * a + on[1] * c,
  ]
  m.box(at(7.6, 1.3, b), v(1.7, right), up(1.4), v(2.2, on), BROWN)
  m.box(at(7.6, 1.75, b), v(1.74, right), up(0.45), v(1.3, on), GLASS)
  // A steep roof with snow on both sides.
  for (const side of [-1, 1])
    m.face(
      [
        at(7.6 + side * 2.3, 2.5, b - 2.7),
        at(7.6 + side * 2.3, 2.5, b + 2.7),
        at(7.6, 4.1, b + 2.7),
        at(7.6, 4.1, b - 2.7),
      ],
      SNOW,
    )
  for (const c of [-2.2, 2.2])
    m.face([at(5.9, 2.6, b + c), at(9.3, 2.6, b + c), at(7.6, 4, b + c), at(7.6, 4, b + c)], BROWN)
}

/** The round station of the No.4 Quad: a brown ring on square legs with a dome of dark glass, and an arm along the lift. */
function round(
  m: Shape,
  { x, z, floor, long, sign }: Shed,
  on: number[],
  right: number[],
  _look: Look,
  _gauge: number,
  back: number,
) {
  const at = (a: number, y: number, b: number): Triple => [
    x + right[0] * a + on[0] * b,
    floor + y,
    z + right[1] * a + on[1] * b,
  ]
  const R = 5.6,
    y = floor + 4.55
  const middle = at(0, 0, back)
  m.hoop(middle, 0, y, R - 0.7, y, BROWN)
  m.hoop(middle, R - 0.7, y, R, y + 0.5, BROWN)
  m.hoop(middle, R, y + 0.5, R - 0.15, y + 1.5, BROWN)
  m.hoop(middle, R - 0.05, y + 1.5, R - 0.05, y + 1.62, FRAME)
  m.hoop(middle, R - 0.15, y + 1.6, R * 0.66, y + 3.5, GLASS)
  m.hoop(middle, R * 0.66, y + 3.5, 0, y + 3.7, SNOW)
  const from = back + R * 0.7,
    half = (long / 2 - from) / 2 + 1,
    mid = from + half
  m.box(at(0, 5.35, mid), v(3.9, right), up(0.75), v(half, on), BROWN)
  m.box(at(0, 6.7, mid), v(3.5, right), up(0.62), v(half, on), GLASS, 0.82)
  m.box(at(0, 7.4, mid), v(2.9, right), up(0.12), v(half, on), SNOW)
  for (const b of [back, back + 9, back + 14]) m.box(at(0, 1.3, b), v(0.72, right), up(3.3), v(0.6, on), BROWN)
  if (sign)
    for (const side of [-1, 1])
      m.words(sign, at(side * 3.95, 5.35, mid), [on[0] * side, 0, on[1] * side], [0, 1, 0], 0.55, WHITE)
  hut(m, { x, z, floor } as Shed, on, right, back + 3)
}

/** A plain grey box on short legs with a doorway for each side of the cable, framed in blue. */
function box(m: Shape, s: Shed, on: number[], right: number[], look: Look, gauge: number, end: number) {
  const { x, z, floor, wide, long, high } = s,
    w = wide / 2,
    l = long / 2,
    at = (a: number, y: number, b: number): Triple => [
      x + right[0] * a + on[0] * b,
      floor + y,
      z + right[1] * a + on[1] * b,
    ]
  const top = (a: number) => high - 1 + (a / w) * 0.8 // the roof leans to one side
  for (const side of [-1, 1])
    m.face(
      [at(side * w, -0.4, -l), at(side * w, -0.4, l), at(side * w, top(side * w), l), at(side * w, top(side * w), -l)],
      CLAD,
    )
  m.face([at(-w, top(-w), -l), at(w, top(w), -l), at(w, top(w), l), at(-w, top(-w), l)], SNOW)
  const G = gauge / 2,
    D = 1.75,
    DOOR = 5
  for (const b of [-l, l]) {
    const spans: [number, number, number][] = [
      [-w, -G - D, -0.4],
      [-G - D, -G + D, DOOR],
      [-G + D, G - D, -0.4],
      [G - D, G + D, DOOR],
      [G + D, w, -0.4],
    ]
    for (const [p, q, y] of spans) m.face([at(p, y, b), at(q, y, b), at(q, top(q), b), at(p, top(p), b)], CLAD)
    for (const g of [-G, G]) {
      for (const d of [-D, D]) m.box(at(g + d, DOOR / 2, b), v(0.22, right), up(DOOR / 2 + 0.2), v(0.25, on), COLUMN)
      m.box(at(g, DOOR + 0.1, b), v(D + 0.2, right), up(0.3), v(0.25, on), COLUMN)
    }
  }
  for (let a = -w + 0.6; a <= w; a += 2.9)
    for (const b of [-l + 0.5, 0, l - 0.5]) m.box(at(a, -1.3, b), v(0.16, right), up(1), v(0.16, on), DARK)
  gears(m, s, on, right, look, gauge, end)
}

/** A station in the open: a low dark roof over the wheels, on four posts. */
function cover(m: Shape, { x, z, floor, long }: Shed, on: number[], right: number[]) {
  const l = long / 2,
    W = 3.6
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      m.box(
        [x + right[0] * a * 1.1 + on[0] * b * l * 0.6, floor + 1.6, z + right[1] * a * 1.1 + on[1] * b * l * 0.6],
        v(0.16, right),
        up(3.6),
        v(0.16, on),
        STEEL,
      )
  m.box([x, floor + 5.4, z], v(W, right), up(0.34), v(l, on), DARK, 0.9)
  m.box([x, floor + 5.95, z], v(W * 0.86, right), up(0.22), v(l * 0.95, on), SNOW, 0.85)
}

/** One chair, hanging from the cable at 0 and facing north. `W` is half its width. */
function chair(W: number) {
  const m = new Shape()
  // The hanger is one bent tube that comes down behind the seat.
  m.bar(
    [
      [0, 0.1, 0],
      [0, -0.75, 0.05],
      [0, -1.35, 0.42],
      [0, -1.75, 0.62],
    ],
    0.05,
    FRAME,
    6,
  )
  m.box([0, 0.02, 0], [0.07, 0, 0], [0, 0.12, 0], [0, 0, 0.28], STEEL)
  m.bar(
    [
      [-W, -1.8, 0.62],
      [W, -1.8, 0.62],
    ],
    0.045,
    FRAME,
    6,
  )
  for (const s of [-1, 1]) {
    m.bar(
      [
        [s * W, -1.8, 0.62],
        [s * W, -2.7, 0.6],
        [s * W, -3.42, 0.42],
        [s * W, -3.45, -0.22],
      ],
      0.04,
      FRAME,
      6,
    )
    m.bar(
      [
        [s * W, -2.95, 0.5],
        [s * W, -2.95, -0.1],
      ],
      0.03,
      FRAME,
      5,
    )
  }
  m.box([0, -3.42, 0.1], [W - 0.03, 0, 0], [0, 0.06, 0], [0, 0.02, -0.27], SEAT)
  m.box([0, -3.14, 0.42], [W - 0.03, 0, 0], [0, 0.2, 0.05], [0, 0, 0.035], SEAT)
  return m
}

/** Its bubble, closed: dark above and white below. A smoked one is all dark, and you can see in from the sides. */
function bubble(shell: Paint, W: number) {
  const m = new Shape(),
    smoked = shell === HOODS.smoke,
    upper = smoked ? shell : SMOKE
  const side: [number, number][] = [
    [-1.86, 0.72],
    [-1.84, 0.2],
    [-2.1, -0.35],
    [-2.62, -0.72],
    [-3.12, -0.84],
    [-3.62, -0.74],
  ]
  for (let i = 1; i < side.length; i++) {
    const [y0, z0] = side[i - 1],
      [y1, z1] = side[i],
      paint = i === side.length - 1 ? shell : upper
    m.face(
      [
        [-W, y0, z0],
        [W, y0, z0],
        [W, y1, z1],
        [-W, y1, z1],
      ],
      paint,
    )
    for (const s of [-1, 1]) {
      if (smoked && i > 2) continue
      m.face(
        [
          [s * W, y0, z0],
          [s * W, y1, z1],
          [s * W, y1, 0.3],
          [s * W, y0, 0.6],
        ],
        i > 3 ? shell : upper,
      )
    }
  }
  return m
}

/** Half the width and half the length of a cabin, and its colours: the corners, the panels, and the two ends. */
const CABINS = {
  red: { W: 0.92, L: 0.98, corner: RED, panel: RED, front: RED, glass: TINT, words: 'ルスツ高原' }, // six people
  white: { W: 1, L: 1.16, corner: WHITE, panel: WHITE, front: INK, glass: SHADE, words: 'HIRAFU' }, // eight
  black: { W: 1.1, L: 1.32, corner: INK, panel: INK, front: INK, glass: SHADE, words: '' }, // ten
}

/** A cabin without its walls: the hanger, the roof, the corners, the floor and the two benches. */
function frame({ W, L, corner }: (typeof CABINS)['red']) {
  const m = new Shape()
  // The hanger swings out to one side and comes back over the middle.
  m.bar(
    [
      [0, 0.12, 0],
      [0.02, -0.12, 0],
      [0.24, -0.38, 0],
      [0.24, -0.66, 0],
      [0, -0.96, 0],
    ],
    0.055,
    FRAME,
    6,
  )
  m.box([0, 0.03, 0], [0.09, 0, 0], [0, 0.14, 0], [0, 0, 0.36], STEEL)
  m.box([0, -1.02, 0], [W * 0.84, 0, 0], [0, 0.05, 0], [0, 0, L * 0.84], DARK)
  // A rail along the roof on both sides.
  for (const a of [-1, 1])
    m.bar(
      [
        [a * W * 0.8, -0.9, -L * 0.8],
        [a * W * 0.8, -0.9, L * 0.8],
      ],
      0.03,
      INK,
      4,
    )
  m.box([0, -3.06, 0], [W * 0.92, 0, 0], [0, 0.05, 0], [0, 0, L * 0.92], DARK)
  for (const a of [-1, 1]) {
    m.box([0, -2.62, a * (L - 0.24)], [W - 0.08, 0, 0], [0, 0.05, 0], [0, 0, 0.22], SEAT)
    for (const b of [-1, 1])
      m.bar(
        [
          [a * W * 0.78, -1.05, b * L * 0.78],
          [a * W, -1.9, b * L],
          [a * W * 0.96, -3.05, b * L * 0.96],
        ],
        0.055,
        corner,
        5,
      )
  }
  return m
}

/** Its walls: brown glass above, panels below, and the name of the place in plain letters. */
function walls({ W, L, panel, front, glass, words }: (typeof CABINS)['red']) {
  const m = new Shape(),
    rings: [number, number, number, Paint][] = [
      [-1.03, 0.74, 0.78, panel],
      [-1.13, 0.78, 0.82, panel],
      [-1.8, 0.93, 0.99, glass],
      [-2.24, 0.95, 1.01, glass],
      [-2.34, 0.95, 1.01, INK],
      [-2.86, 0.92, 0.98, panel],
      [-3.12, 0.82, 0.88, panel],
    ]
  for (let i = 1; i < rings.length; i++) {
    const [y0, w0, l0] = rings[i - 1].map((q, k) => (k ? Number(q) * [0, W / 0.92, L / 0.98][k] : Number(q))),
      [y1, w, l, paint] = rings[i],
      [w1, l1] = [(w * W) / 0.92, (l * L) / 0.98]
    for (const s of [-1, 1]) {
      m.face(
        [
          [-w0, y0, s * l0],
          [w0, y0, s * l0],
          [w1, y1, s * l1],
          [-w1, y1, s * l1],
        ],
        paint === panel ? front : paint,
      )
      m.face(
        [
          [s * w0, y0, -l0],
          [s * w0, y0, l0],
          [s * w1, y1, l1],
          [s * w1, y1, -l1],
        ],
        paint,
      )
    }
  }
  for (const s of [-1, 1]) {
    // The doors meet in the middle of each side.
    m.box([(s * 0.95 * W) / 0.92, -2.1, 0], [0.012, 0, 0], [0, 0.95, 0], [0, 0, 0.03], INK)
    if (words)
      m.words(words, [0, -2.62, (s * 1.01 * L) / 0.98], [s, 0, 0], [0, 1, 0], 0.17, WHITE, 'italic 900 30px sans-serif')
  }
  return m
}

export const still = standing

/** Half the width of a chair. */
const WIDTHS: Record<number, number> = { [QUAD]: 1.12, [PAIR]: 0.62, [SIX]: 1.68, [SINGLE]: 0.3 }

const PLACE = 0.56 // metres from one place on a chair to the next

/** Where somebody sits: metres to the right of the middle of the chair and ahead of it, and how far they are turned. */
export type Sitting = [right: number, ahead: number, turned: number]

/** The places on a chair. The first ones to come sit in the middle. The player always does, so on their own chair the
 *  others take what is left outside. Nobody can see into another cabin, so there everybody is in the middle. */
export function places(seat: number, own: boolean): Sitting[] {
  if (seat === CABIN)
    return own
      ? [
          [-0.52, 0.5, 0.5],
          [0.52, -0.5, -0.4],
          [0.52, 0.5, 0.2],
          [-0.52, -0.5, -0.2],
        ]
      : Array.from({ length: 10 }, (): Sitting => [0, 0, 0])
  const n = Math.max(Math.round((WIDTHS[seat] * 2) / PLACE), 1),
    // Boards point to the side up there, so neighbours turn a little away from each other.
    all = Array.from({ length: n }, (_, i): Sitting => [(i - (n - 1) / 2) * PLACE, 0, i % 2 ? 0.3 : -0.1])
      .filter(([a]) => !own || n === 2 || Math.abs(a) > PLACE)
      .sort(([a], [b]) => Math.abs(a) - Math.abs(b))
  return own && n === 2 ? [[PLACE, 0, 0.3]] : own && n < 2 ? [] : all
}

/** Metres from the cable down to the board of somebody sitting, as `Cable.drop` in game/lift.blood has it. */
export const drop = (seat: number) => (seat === CABIN ? 3.02 : 3.74)

/** Lifts with the same name here have the same chairs. */
const name = ({ seat, look }: LiftMap) => `${seat} ${seat === CABIN ? (look.cabin ?? 'red') : look.hood}`

/** Everything that hangs from the cables: a model for each kind, first what the rider sits in and then what closes it, and
 *  which kind each lift has. */
export function seats(lifts: LiftMap[]) {
  const names = [...new Set(lifts.map(name))]
  const kinds = names.map((n): [Shape, Shape | null] => {
    const { seat, look } = lifts.find((l) => name(l) === n)!
    if (seat === CABIN) {
      const cabin = CABINS[look.cabin ?? 'red']
      return [frame(cabin), walls(cabin)]
    }
    const W = WIDTHS[seat]
    return [chair(W), look.hood === 'none' ? null : bubble(HOODS[look.hood], W + 0.08)]
  })
  return { kinds, of: lifts.map((l) => names.indexOf(name(l))) }
}

/** Where a lift's chairs are. */
export class Chairs {
  private readonly long: number
  private readonly inside: number
  private readonly takes: number

  constructor(private readonly lift: LiftMap) {
    const { line, gap, stay, creep, full } = lift
    this.long = (line.length / 3 - 1) * gap
    this.inside = stay * creep + (GATHER_S * (creep + full)) / 2
    this.takes = 2 * (stay + GATHER_S) + (this.long - 2 * this.inside) / full
  }

  /** Metres from the end of the cable, `t` seconds after it left. `Cable.gone` in game/lift.blood is the same. */
  private gone(t: number): number {
    const { stay, creep, full } = this.lift
    if (t > this.takes / 2) return this.long - this.gone(this.takes - t)
    if (t < stay) return Math.max(t, 0) * creep
    const g = t - stay
    if (g < GATHER_S) return stay * creep + creep * g + ((full - creep) * g * g) / (2 * GATHER_S)
    return this.inside + (g - GATHER_S) * full
  }

  /** Where a chair is, `s` metres from the bottom end of the cable, on the side that goes up or down. */
  private place(s: number, side: number) {
    const { line, gap, gauge } = this.lift,
      n = line.length / 3,
      f = Math.min(s / gap, n - 1.001),
      i = Math.floor(f),
      k = f - i,
      p = [0, 1, 2].map((a) => line[i * 3 + a] + (line[i * 3 + 3 + a] - line[i * 3 + a]) * k)
    const ox = line[n * 3 - 3] - line[0],
      oz = line[n * 3 - 1] - line[2],
      l = Math.hypot(ox, oz)
    return {
      x: p[0] - (oz / l) * side * gauge * 0.5,
      y: p[1],
      z: p[2] + (ox / l) * side * gauge * 0.5,
      dir: Math.atan2(ox, -oz) + (side > 0 ? 0 : Math.PI),
    }
  }

  /** The chair going up that left `t` seconds ago. Where people get off it waits for `more` seconds, and then it is null. */
  riding(t: number, more = 0) {
    const end = this.takes - OFF_M / this.lift.creep
    return t < 0 || t > end + more ? null : this.place(this.gone(Math.min(t, end)), 1)
  }

  /** Every chair `clock` seconds into the day. `ride` is how far up this lift the rider is, or -1. */
  at(clock: number, ride: number) {
    const { every, way } = this.lift,
      out = [],
      // Where people ride both ways, the other side of the cable belongs to the other lift.
      sides = way === 'up' ? [1, -1] : [1]
    // The rider's own chair is the nearest one to them.
    let own = Infinity
    if (ride >= 0)
      for (let t = clock % every; t < this.takes; t += every)
        own = Math.min(own, Math.abs(this.gone(t) - ride * this.long))
    for (let t = clock % every; t < this.takes; t += every) {
      const s = this.gone(t)
      for (const side of sides)
        // The ones on the left come down.
        out.push({
          ...this.place(side > 0 ? s : this.long - s, side),
          t, // seconds since it left
          own: side > 0 && ride >= 0 && Math.abs(s - ride * this.long) <= own + 0.01 && own < 1.5,
        })
    }
    return out
  }
}
