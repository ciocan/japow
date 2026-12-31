// The return at Grand Hirafu. A fixed steel spine carries the
// casing above the rope. Its lights and window frames share the
// close draw with the entrance, handrails and platform marks.
import { WHEEL_CM } from './layout.gen'
import { platform, type LiftMap } from './resort'
import { type Paint, Shape, SNOW, type Triple, up, v } from './shape'
import { ends } from './wheel'

const dark: Paint = [0.017, 0.021, 0.029, 0],
  seam: Paint = [0.007, 0.01, 0.014, 0],
  edge: Paint = [0.21, 0.244, 0.268, 29],
  rail: Paint = [0.065, 0.08, 0.096, 29],
  glass: Paint = [0.021, 0.034, 0.054, 30],
  light: Paint = [0.95, 0.89, 0.76, 32],
  white: Paint = [0.71, 0.76, 0.8, 34],
  ink: Paint = [0.029, 0.035, 0.043, 34]

/** Dimensions in metres. The wheel is the origin. */
export function canopy(m: Shape, l: LiftMap, k: number, close: boolean) {
  const s = l.sheds[k]
  if (s.kind !== 'pod') return
  const { r, at, on, right, high } = ends(l, k)
  const blue = s.skin === 'blue',
    sloped = s.skin === 'maroon'
  const colour: Paint = blue
    ? [0.018, 0.114, 0.262, 34]
    : sloped
      ? [0.132, 0.024, 0.022, 34]
      : [0.022, 0.025, 0.032, 34]
  const bottom = high + (sloped ? 0.35 : 0.43),
    front = -r - 1.6,
    back = 11.6
  const width = r + (blue ? 1.26 : 1.55)
  const height = sloped ? 2.16 : blue ? 2.61 : 3.26
  const radius = sloped ? 0.3 : blue ? 0.44 : 0.235
  const mid = (front + back) / 2,
    half = (back - front) / 2,
    sill = 0.431
  const point = (a: number, h: number, b: number) => at(a, h + bottom, b)
  const block = (a: number, h: number, b: number, x: number, y: number, d: number, p: Paint) =>
    m.box(point(a, h, b), v(x, right), up(y), v(d, on), p)
  // Rounded corners on the leading edge, straight along the glass.
  const ring = (y: number, x: number, lip = 0, bulge = 0): Triple[] => {
    const result: Triple[] = []
    for (let j = 0; j < 4; j++) {
      const a = j < 1 || j === 3 ? x - radius : radius - x
      const b = mid + (j < 2 ? 1 : -1) * (half + lip - radius)
      for (let i = 0; i < 5; i++) {
        const t = (j + i * 0.25) * Math.PI * 0.5
        result.push(point(a + Math.cos(t) * radius, y + bulge * Math.sin(5.3 * t + 0.57), b + Math.sin(t) * radius))
      }
    }
    return result
  }
  const face = width - (sloped ? 0.96 : blue ? 0.66 : 0.24),
    end = height - (sloped || blue ? 0.48 : 0.73)
  if (!close) {
    // A turned-under lip, an inset ribbon of glazing and a top cap.
    m.loft(
      [ring(0, width - 0.42, -0.19), ring(0.075, width - 0.17, -0.07), ring(0.22, width), ring(0.36, width)],
      sloped ? dark : white,
      'solid',
    )
    m.loft([ring(0.355, width - 0.025), ring(sill, width - 0.028), ring(0.467, width - 0.073, -0.026)], ink, 'tube')
    m.loft(
      [ring(0.46, width - 0.082, -0.024), ring(0.77, width - 0.07, -0.024), ring(end, face, -0.024)],
      glass,
      'tube',
    )
    m.loft(
      [
        ring(end - 0.012, face + 0.046),
        ring(end + 0.092, face + 0.036),
        ring(height - 0.093, face - 0.023),
        ring(height, face - 0.13, -0.056),
      ],
      colour,
      'solid',
    )
    m.loft(
      [
        ring(height - 0.02, face - 0.064, -0.048),
        ring(height + 0.072, face - 0.018, -0.028, 0.04),
        ring(height + 0.24, face - 0.27, -0.24, 0.088),
        ring(height + 0.325, face - 0.78, -0.67, 0.04),
      ],
      SNOW,
      'solid',
    )
    // A sealed fascia at King. Ace has windows above the queue.
    for (const dir of [-1, 1]) {
      const z = mid + dir * half
      if (blue) block(0, (height + 0.33) * 0.5, z, face - 0.17, (height - 0.39) * 0.5, 0.04, [0.018, 0.027, 0.039, 31])
      else if (!sloped) block(0, height - 0.383, z, face - 0.21, 0.344, 0.064, colour)
    }
    block(0, -0.074, 5.08, 0.245, 0.102, 5.51, rail)
    block(0, -0.29, 10.05, 0.26, 0.3, 0.23, edge)
    return
  }
  for (const dir of [-1, 1]) {
    const z = mid + dir * half
    if (s.sign) {
      const tall = Math.min(blue ? 0.71 : 0.38, (1.87 * (face - 0.47)) / s.sign.length)
      m.words(
        s.sign,
        point(0, blue ? height * 0.59 : height - 0.366, z + dir * 0.089),
        v(-dir, right),
        [0, 1, 0],
        tall,
        light,
        '600 34px Arial, sans-serif',
      )
    }
    const span = face - 0.43,
      n = sloped ? 5 : 7
    // The end posts stand proud of the seals. The glass sits back.
    for (let i = 0; i <= n; i++) {
      if (blue && i && i !== n) continue
      const x = span * ((2 * i) / n - 1),
        outside = i === 0 || i === n
      block(
        x,
        (end + 0.466) * 0.5,
        z + dir * 0.019,
        outside ? (sloped ? 0.105 : 0.179) : 0.029,
        (end - 0.441) * 0.5,
        0.053,
        outside ? ink : rail,
      )
      if (!outside) block(x, (end + 0.466) * 0.5, z + dir * 0.078, 0.009, (end - 0.456) * 0.5, 0.006, edge)
    }
    for (const y of [0.44, end]) {
      block(0, y, z + dir * 0.042, span + 0.11, 0.039, 0.037, seam)
      block(0, y + 0.031, z + dir * 0.071, span + 0.12, 0.012, 0.026, edge)
    }
    // Tabs by each mullion hold the curved panes along the sides.
    const bays = Math.ceil((2 * half - 1) / 1.53)
    for (let j = 0; j <= bays; j++) {
      const b = front + 0.51 + ((2 * half - 1.02) * j) / bays
      const foot = point(dir * (width - 0.046), sill + 0.003, b)
      const turn = point(dir * (width - 0.031), 0.774, b)
      const head = point(dir * (face + 0.04), end, b)
      m.bar([foot, turn, head], 0.036, blue ? white : rail, 6)
      block(dir * (width - 0.027), 0.51, b, 0.04, 0.063, 0.071, edge)
      if (!blue && !sloped && j < bays) {
        // The side windows show a diagonal brace in each bay.
        const u = (2 * half - 1.02) / bays
        const here = point(dir * (width - 0.016), 0.78, b + (j % 2 ? u - 0.08 : 0.08))
        const there = point(dir * (face + 0.019), end - 0.05, b + (j % 2 ? 0.08 : u - 0.08))
        m.bar([here, there], 0.032, [0.025, 0.04, 0.065, 30], 4)
        block(dir * (face + 0.062), end - 0.22, b + 0.19, 0.024, 0.021, 0.057, light)
      }
    }
    block(dir * (width - 0.015), 0.39, mid, 0.031, 0.067, half - 0.33, colour)
    for (let j = 0; j < 8; j++) {
      const b = mid + (j - 3.5) * 1.84
      block(dir * (width - 0.53), -0.028, b, 0.141, 0.064, 0.272, rail)
      block(dir * (width - 0.53), -0.099, b, 0.089, 0.012, 0.209, light)
    }
    // The cross members stop just inside the rolled lip.
    for (let j = 0; j < 7; j++) {
      const b = front + 1.24 + (j * (2 * half - 2.48)) / 6
      block(dir * (width - 0.5) * 0.51, -0.036, b, (width - 0.5) * 0.49, 0.045, 0.068, rail)
    }
  }
}

