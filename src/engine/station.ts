// The surveyed walls and moving lift share the same openings.
// Put the frame and roof in the distance model. Add the lamps,
// windows and lane fittings only when this end is close.
import { type LiftMap, type Shed, platform } from './resort'
import { SKATE_CM, WHEEL_CM } from './layout.gen'
import { type Paint, Shape, SNOW, type Triple, up, v } from './shape'
import { ends } from './wheel'

const SKINS: Record<NonNullable<Shed['skin']>, Paint> = {
    blue: [0.05, 0.16, 0.36, 31],
    maroon: [0.12, 0.03, 0.026, 31],
    black: [0.02, 0.021, 0.024, 31],
    slate: [0.17, 0.21, 0.26, 31],
  },
  STEEL: Paint = [0.3, 0.32, 0.34, 29],
  FRAME: Paint = [0.52, 0.54, 0.56, 29],
  CLAD: Paint = [0.36, 0.39, 0.41, 31],
  PANEL: Paint = [0.1, 0.33, 0.6, 34],
  YELLOW: Paint = [0.524, 0.355, 0.052, 31],
  COLUMN: Paint = [0.03, 0.07, 0.32, 34],
  BROWN: Paint = [0.066, 0.05, 0.045, 34],
  RUST: Paint = [0.13, 0.05, 0.04, 33],
  GLASS: Paint = [0.012, 0.014, 0.042, 30],
  DARK: Paint = [0.05, 0.055, 0.06, 0],
  INK: Paint = [0.03, 0.035, 0.05, 0],
  WHITE: Paint = [0.86, 0.87, 0.88, 32],
  VENT: Paint = [0.068, 0.079, 0.094, 29],
  LIGHT: Paint = [1, 0.87, 0.61, 32]

export function station(m: Shape, map: LiftMap, k: number, close: boolean, reverse?: LiftMap, others: LiftMap[] = []) {
  const s = map.sheds[k]
  const { line, door } = map
  const n = line.length / 3,
    gauge = Math.abs(map.gauge)
  const { on: face } = ends(map, k)
  // Seen from the front of the top station, the lift's right is on the left.
  const o = k ? n * 3 - 3 : 0,
    end = (line[o] - s.x) * face[0] + (line[o + 2] - s.z) * face[1]
  // A long station can surround the first part of the climb.
  // Fit its opening to the cable at the wall.
  const into = (s.long / 2 - end) / map.gap
  const t = Math.max(0, Math.min(n - 1, k ? n - 1 - into : into)),
    i = Math.min(n - 2, Math.floor(t))
  const cable = line[i * 3 + 1] + (line[i * 3 + 4] - line[i * 3 + 1]) * (t - i) - s.floor
  // The other direction uses the same building. Give its
  // passengers the exit on the side they leave from.
  const gate = k ? -door : map.way === 'both' && reverse?.way === 'back' ? -reverse.door : 0
  const across = [-face[1], face[0]]
  if (s.kind !== 'gable' && s.kind !== 'hall') {
    if (s.kind === 'dome') round(m, s, face, across, end, close)
    if (s.kind === 'deck') deck(m, s, face, across, end, gate, close)
    if (s.kind === 'stilts') stilts(m, s, face, across, gauge, close)
    if (s.kind === 'roof') cover(m, s, face, across, close)
    return
  }
  const load = k ? (map.way === 'both' && reverse?.way === 'back' ? reverse : null) : map
  const entries: [number, number, number][] = []
  let rear = [0, 0]
  if (load) {
    const p = platform(load, 0)
    if (p.gate) entries.push([Math.sign(load.gauge), p.gate, 2.38])
  }
  // The gondola across the valley boards in the same hall.
  // Leave an entrance for its queue and an exit past the wheel.
  if (!k && s.kind === 'gable') {
    for (const other of others) {
      const house = other.sheds[0]
      if (house.kind === 'none' && Math.hypot(s.x - house.x, s.z - house.z) < s.long / 2) {
        entries.push([-1, -14.96, 2.8], [-1, 4.3, 2.78])
        rear = backDoor(s, face, across, other)
      }
    }
  }
  shed(m, s, face, across, gauge, end, gate, cable, entries, rear, close)
}