// The operator can see both the line and the queue. The window
// sill, roof and door share the footprint used by game/station.
export function booth(m: Shape, l: LiftMap, k: number, close: boolean) {
  const [a, b] = platform(l, k).hut
  if (!a) return
  const { at, on, right, centre } = ends(l, k)
  const s = l.sheds[k]
  const low = s.floor - centre[1]
  const modern = s.kind === 'pod'
  const board: Paint = modern
    ? [0.068, 0.078, 0.09, 31]
    : s.kind === 'dome'
      ? [0.22, 0.195, 0.161, 31]
      : [0.185, 0.104, 0.062, 33]
  const beam: Paint = modern ? ink : [0.062, 0.034, 0.02, 25]
  const post: Paint = modern ? ink : [0.062, 0.034, 0.02, 28]
  const sash: Paint = modern ? edge : [0.3, 0.23, 0.15, 25]
  const stile: Paint = modern ? edge : [0.3, 0.23, 0.15, 28]
  const pos = (x: number, y: number, z: number) => at(a + x, low + y, b + z - WHEEL_CM / 100)
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, p: Paint) =>
    m.box(pos(x, y, z), v(w, right), up(h), v(d, on), p)
  const eave = 2.74,
    rise = modern ? 0.19 : 1.04
  if (!close) {
    // Steps in the walls expose the outer corners of the timbers.
    box(0, -0.46, 0, 1.638, 1.36, 2.071, beam)
    const x = 1.687,
      z = 2.137
    box(0, 0.39, 0, x, 0.551, z, board)
    for (const side of [-1, 1]) {
      m.foot(pos(side * x, 0, -z), pos(side * x, 0, z))
      m.foot(pos(-x, 0, side * z), pos(x, 0, side * z))
    }
    box(0, 0.2, 0, 1.698, 0.091, 2.144, beam)
    box(0, 1.592, 0, 1.633, 0.661, 2.132, glass)
    box(0, 2.41, 0, 1.677, 0.17, 2.172, board)
    box(0, 2.56, 0, 1.791, 0.064, 2.29, beam)
    for (const dir of [-1, 1]) {
      const head = pos(0, eave + rise - 0.06, dir * 2.176)
      m.face([pos(-1.69, 2.55, dir * 2.176), pos(1.69, 2.55, dir * 2.176), head, head], board)
      for (const end of [-1, 1]) {
        box(dir * 1.584, 1.42, end * 2.081, 0.109, 1.164, 0.109, post)
      }
      const top = (t: number, y: number, z: number) => pos(t * dir * 2.052, eave + rise * (1 - t) + y, z)
      const row = (t: number, y: number, h: number) => [top(t, y, h), top(t, y, -h)]
      m.loft([row(0, -0.076, 2.524), row(1, -0.076, 2.524), row(1, 0.052, 2.524), row(0, 0.052, 2.524)], beam)
      // Let the winter cap round off at the lip. The gable at the
      // ridge stays full even when the wind scours the outer edge.
      const band = (k: number, h: number, half: number) => [
        top(k, h - 0.04, half),
        top(k, h, 0.68),
        top(k, h + 0.021, -0.59),
        top(k, h - 0.023, -half),
      ]
      m.loft(
        [
          band(1, 0.027, 2.51),
          band(1.055, 0.128, 2.58),
          band(1.022, 0.244, 2.6),
          band(0.92, 0.378, 2.52),
          band(0, 0.47, 2.43),
        ],
        SNOW,
      )
      for (const end of [-1, 1]) {
        const lip = pos(dir * 2.052, eave - 0.066, end * 2.522)
        m.face(
          [pos(0, eave + rise - 0.067, end * 2.522), lip, top(1, 0.2, end * 2.558), top(0, 0.41, end * 2.429)],
          beam,
        )
        m.face(
          [
            top(0, 0.06, end * 2.536),
            top(1.044, 0.088, end * 2.585),
            top(0.92, 0.34, end * 2.518),
            top(0, 0.455, end * 2.428),
          ],
          SNOW,
        )
      }
    }
    return
  }
  for (const side of [-1, 1]) {
    for (const y of [0.945, 2.201]) {
      box(side * 1.653, y, 0, 0.063, 0.05, 2.19, sash)
      box(0, y, side * 2.133, 1.59, 0.05, 0.051, sash)
    }
    // Sliding window latches and a narrow corner blind.
    for (const z of [-1.22, -0.03, 1.22]) box(side * 1.656, 1.57, z, 0.043, 0.615, 0.033, stile)
    for (const x of [-0.57, 0.57]) box(x, 1.57, side * 2.147, 0.036, 0.615, 0.039, stile)
    box(0, 2.107, side * 2.145, 1.49, 0.059, 0.021, rail)
    box(0, 2.491, side * 2.353, 0.292, 0.034, 0.055, light)
    // Slotted vent below the sill. Keep the handle clear.
    for (const x of [-1.17, 1.17]) {
      box(x, 0.62, side * 2.14, 0.229, 0.166, 0.019, beam)
      for (let j = 0; j < 4; j++) box(x, 0.735 - j * 0.071, side * 2.169, 0.197, 0.013, 0.012, sash)
    }
    for (const x of [-0.23, 1.17]) box(x, 2.45, side * 2.32, 0.052, 0.082, 0.14, beam)
    if (!modern) {
      for (const z of [-2.32, -1.2, 0, 1.2, 2.32]) {
        m.bar([pos(side * 1.463, 2.901, z), pos(side * 2.024, 2.6, z)], 0.067, beam, 4)
        m.bar([pos(side * 1.66, 2.336, z * 0.9), pos(side * 1.94, 2.622, z)], 0.055, board, 4)
      }
    }
  }
  // One service door on the back of the hut, opposite the wheel.
  const away = b > 0 ? Math.sign(a) : 0
  const door = (x: number, y: number, z: number, w: number, h: number, d: number, p: Paint) => {
    if (away) box(away * (1.696 + 0.28 * z), y, x, d * 0.28, h, w, p)
    else box(x, y, -2.155 - z * 0.246, w, h, d * 0.246, p)
  }
  door(0, 1.22, 0.034, 0.545, 1.1, 0.025, beam)
  door(0, 1.22, 0.062, 0.489, 1.043, 0.009, board)
  door(0, 1.575, 0.076, 0.386, 0.504, 0.014, rail)
  door(0, 1.575, 0.093, 0.348, 0.47, 0.008, glass)
  door(0.391, 0.924, 0.115, 0.029, 0.146, 0.028, white)
  door(0.327, 0.982, 0.152, 0.093, 0.021, 0.022, edge)
}