// The crossing cable is oblique to the rear wall. Project its
// centre and both sides of the cars onto that wall. Allow 1.65 m
// either side of a rope for the cabin, ski basket and clearance.
function backDoor(s: Shed, on: number[], right: number[], { line, gauge }: LiftMap) {
  const u = line[0] - s.x,
    v = line[2] - s.z
  const dx = line.at(-3)! - line[0],
    dz = line.at(-1)! - line[2]
  const along = dx * on[0] + dz * on[1],
    across = dx * right[0] + dz * right[1]
  const t = (-s.long / 2 - u * on[0] - v * on[1]) / along
  const mid = u * right[0] + v * right[1] + t * across
  const half = ((Math.abs(gauge) / 2 + 1.65) * Math.hypot(dx, dz)) / Math.abs(along)
  return [half - mid, half + mid]
}

/** A long hall of grey sheets around the end of the lift, open at both ends. The gondola's has a steep pointed front with a
 *  ladder up each edge, a yellow panel and blue columns. */
function shed(
  m: Shape,
  s: Shed,
  on: number[],
  right: number[],
  gauge: number,
  end: number,
  door: number,
  cable: number,
  entries: [number, number, number][],
  rear: number[],
  close: boolean,
) {
  const { x, z, floor, wide, long, kind, sign } = s,
    steep = kind === 'gable',
    // The opening carries both queues as well as both cables.
    // Leave another metre for a board or a hand reaching for a boot.
    GATE = gauge / 2 + SKATE_CM / 100 + 1,
    DOOR = Math.max(5.4, cable + 0.56), // and up to its top
    high = Math.max(s.high, DOOR + 1.46),
    clad: Paint = s.skin === 'black' ? [0.064, 0.071, 0.085, 33] : s.skin ? SKINS[s.skin] : CLAD
  const at = (a: number, y: number, b: number): Triple => [
    x + right[0] * a + on[0] * b,
    floor + y,
    z + right[1] * a + on[1] * b,
  ]
  const w = wide / 2,
    l = long / 2,
    eave = Math.max(DOOR + 0.36, steep ? 6 : s.skin === 'black' && s.high > 11 ? high - 0.21 : high * 0.72),
    // Up to the slope of the roof.
    rise = (a: number) => high - ((high - eave) * Math.abs(a)) / w
  const upright = (a: number, y: number, b: number, x: number, h: number, z: number, p: Paint) =>
    m.box(at(a, y, b), v(x, right), up(h), v(z, on), p)
  const opening = (side: number, b: number) => (b < 0 ? Math.max(GATE, rear[Number(side > 0)]) : GATE)
  // The snow at the downhill corner of King No.3 Six is 5.87 m below the floor.
  const bottom = -6.5
  const head = Math.min(3.6, eave - 0.4)
  const upper = !steep && s.high > 11
  const dark = s.skin === 'black'
  const base: Paint = dark ? INK : [0.185, 0.222, 0.242, 31]
  const trim = steep || !s.skin ? COLUMN : FRAME
  const bays = Math.ceil(long / 2.87)
  for (const side of [-1, 1]) {
    const cuts = entries.filter(([a]) => side === a)
    if (door === side) cuts.push([side, 0, 6.5])
    cuts.sort((a, b) => a[1] - a[2] - b[1] + b[2])
    let from = -l
    const wall = (p: number, q: number, y: number) => {
      if (q <= p) return
      const panel = (low: number, high: number, paint: Paint) =>
        m.face([at(side * w, low, p), at(side * w, low, q), at(side * w, high, q), at(side * w, high, p)], paint)
      if (!close) {
        if (y < 0) {
          m.foot(at(side * w, y, p), at(side * w, y, q))
          panel(y, 0.59, base)
        }
        panel(Math.max(y, 0.59), eave, clad)
        return
      }
      if (y > 0) {
        // Rollers and a guide on the inside of the opening. The
        // narrow lights sit just behind the weather seal.
        const mid = (p + q) / 2
        upright(side * (w - 0.036), head + 0.126, mid, 0.188, 0.139, (q - p) / 2, trim)
        upright(side * (w - 0.24), head + 0.01, mid, 0.093, 0.027, Math.min(0.69, (q - p) * 0.33), LIGHT)
        return
      }
      for (const dir of [-1, 1]) {
        // Put both jambs on the solid side of the door line.
        const z = dir < 0 ? p + 0.115 : q - 0.115
        if (q - p > 0.35) upright(side * (w - 0.103), (head - 0.28) / 2, z, 0.102, (head + 0.34) / 2, 0.115, trim)
      }
      for (let j = 1; j < bays; j++) {
        const z = l * ((2 * j) / bays - 1)
        if (z < p + 0.38 || z > q - 0.38) continue
        upright(side * (w - 0.068), (0.28 + eave) / 2, z, 0.066, (eave - 0.28) / 2, 0.084, VENT)
      }
      // An inset window beside the gate, with a steel sill.
      if (q - p > 3.1) {
        const mid = Math.abs(q - end) > Math.abs(p - end) ? p + 1.6 : q - 1.6
        const x = side * (w + 0.006)
        upright(x, 1.66, mid, 0.002, 0.655, 1.19, GLASS)
        for (const y of [1.01, 2.31]) upright(x, y, mid, 0.006, 0.054, 1.232, FRAME)
        for (const z of [-1.17, 0, 1.17]) upright(x, 1.66, mid + z, 0.006, 0.656, 0.033, FRAME)
      }
    }
    for (const [, centre, half] of cuts) {
      const a = Math.max(from, end + centre - half),
        b = Math.min(l, end + centre + half)
      if (b <= a) continue
      wall(from, a, bottom)
      wall(a, b, head)
      from = b
    }
    wall(from, l, bottom)
    if (!close) {
      // A folded eave with a soft hanging lip. A steep roof sheds
      // most of its snow, leaving a strip along the ridge.
      const end = (t: number, h: number, extra: number) => [
        at(side * (w + 0.51) * t, high + (eave - 0.25 - high) * t + h, -l - extra),
        at(side * (w + 0.51) * t, high + (eave - 0.25 - high) * t + h, l + extra),
      ]
      m.loft([end(1, -0.101, 0.62), end(0, -0.101, 0.62)], DARK)
      const cornice = (t: number, y: number, out: number, bulge: number) => {
        const a = side * t * (w + 0.51),
          h = high + (eave - 0.25 - high) * t + y
        return [
          at(a, h, -l - out),
          at(a, h + bulge, -l * 0.66),
          at(a, h + bulge * 0.54, -l * 0.16),
          at(a, h + bulge * 1.12, l * 0.52),
          at(a, h, l + out),
        ]
      }
      const d = steep ? 0.35 : 1
      m.loft([end(1.0, -0.122, 0.62), end(1.0, 0.068, 0.62), end(0, 0.068, 0.62)], steep ? clad : VENT)
      m.loft(
        [
          cornice(1, 0.044, 0.62, 0.03),
          cornice(1 + 0.016 * d, 0.14 * d, 0.705, 0.07 * d),
          cornice(1.005, 0.34 * d, 0.748, 0.17 * d),
          cornice(0.958, 0.545 * d, 0.646, 0.13 * d),
          cornice(0.7, 0.57 * d, 0.6, 0.24 * d),
          cornice(0, 0.72, 0.56, 0.11),
        ],
        SNOW,
      )
      for (const a of [-1, 1]) {
        const b = a * l
        // Close off the triangle over the cable with sheets of steel.
        const span = opening(side, b)
        m.foot(at(side * span, bottom, b), at(side * w, bottom, b))
        m.face(
          [at(side * span, bottom, b), at(side * w, bottom, b), at(side * w, eave, b), at(side * span, eave, b)],
          clad,
        )
        m.face([at(0, DOOR, b), at(side * span, DOOR, b), at(side * span, rise(span), b), at(0, high, b)], clad)
        const joint = at(side * w, eave, b)
        m.face([at(side * span, eave, b), joint, joint, at(side * span, rise(span), b)], clad)
        const slope = (d: number, h: number, o: number) =>
          at(side * (w + 0.51) * d, high + (eave - 0.25 - high) * d + h, a * (l + o))
        m.face([slope(1, -0.126, 0.62), slope(1, 0.069, 0.62), slope(0, 0.069, 0.62), slope(0, -0.126, 0.62)], VENT)
        m.face(
          [
            slope(1, 0.05, 0.627),
            slope(1.006, 0.348 * d, 0.744),
            slope(0.71, 0.57 * d, 0.613),
            slope(0.71, 0.051, 0.618),
          ],
          SNOW,
        )
        m.face(
          [slope(0.71, 0.051, 0.618), slope(0.71, 0.58 * d, 0.613), slope(0, 0.715, 0.56), slope(0, 0.05, 0.62)],
          SNOW,
        )
      }
      continue
    }
    // Prefabricated rafters stop above the cable at every bay.
    for (let j = 0; j <= bays; j++) {
      const b = (l - 0.32) * ((2 * j) / bays - 1)
      m.bar([at(side * (w - 0.15), eave - 0.23, b), at(0, high - 0.22, b)], 0.107, VENT, 4)
      if (j % 2 === 0) {
        const x = side * GATE * 0.82,
          y = rise(x) - 0.54
        upright(x, y, b, 0.361, 0.067, 0.145, VENT)
        upright(x, y - 0.07, b, 0.325, 0.025, 0.113, LIGHT)
      }
    }
    const edge = (t: number, h: number, b: number) =>
      at(side * (w + 0.48) * (1 - t), eave - 0.23 + (high - eave + 0.23) * t + h, b)
    for (const j of [-1, 1]) {
      const b = j * l
      m.bar([edge(0, -0.09, b + j * 0.621), edge(1, -0.09, b + j * 0.621)], 0.095, FRAME, 4)
      const span = opening(side, b)
      upright(side * (span + 0.113), (DOOR - 0.37) / 2, b - j * 0.1, 0.106, (DOOR + 0.37) / 2, 0.097, trim)
      upright((side * span) / 2, DOOR + 0.142, b - j * 0.098, span / 2 + 0.167, 0.141, 0.182, trim)
      upright(side * (span - 0.024), DOOR + 0.082, b + j * 0.073, 0.103, 0.08, 0.173, LIGHT)
      if (upper) {
        const y = eave - 2.187
        const pane = (wall: boolean, half: number) => {
          const put = (a: number, h: number, w1: number, h1: number, d: number, colour: Paint) => {
            if (wall) upright(side * (w + d), h, a, 0.033, h1, w1, colour)
            else upright(a, h, side * (l + d), w1, h1, 0.033, colour)
          }
          put(0, y, half, 0.845, 0.035, GLASS)
          for (const h of [-0.85, 0.85]) put(0, y + h, half + 0.083, 0.066, 0.094, FRAME)
          const n = Math.ceil((half * 2) / 1.76)
          for (let index = 0; index <= n; index++) put(half * ((2 * index) / n - 1), y, 0.038, 0.87, 0.084, VENT)
        }
        // One row along the side and one across the end.
        if (j > 0) {
          pane(true, l - 0.84)
          pane(false, w - 0.95)
        }
      }
    }
    if (dark && upper && side < 0) {
      // A hoop ladder at the back corner of the Ace upper station.
      // Keep the bottom clear of the passenger gate.
      const a = side * (w - 0.47)
      const foot = 2.76
      for (const x of [a - 0.21, a + 0.21])
        m.bar([at(x, foot, -l - 0.16), at(x, high + 0.77, -l - 0.16)], 0.035, VENT, 5)
      const n = Math.ceil((high - foot) / 0.31)
      for (let i = 0; i < n; i++) {
        const h = foot + ((high - foot) * i) / n
        m.bar([at(a - 0.211, h, -l - 0.16), at(a + 0.211, h, -l - 0.16)], 0.021, FRAME, 4)
        if (i % 4 === 0) {
          const hoop = Array.from({ length: 9 }, (_, j) =>
            at(a + 0.39 * Math.cos((Math.PI * j) / 8), h, -l - 0.1 - 0.573 * Math.sin((Math.PI * j) / 8)),
          )
          m.bar(hoop, 0.033, VENT, 5)
        }
      }
      for (const j of [1, 4, 7]) {
        const x = a + 0.39 * Math.cos((Math.PI * j) / 8),
          z = -l - 0.1 - 0.573 * Math.sin((Math.PI * j) / 8)
        m.bar([at(x, foot, z), at(x, high + 0.3, z)], 0.018, VENT, 4)
      }
    }
    if (steep) {
      // Long roof lights beneath the ridge at Isola. Steel cross
      // pieces leave a dark wedge of glass visible from the valley.
      const b = l + 0.63
      const rim = (k: number, h: number) => edge(k, h, b)
      m.face([rim(0.013, -0.595), rim(0.986, -0.595), rim(0.986, -0.121), rim(0.013, -0.121)], GLASS)
      for (const h of [-0.64, -0.065]) m.bar([edge(0, h, b + 0.051), edge(1, h, b + 0.051)], 0.054, FRAME, 4)
      for (let j = 0; j <= 16; j++)
        m.bar([edge(j / 16, -0.658, b + 0.05), edge(j / 16, -0.04, b + 0.05)], 0.042, FRAME, 4)
      // The blue pillars carry a low awning across the front.
      const mid = (w + GATE) / 2,
        len = (w - GATE) / 2
      upright(side * mid, 2.28, l + 0.42, len, 0.168, 0.96, clad)
      upright(side * mid, 2.551, l + 0.42, len + 0.099, 0.169, 1.01, SNOW)
      for (let j = 0; j < 3; j++) {
        const a = mid + len * (j - 1) * 0.49
        upright(side * a, 1.12, l + 0.004, len * 0.234, 0.865, 0.003, GLASS)
        upright(side * a, 1.12, l + 0.022, 0.026, 0.87, 0.014, FRAME)
        upright(side * a, 1.74, l + 0.022, len * 0.234, 0.023, 0.014, FRAME)
      }
      for (const d of [-0.9, -0.27, 0.27, 0.9]) {
        const a = side * (mid + len * d)
        upright(a, 0.88, l - 0.127, 0.134, 1.36, 0.178, PANEL)
        upright(a, 2.057, l, 0.167, 0.072, 0.077, FRAME)
      }
      const tip = at(0, high + 0.921, l + 0.21)
      if (side === 1) {
        m.bar([tip, at(0, high + 2.142, l + 0.21)], 0.024, FRAME, 6)
        for (let i = 0; i < 6; i++)
          m.bar([at(-0.218, high - 0.28 * i, l + 0.657), at(0.218, high - 0.28 * i, l + 0.657)], 0.029, FRAME, 4)
        for (const a of [-0.217, 0.217])
          m.bar([at(a, high - 0.28 * 5, l + 0.657), at(a, high + 0.81, l + 0.657)], 0.031, FRAME, 5)
      }
    } else if (!upper && w > GATE + 1.35) {
      // Low triangular windows on the corrugated end wall.
      const x = side * (w + GATE) * 0.5
      const u = Math.min((w - GATE) * 0.37, 1.22)
      for (const dir of [-1, 1]) {
        const top = at(x, 2.08, dir * (l + 0.009)),
          l0 = at(x - u, 0.79, dir * (l + 0.009)),
          r0 = at(x + u, 0.79, dir * (l + 0.009))
        m.face([l0, r0, top, top], GLASS)
        m.bar([l0, top, r0, l0], 0.042, FRAME, 4)
        m.bar([at(x, 0.77, dir * (l + 0.016)), top], 0.024, FRAME, 4)
      }
    }
  }
  if (close && (sign || steep)) {
    const [a, y, half, tall] = steep
      ? [(GATE + w) / 2, 4.512, (w - GATE) / 2 - 0.207, 1.615]
      : [
          0,
          DOOR + (upper ? 0.54 : 0.954),
          GATE - 0.218,
          upper ? 0.403 : Math.min(0.805, (rise(GATE) - DOOR) / 2 - 0.084),
        ]
    const out = l + 0.122
    upright(a, y, out, half, tall, 0.071, steep ? YELLOW : s.skin ? INK : PANEL)
    const lines = !steep
      ? [sign]
      : rear[1]
        ? ['EAST MT.', 'CENTER STATION']
        : [sign.slice(0, sign.indexOf('BASE')).trim(), sign.slice(sign.indexOf('BASE'))]
    const size = Math.min(
      tall * (lines.length === 1 ? 0.96 : 0.61),
      (2.02 * half) / Math.max(1, ...lines.map((t) => t.length)),
    )
    lines.forEach((text, i) =>
      m.words(
        text,
        at(a, y + (lines.length > 1 ? (0.5 - i) * size * 1.58 : 0), out + 0.084),
        v(-1, right),
        [0, 1, 0],
        size,
        steep ? INK : WHITE,
        '600 34px Arial, sans-serif',
      ),
    )
  }
}

/** Machinery on a platform of steel that stands out over the slope, with a red-brown hut on it. */
function deck(m: Shape, s: Shed, on: number[], right: number[], end: number, door: number, close: boolean) {
  const at = (a: number, y: number, b: number): Triple => [
    s.x + right[0] * a + on[0] * b,
    s.floor + y,
    s.z + right[1] * a + on[1] * b,
  ]
  const post = (x: number, y: number, b: number, w: number, h: number, l: number, paint: Paint) =>
    m.box(at(x, y, b + end), v(w, right), up(h), v(l, on), paint)
  if (close) {
    // Knee rail and kick plate follow the same opening as the
    // top rail. The two upright ends are padded and marked.
    for (const a of [-5.3, 7.3]) {
      const spans =
        Math.sign(a) === door
          ? [
              [-5.8, -4.8],
              [-0.4, 12.8],
            ]
          : [[-5.8, 12.8]]
      for (const [from, to] of spans) {
        post(a, 0.149, (from + to) / 2, 0.041, 0.092, (to - from) / 2, VENT)
        post(a, 0.566, (from + to) / 2, 0.027, 0.027, (to - from) / 2, STEEL)
      }
    }
    for (const a of [-5, 1, 7]) {
      for (const [from, to] of [
        [-5, 4],
        [4, 12],
      ]) {
        for (const high of [false, true]) {
          m.bar([at(a, high ? -0.54 : -3.24, end + from), at(a, high ? -3.24 : -0.54, end + to)], 0.077, VENT, 4)
        }
      }
      post(a, -0.42, 3.54, 0.21, 0.128, 9.37, VENT)
    }
    for (const a of [4.52, 6.88]) {
      for (const b of [1.12, 4.87]) post(a, 1.31, b, 0.071, 1.27, 0.065, INK)
      for (const y of [0.95, 2.14]) post(a, y, 3, 0.122, 0.061, 1.932, VENT)
      for (const b of [1.81, 3, 4.19]) post(a, 1.56, b, 0.087, 0.58, 0.051, FRAME)
    }
    for (const b of [1.13, 4.87]) {
      for (const y of [0.95, 2.14]) post(5.7, y, b, 1.26, 0.051, 0.096, VENT)
      for (const x of [5.29, 6.11]) post(x, 1.56, b, 0.042, 0.59, 0.071, FRAME)
    }
    post(5.7, 2.449, 1.007, 0.349, 0.052, 0.091, LIGHT)
    return
  }
  m.box(at(1, -0.22, end + 3.5), v(6.4, right), up(0.16), v(9.5, on), DARK)
  for (const a of [-5, 1, 7])
    for (const b of [end - 5, end + 4, end + 12]) m.box(at(a, -4, b), v(0.16, right), up(3.7), v(0.16, on), DARK)
  for (const a of [-5.3, 7.3]) {
    // Leave 2.2 metres either side of the line off the ramp.
    const spans =
      Math.sign(a) === door
        ? [
            [-5.8, -4.8],
            [-0.4, 12.8],
          ]
        : [[-5.8, 12.8]]
    for (const [from, to] of spans) {
      const bays = Math.ceil((to - from) / 2.65)
      m.bar([at(a, 1, end + from), at(a, 1, end + to)], 0.04, STEEL, 6)
      for (let j = 0; j <= bays; j++) {
        const b = end + from + ((to - from) * j) / bays
        m.bar([at(a, 0, b), at(a, 1, b)], 0.04, STEEL, 6)
        if ((j === 0 && from > -1) || (j === bays && to < -1)) m.bar([at(a, 0.05, b), at(a, 0.96, b)], 0.087, YELLOW, 8)
      }
    }
  }
  // A glazed operator's cabin fits between the rope and the rail.
  post(5.7, 0.445, 3, 1.26, 0.506, 1.85, RUST)
  post(5.7, 1.56, 3, 1.184, 0.626, 1.834, GLASS)
  post(5.7, 2.363, 3, 1.265, 0.216, 1.853, RUST)
  post(5.7, 2.581, 3, 1.431, 0.079, 2.02, INK)
  const row = (x: number, h: number, d: number) => [
    at(5.7 - x, h, end + 3 - d),
    at(5.7 + x, h, end + 3 - d),
    at(5.7 + x, h, end + 3 + d),
    at(5.7 - x, h, end + 3 + d),
  ]
  m.loft(
    [row(1.41, 2.633, 2.017), row(1.488, 2.79, 2.093), row(1.375, 3.0, 2.03), row(0.98, 3.197, 1.73)],
    SNOW,
    'solid',
  )
}

// The low brown turn at Isola No.4 has a domed band of glass.
// The spine behind it runs over the rail to the second pier.
function round(m: Shape, s: Shed, on: number[], right: number[], back: number, close: boolean) {
  const at = (a: number, h: number, b: number): Triple => [
    s.x + right[0] * a + on[0] * b,
    s.floor + h,
    s.z + right[1] * a + on[1] * b,
  ]
  const middle = back + WHEEL_CM / 100,
    n = 32
  const rim = (r: number, h: number, i: number) => {
    const a = (2 * Math.PI * i) / n
    return at(r * Math.cos(a), h, middle + r * Math.sin(a))
  }
  const band = (r: number, h: number, bulge = 0) =>
    Array.from({ length: n }, (_, i) => rim(r, h + bulge * Math.sin(0.851 * i), i))
  // Cover the last tyres. Beyond the second pier the rope already
  // climbs through the underside of a full length housing.
  const from = middle + 2.6,
    half = Math.min(s.long / 2 - from, 8.94) / 2,
    mid = from + half
  const strip = (x: number, y: number, d: number) => [
    at(-x, y, from),
    at(x, y, from),
    at(x, y, mid + d),
    at(-x, y, mid + d),
  ]
  if (!close) {
    m.loft([band(4.39, 4.78), band(4.62, 4.84), band(4.95, 5.04), band(5.08, 5.15)], VENT, 'solid')
    m.loft([band(5.06, 5.14), band(5.14, 5.23), band(5.06, 6.12)], BROWN, 'solid')
    m.loft([band(5.076, 6.04), band(5.141, 6.06), band(5.118, 6.23)], FRAME, 'solid')
    m.loft([band(4.92, 6.17), band(4.86, 6.41), band(3.69, 8.05), band(3.57, 8.13)], GLASS, 'tube')
    m.loft([band(3.69, 8.05), band(3.91, 8.22, 0.02), band(3.56, 8.49, 0.05), band(2.42, 8.67, 0.062)], SNOW, 'solid')
    m.loft(
      [
        strip(3.64, 4.82, half - 1.54),
        strip(3.787, 4.875, half - 0.41),
        strip(3.8, 5.125, half + 0.01),
        strip(3.8, 6.12, half + 0.01),
      ],
      BROWN,
      'solid',
    )
    m.loft([strip(3.64, 6.12, half), strip(3.44, 7.36, half - 0.1)], GLASS, 'tube')
    m.loft([strip(3.48, 7.366, half), strip(3.597, 7.63, half + 0.14), strip(3.06, 7.81, half)], SNOW, 'solid')
    return
  }
  m.loft([band(5.134, 5.214), band(5.172, 5.274)], INK, 'tube')
  m.loft([band(5.14, 6.15), band(5.205, 6.201, 0.024), band(5.084, 6.31, 0.063)], SNOW, 'tube')
  for (let i = 0; i < n; i++) {
    const p = rim(4.859, 6.41, i)
    m.bar([rim(4.94, 6.2, i), p, rim(3.697, 8.06, i)], 0.044, VENT, 5)
    if (i % 2 !== 0) continue
    m.bar([rim(3.72, 4.762, i), rim(4.43, 4.79, i)], 0.048, FRAME, 6)
    m.bar([rim(3.9, 4.731, i), rim(4.21, 4.745, i)], 0.045, LIGHT, 6)
  }
  for (const a of [-1, 1]) {
    for (let i = 0; i <= 6; i++) {
      const b = mid + (half - 0.13) * ((2 * i) / 6 - 1)
      m.bar([at(a * 3.646, 6.12, b), at(a * 3.451, 7.37, b)], 0.041, FRAME, 5)
      if (i === 6) continue
      m.box(at(a * 3.14, 4.758, b), v(0.125, right), up(0.07), v(0.225, on), VENT)
      m.box(at(a * 3.14, 4.686, b), v(0.103, right), up(0.02), v(0.173, on), LIGHT)
    }
    m.box(at(a * 3.8, 6.098, mid), v(0.072, right), up(0.045), v(half, on), FRAME)
    if (s.sign) m.words(s.sign, at(a * 3.837, 5.605, mid + 1.23), v(a, on), [0, 1, 0], 0.329, WHITE)
  }
}

/** At the far end of No.4 the roof slopes to one side. */
function stilts(m: Shape, s: Shed, on: number[], right: number[], gauge: number, close: boolean) {
  const { x, z, floor, wide, long, high } = s,
    w = wide / 2,
    l = long / 2,
    at = (a: number, y: number, b: number): Triple => [
      x + right[0] * a + on[0] * b,
      floor + y,
      z + right[1] * a + on[1] * b,
    ]
  const top = (a: number) => high - 1 + (a / w) * 0.8 // the roof leans to one side
  const G = gauge / 2,
    D = 1.81,
    DOOR = 5
  if (close) {
    // Blue lintels carry the doors of the upper station above
    // both lines. Keep their pads outside the moving seats.
    for (const dir of [-1, 1]) {
      const b = dir * (l - 0.162)
      for (const g of [-G, G]) {
        for (const d of [-1, 1]) {
          m.box(at(g + d * (D + 0.144), DOOR / 2, b), v(0.135, right), up(DOOR / 2 + 0.24), v(0.161, on), COLUMN)
          m.box(at(g + d * (D + 0.16), 0.52, b), v(0.136, right), up(0.461), v(0.178, on), YELLOW)
        }
        m.box(at(g, DOOR + 0.189, b + dir * 0.164), v(D + 0.282, right), up(0.16), v(0.264, on), COLUMN)
        m.box(at(g, DOOR + 0.04, b + dir * 0.268), v(0.352, right), up(0.03), v(0.124, on), LIGHT)
      }
      const u = dir * w
      for (const y of [2.93, 4.29]) {
        m.box(at(u, y, 0), v(0.086, right), up(0.067), v(l - 0.52, on), FRAME)
      }
      m.box(at(u, 3.61, 0), v(0.044, right), up(0.651), v(l - 0.54, on), GLASS)
      for (let j = 0; j <= 10; j++) {
        m.box(at(u, 3.61, (l - 0.54) * (j / 5 - 1)), v(0.074, right), up(0.653), v(0.052, on), VENT)
      }
      for (let j = 0; j <= 5; j++) {
        const d = dir * w
        m.bar(
          [at(d, top(d) - 0.16, (l - 0.18) * (j / 2.5 - 1)), at(0, top(0) - 0.16, (l - 0.18) * (j / 2.5 - 1))],
          0.11,
          VENT,
          4,
        )
      }
    }
    return
  }
  for (const side of [-1, 1])
    m.face(
      [at(side * w, -0.4, -l), at(side * w, -0.4, l), at(side * w, top(side * w), l), at(side * w, top(side * w), -l)],
      CLAD,
    )
  const rim = (a: number, y: number, d: number) => [
    at(-a, top(-a) + y, -d),
    at(a, top(a) + y, -d),
    at(a, top(a) + y, d),
    at(-a, top(-a) + y, d),
  ]
  m.loft([rim(w + 0.15, -0.103, l + 0.17), rim(w + 0.41, 0.058, l + 0.52)], VENT, 'solid')
  m.loft(
    [
      rim(w + 0.43, 0.04, l + 0.531),
      rim(w + 0.49, 0.171, l + 0.62),
      rim(w + 0.33, 0.392, l + 0.49),
      rim(w - 0.65, 0.62, l - 0.55),
    ],
    SNOW,
    'solid',
  )
  for (const b of [-l, l]) {
    const spans: [number, number, number][] = [
      [-w, -G - D, -0.4],
      [-G - D, -G + D, DOOR],
      [-G + D, G - D, -0.4],
      [G - D, G + D, DOOR],
      [G + D, w, -0.4],
    ]
    for (const [p, q, y] of spans) m.face([at(p, y, b), at(q, y, b), at(q, top(q), b), at(p, top(p), b)], CLAD)
  }
  // Snow covers the platform, with the supporting steel visible
  // on the downhill side where the ground falls away.
  m.box(at(0, -0.244, 0), v(w, right), up(0.174), v(l, on), VENT)
  for (const b of [-l + 0.5, 0, l - 0.5]) {
    m.box(at(0, -0.519, b), v(w - 0.17, right), up(0.128), v(0.218, on), FRAME)
    for (let a = -w + 0.6; a <= w; a += 2.9) m.box(at(a, -2.52, b), v(0.16, right), up(1.95), v(0.16, on), DARK)
  }
}

// The return on an open pair lift has a short steel visor.
function cover(m: Shape, { x, z, floor, long }: Shed, on: number[], right: number[], close: boolean) {
  const l = long / 2,
    w = 3.63
  const p = (a: number, y: number, b: number): Triple => [
    x + on[0] * b + right[0] * a,
    floor + y,
    z + on[1] * b + right[1] * a,
  ]
  const row = (a: number, h: number, b: number) => [p(a, h, b), p(-a, h, b), p(-a, h, -b), p(a, h, -b)]
  if (!close) {
    m.box(p(0, 1.56, 2.8), v(0.28, right), up(3.54), v(0.34, on), STEEL)
    m.loft(
      [row(w - 0.22, 5.057, l - 0.23), row(w, 5.26, l), row(w, 5.584, l), row(w - 0.13, 5.749, l - 0.128)],
      VENT,
      'solid',
    )
    m.loft(
      [
        row(w - 0.15, 5.73, l - 0.144),
        row(w - 0.068, 5.925, l + 0.048),
        row(w - 0.37, 6.17, l - 0.245),
        row(w - 1.11, 6.276, l - 1.02),
      ],
      SNOW,
      'solid',
    )
    return
  }
  for (const a of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const b = (l - 0.63) * ((2 * i) / 5 - 1)
      m.box(p(a * 1.63, 5.06, b), v(1.63, right), up(0.064), v(0.105, on), STEEL)
      m.box(p(a * 3.192, 4.968, b), v(0.127, right), up(0.039), v(0.212, on), LIGHT)
      m.box(p(a * w, 5.469, b), v(0.021, right), up(0.173), v(0.046, on), FRAME)
    }
    m.bar([p(0, 3.834, 2.83), p(a * 1.848, 5.08, 2.83)], 0.131, VENT, 5)
  }
}
