// The cable is at the origin. A chair faces -Z. All lengths are in metres.
import { PAIR, QUAD, SINGLE, type Look } from './resort'
import { type Paint, Shape, type Triple, up } from './shape'

const STEEL: Paint = [0.46, 0.52, 0.61, 40],
  BRIGHT: Paint = [0.67, 0.73, 0.79, 40],
  CAST: Paint = [0.16, 0.19, 0.23, 40],
  GRIP: Paint = [0.168, 0.192, 0.216, 37],
  TRAY: Paint = [0.25, 0.3, 0.38, 40],
  SEAT: Paint = [0.032, 0.047, 0.068, 41],
  BACK: Paint = [0.023, 0.034, 0.054, 41],
  RUBBER: Paint = [0.013, 0.017, 0.022, 42],
  RED: Paint = [0.52, 0.018, 0.021, 43],
  WHITE: Paint = [0.82, 0.855, 0.9, 43]

// Sections from the cushion study. The rounded nose clears the shins.
// Raise the outside edges and dish the middle under each passenger.
const pan = [
  [0.013, 0.03],
  [0.022, 0.068],
  [0.054, 0.079],
  [0.115, 0.075],
  [0.199, 0.07],
  [0.3, 0.073],
  [0.37, 0.074],
  [0.403, 0.06],
  [0.412, 0.035],
  [0.401, 0.018],
  [0.32, 0.006],
  [0.176, 0],
  [0.057, 0.006],
  [0.021, 0.014],
]
const rest = [
  [0.429, 0.172],
  [0.431, 0.224],
  [0.44, 0.261],
  [0.455, 0.272],
  [0.49, 0.27],
  [0.5034, 0.25],
  [0.4925, 0.18],
  [0.478, 0.163],
  [0.442, 0.161],
]
const edges = [
  [-1, 0.77, 0.004],
  [-0.977, 0.93, 0.006],
  [-0.917, 1, 0.006],
  [-0.68, 1, 0.002],
  [0, 1, 0],
  [0.68, 1, 0.002],
  [0.917, 1, 0.006],
  [0.977, 0.93, 0.006],
  [1, 0.77, 0.004],
]

function pad(m: Shape, x: number, w: number, y: number, paint: Paint, back: boolean) {
  const shape = back ? rest : pan,
    mid = back ? 0.216 : 0.038,
    depth = back ? 0.465 : 0.211
  m.loft(
    edges.map(([l, t, h]) =>
      shape.map(([z, v]): Triple => [
        x + l * w,
        y + mid + (v - mid) * t + (!back && v > mid ? h : 0),
        depth + (z - depth) * t - (back && z < depth ? h : 0),
      ]),
    ),
    paint,
    'solid',
  )
}

function bolt(m: Shape, x: number, y: number, z: number, w: number, r: number, paint: Paint) {
  const ring = (a: number, b: number) =>
    Array.from({ length: 8 }, (_, i): Triple => [
      x + a,
      y + b * Math.cos((i * Math.PI) / 4),
      z + b * Math.sin((i * Math.PI) / 4),
    ])
  m.loft([ring(-w, r), ring(w, r)], paint, 'solid')
}

// The jaw keeps both running faces of the rope clear. The hanger
// drops outside the wheels, to the left on a left-running line.
export function grip(m: Shape, fine: boolean, hand: number, fixed = false) {
  const jaw: Paint = [0.41, 0.481, 0.557, 37],
    tread: Paint = [0.014, 0.016, 0.024, 37]
  const x = 0.228 * hand
  m.bar(
    [
      [0, 0, 0],
      [x, 0, 0],
    ],
    0.016,
    jaw,
    fine ? 8 : 4,
  )
  if (!fine) return
  const side = 0.047 * hand
  for (const s of [-1, 1]) {
    const a = side * s
    m.bar(
      [
        [a, 0, -0.074],
        [a, 0, 0.074],
      ],
      0.014,
      GRIP,
      7,
    )
  }
  m.box([0.149 * hand, 0, 0], [0.083, 0, 0], up(0.043), [0, 0, 0.065], GRIP, 0.86)
  bolt(m, x, 0, 0, 0.065, 0.079, jaw)
  bolt(m, x, 0, 0, 0.081, 0.043, GRIP)
  if (fixed) return
  for (const s of [-1, 1]) {
    const z = 0.139 * s
    m.bar(
      [
        [0.146 * hand, 0, z * 0.28],
        [0.175 * hand, 0.035, z],
        [0.19 * hand, 0.066, z * 1.65],
      ],
      0.032,
      GRIP,
      7,
    )
    bolt(m, 0.197 * hand, 0.066, z * 1.65, 0.029, 0.084, tread)
    bolt(m, 0.227 * hand, 0.066, z * 1.65, 0.013, 0.041, jaw)
    bolt(m, 0.228 * hand, 0, 0.039 * s, 0.087, 0.013, jaw)
  }
}

// King No.4 has a short fixed grip and one cranked post.
// Its padded square sits on a red pan with a rail underneath.
function single(w: number, fine: boolean, hand: number) {
  const m = new Shape(),
    sides = fine ? 9 : 4
  const post: Triple[] = [
    [0.228 * hand, 0, 0],
    [0.228 * hand, -0.47, 0],
    [0.189 * hand, -0.55, 0],
    [0.03 * hand, -0.729, 0],
    [0, -0.8, 0],
    [0.009, -0.866, 0],
    [0.038, -0.923, 0],
    [0.087, -0.968, 0],
    [0.258, -1.087, 0],
    [0.304, -1.134, 0],
    [0.334, -1.19, 0],
    [0.347, -1.26, 0],
    [0.347, -2.556, 0],
    [0.347, -3.382, 0],
    [0.333, -3.454, 0.008],
    [0.298, -3.511, 0.028],
    [0.245, -3.535, 0.044],
    [-0.185, -3.535, 0.044],
  ]
  m.bar(fine ? post : [post[0], post[1], post[4], post[11], post[12], post[13], post[15], post[17]], 0.027, CAST, sides)
  grip(m, fine, hand, true)
  if (fine) {
    m.bar(
      [
        [0.228 * hand, -0.025, 0],
        [0.228 * hand, -0.235, 0],
      ],
      0.039,
      TRAY,
      9,
    )
    bolt(m, 0.228 * hand, -0.107, 0, 0.05, 0.023, BRIGHT)
    m.bar(
      [
        [0.347, -2.36, 0],
        [0.347, -3.08, 0],
      ],
      0.032,
      RUBBER,
      10,
    )
    m.bar(
      [
        [0.347, -2.31, 0],
        [0.347, -2.36, 0],
      ],
      0.032,
      WHITE,
      10,
    )
    m.bar(
      [
        [0.347, -3.4, 0],
        [0.345, -3.443, 0.223],
        [0.302, -3.482, 0.308],
        [0.227, -3.494, 0.363],
        [-0.196, -3.494, 0.363],
      ],
      0.018,
      STEEL,
      7,
    )
    for (const x of [-0.178, 0.197])
      m.bar(
        [
          [x, -3.499, 0.038],
          [x, -3.494, 0.374],
        ],
        0.016,
        STEEL,
        6,
      )
    pad(m, 0, w - 0.012, -3.43, SEAT, false)
    m.box([0, -3.452, 0.212], [w - 0.023, 0, 0], up(0.022), [0, 0, 0.201], RED, 1.02)
    m.box([0, -3.45, 0.418], [0.066, 0, 0], up(0.021), [0, 0, 0.003], WHITE)
  } else {
    m.box([0, -3.398, 0.214], [w - 0.012, 0, 0], up(0.04), [0, 0, 0.199], SEAT)
    m.box([0, -3.451, 0.212], [w - 0.023, 0, 0], up(0.023), [0, 0, 0.201], RED)
  }
  return m
}

// The pivot is 84 cm above the board. The round grip stays between
// the palm and fingertips as the bar swings in carrier.vert.glsl.
function restraint(m: Shape, side: number, n: number, fine: boolean) {
  const rod: Paint = [0.52, 0.55, 0.6, 46],
    foam: Paint = [0.018, 0.022, 0.031, 47]
  const x = side + 0.078
  const arm: Triple[] = [
    [x, -2.9, 0.55],
    [x, -2.916, 0.08],
    [x, -2.936, -0.195],
    [x - 0.007, -2.938, -0.238],
    [x - 0.032, -2.94, -0.279],
    [x - 0.073, -2.94, -0.299],
    [x - 0.121, -2.94, -0.304],
  ]
  const path = fine ? arm : [arm[0], arm[2], arm[5]]
  m.bar([...path, ...path.toReversed().map(([a, b, c]): Triple => [-a, b, c])], 0.017, rod, fine ? 8 : 4)
  if (!fine) return
  for (const s of [-1, 1]) {
    bolt(m, s * (side + 0.036), -2.9, 0.55, 0.047, 0.059, CAST)
    bolt(m, s * x, -2.9, 0.55, 0.028, 0.04, STEEL)
    bolt(m, s * (x + 0.031), -2.9, 0.55, 0.011, 0.022, BRIGHT)
  }
  for (let i = 0; i < n; i++) {
    const centre = (2 * i - n + 1) * 0.28
    m.bar(
      [
        [centre - 0.112, -2.94, -0.304],
        [centre + 0.112, -2.94, -0.304],
      ],
      0.032,
      foam,
      9,
    )
    m.bar(
      [
        [centre - 0.086, -2.94, -0.304],
        [centre - 0.019, -3.04, -0.286],
        [centre + 0.019, -3.04, -0.286],
        [centre + 0.086, -2.94, -0.304],
      ],
      0.009,
      rod,
      6,
    )
  }
}

// A fixed rear window and a visor that swings up over it.
// The two curved panes have the same centre at the hinge.
// The bar has a second, lower pivot behind the first one.
function hood(m: Shape, w: number, colour: Exclude<Look['hood'], 'none'>, fine: boolean, panes?: Shape) {
  const panel: Paint =
    colour === 'smoke'
      ? [0.041, 0.053, 0.069, 43]
      : colour === 'cream'
        ? [0.69, 0.67, 0.53, 43]
        : [0.75, 0.79, 0.84, 43]
  const trim: Paint = [0.012, 0.018, 0.023, 45]
  const glass = panes ?? m
  const rear: Paint = [0.053, 0.081, 0.101, panes ? 71 : 39]
  const front: Paint =
    colour === 'smoke' ? [0.049, 0.074, 0.098, panes ? 76 : 44] : [0.129, 0.149, 0.154, panes ? 76 : 44]
  const wide = w + 0.162,
    pin = 0.184,
    y = -2.84
  if (!fine) {
    const row = (height: number, depth: number): Triple[] => [
      [-wide, height, depth + 0.019],
      [0, height, depth],
      [wide, height, depth + 0.019],
    ]
    m.loft([row(-3.241, 0.655), row(-3.21, 0.678), row(-3.176, 0.701)], panel)
    m.loft([row(-3.176, 0.701), row(-2.817, 1.016), row(-2.279, 0.794), row(-2.016, 0.366), row(-2.012, 0.131)], rear)
    const edge = (t: number) => row(y + 0.958 * Math.sin(t), pin - 0.958 * Math.cos(t))
    m.loft([-0.134, 0.295, 0.813, 1.194, 1.57].map(edge), front)
    for (const s of [-1, 1]) {
      const cheek = (t: number) => edge(t)[s > 0 ? 2 : 0]
      m.face([[s * wide, y, pin], cheek(-0.134), cheek(0.76), cheek(1.57)], front)
      m.face(
        [
          [s * wide, y, pin],
          [s * wide, -2.817, 1.016],
          [s * wide, -2.279, 0.794],
          [s * wide, -2.015, 0.15],
        ],
        rear,
      )
    }
    return
  }
  // Roll each window around the corners. The last few cm turn
  // sharply into the flat triangular cheek at each end of the seat.
  const span = [-1, -0.995, -0.983, -0.96, -0.92, -0.78, -0.46, 0, 0.46, 0.78, 0.92, 0.96, 0.983, 0.995, 1]
  function glassBand(moving: boolean) {
    const radius = moving ? 0.965 : 0.841
    const lo = moving ? -0.135 : 1.55,
      hi = moving ? 1.57 : 3.076
    const paint = moving ? front : rear,
      rubber = moving ? trim : RUBBER
    const spoke = (a: number, t: number): Triple => {
      const end = Math.abs(a)
      const f = Math.max(0, (end - 0.92) / 0.08)
      const r = radius - 0.027 * a * a - 0.051 * (1 - Math.sqrt(Math.max(0, 1 - f * f)))
      const x = (moving ? wide : wide - 0.03) * a
      return [x, y + r * Math.sin(t), pin - r * Math.cos(t)]
    }
    const arc = Array.from({ length: 13 }, (_, i) => lo + (i * (hi - lo)) / 12)
    const rows = arc.map((t) => span.map((a) => spoke(a, t)))
    glass.loft(rows, paint)
    for (const s of [-1, 1]) {
      const x = s * (moving ? wide : wide - 0.03)
      const pivot = (t: number): Triple => [x, y + 0.059 * Math.sin(t), pin - 0.059 * Math.cos(t)]
      const edge = arc.map((t) => spoke(s, t))
      glass.loft(
        arc.map((t, i) => [pivot(t), edge[i]]),
        paint,
      )
      m.bar(edge, 0.012, rubber, 6)
      m.bar([pivot(lo), edge[0]], moving ? 0.016 : 0.009, rubber, 7)
      m.bar([pivot(hi), edge.at(-1)!], 0.01, rubber, 6)
    }
    m.bar(rows[0], moving ? 0.015 : 0.009, rubber, 7)
    if (moving) m.bar(rows.at(-1)!, 0.007, rubber, 7)
    return rows.at(-1)!
  }
  const sill = glassBand(false)
  glassBand(true)
  // A low fascia behind the back pads. Leave an open slot
  // under the centre and sweep each end down to its bracket.
  const skirt = (a: number, t: number): Triple => {
    const f = Math.max(0, (Math.abs(a) - 0.46) / 0.54)
    return [a * (wide - 0.03), -3.241 + 0.065 * t - 0.172 * f * f * (1 - 0.45 * t), 0.655 + 0.046 * t - 0.025 * a * a]
  }
  m.loft(
    [0, 0.12, 0.87, 1].map((t) => span.map((a) => skirt(a, t))),
    panel,
  )
  m.bar(
    span.map((a) => skirt(a, 0)),
    0.008,
    RUBBER,
    7,
  )
  m.bar(
    span.map((a) => skirt(a, 1)),
    0.008,
    CAST,
    7,
  )
  glass.loft(
    [
      span.map((a) => skirt(a, 1)),
      span.map((a) => [a * (wide - 0.03), -3.072, 0.858 - 0.057 * a * a] as Triple),
      span.map((a) => [a * (wide - 0.03), -2.95, 0.957 - 0.062 * a * a] as Triple),
      sill,
    ],
    rear,
  )
  for (const s of [-1, 1]) {
    const support = s * (w - 0.144)
    m.bar([[support, -3.454, 0.366], [support, -3.452, 0.585], skirt(support / (wide - 0.03), 0.36)], 0.015, CAST, 6)
    const x = s * (w + 0.214)
    m.bar(
      [
        [x, -2.842, 0.596],
        [x, -2.84, pin],
      ],
      0.024,
      CAST,
      8,
    )
    bolt(m, s * (w + 0.171), y, pin, 0.048, 0.045, STEEL)
    bolt(m, s * (w + 0.22), y, pin, 0.01, 0.038, CAST)
    bolt(m, s * (w + 0.231), y, pin, 0.007, 0.021, BRIGHT)
    bolt(m, s * (w + 0.176), -2.9, 0.55, 0.042, 0.04, CAST)
    const reflect = (a: number, t: number): Triple => {
      const [x, h, z] = skirt(s * a, t)
      return [x, h, z + 0.006]
    }
    m.face([reflect(0.675, 0.28), reflect(0.852, 0.28), reflect(0.852, 0.7), reflect(0.675, 0.7)], RED)
  }
}

// The cross tube sits above a standing rider's helmet. Both sides
// turn into runners under the pan. The foot of the hanger sits aft.
export function chair(w: number, seat: number, fine: boolean, cover: Look['hood'] = 'none', panes?: Shape, hand = 1) {
  if (seat === SINGLE) return single(w, fine, hand)
  const m = new Shape(),
    n = seat === QUAD ? 4 : seat === PAIR ? 2 : 6,
    side = w + 0.027,
    sides = fine ? 9 : 3
  grip(m, fine, hand)
  // Keep the outline of both rollers beyond 38 m. The single chair has a fixed grip.
  if (!fine) {
    const x = 0.19 * hand,
      z = 0.29 * hand
    m.bar(
      [
        [x, 0.05, -z],
        [x, 0.05, z],
      ],
      0.089,
      GRIP,
      3,
    )
  }
  restraint(m, side, n, fine)
  const neck: Triple[] = [
    [0.228 * hand, -0.02, 0],
    [0.228 * hand, -0.377, 0.004],
    [0.214 * hand, -0.516, 0.052],
    [0.061 * hand, -0.744, 0.152],
    [0, -1.02, 0.358],
    [0, -1.178, 0.51],
    [0, -1.29, 0.591],
    [0, -1.45, 0.63],
    [0, -1.76, 0.63],
  ]
  m.bar(fine ? neck : [neck[0], neck[2], neck[6], neck[8]], 0.054, STEEL, sides)
  // Mounting saddle, bearing and clamp.
  if (fine) {
    bolt(m, 0.228 * hand, -0.109, 0, 0.109, 0.066, TRAY)
    bolt(m, 0.228 * hand, -0.109, 0, 0.123, 0.031, BRIGHT)
    m.box([0, -1.716, 0.615], [0.124, 0, 0], up(0.096), [0, 0, 0.079], CAST, 0.78)
    m.bar(
      [
        [0, -1.48, 0.63],
        [0, -1.693, 0.63],
      ],
      0.071,
      BRIGHT,
      10,
    )
    m.box([0, -1.715, 0.526], [0.148, 0, 0], up(0.089), [0, 0, 0.008], WHITE)
    m.box([0, -1.657, 0.516], [0.146, 0, 0], up(0.026), [0, 0, 0.003], RED)
    for (const s of [-1, 1]) {
      m.bar(
        [
          [s * 0.104, -1.725, 0.51],
          [s * 0.104, -1.725, 0.704],
        ],
        0.013,
        STEEL,
        6,
      )
    }
  }
  const corner = Math.min(0.22, w * 0.36)
  const arm: Triple[] = [
    [side, -3.471, 0.045],
    [side, -3.469, 0.36],
    [side, -3.46, 0.41],
    [side, -3.433, 0.452],
    [side, -3.385, 0.481],
    [side, -3.244, 0.516],
    [side, -2.974, 0.557],
    [side, -2.829, 0.585],
    [side, -2.72, 0.6],
    [side, -2.19, 0.625],
    [side, -1.76 - corner, 0.63],
  ]
  for (let i = 1; i <= 5; i++) {
    const a = (i * Math.PI) / 10
    arm.push([side - corner * (1 - Math.cos(a)), -1.76 - corner * (1 - Math.sin(a)), 0.63])
  }
  if (cover !== 'none') {
    // The visor nests between the arms of the hanger.
    for (let i = 4; i < arm.length; i++) arm[i][0] += i === 4 ? 0.049 : i === 5 ? 0.14 : 0.187
    hood(m, w, cover, fine, panes)
  }
  const bow = fine ? arm : [arm[0], arm[3], arm[10], arm[13], arm[15]]
  m.bar([...bow, ...bow.toReversed().map(([x, y, z]): Triple => [-x, y, z])], 0.019, STEEL, sides)
  for (const s of [-1, 1]) {
    const x = s * side
    const path: Triple[] = [
      [x, -2.943, 0.572],
      [x, -2.949, 0.027],
      [x, -2.956, -0.019],
      [x, -2.983, -0.052],
      [x, -3.026, -0.058],
      [x, -3.471, 0.046],
    ]
    m.bar(fine ? path : [path[0], path[4], path[5]], 0.017, STEEL, fine ? 7 : 3)
    if (fine) {
      m.bar(
        [
          [x, -2.944, 0.419],
          [x, -2.949, 0.051],
        ],
        0.028,
        RUBBER,
        10,
      )
      bolt(m, x, -3.459, 0.046, 0.038, 0.041, CAST)
      bolt(m, x, -3.459, 0.046, 0.047, 0.019, BRIGHT)
    }
  }
  for (const z of [0.044, 0.371])
    m.bar(
      [
        [-side, -3.471, z],
        [side, -3.471, z],
      ],
      0.023,
      STEEL,
      sides,
    )
  // The top of the cushion under the hips is 3.36 m below the cable.
  m.bar(
    [
      [-side, -3.2, 0.556],
      [side, -3.2, 0.556],
    ],
    0.029,
    STEEL,
    sides,
  )
  if (fine) {
    const width = (w - 0.007) / n
    for (let i = 0; i < n; i++) {
      const x = width * (i * 2 - n + 1)
      pad(m, x, width - 0.006, -3.43, SEAT, false)
      pad(m, x, width - 0.008, -3.43, BACK, true)
      m.box([x, -3.441, 0.212], [width - 0.019, 0, 0], up(0.011), [0, 0, 0.192], TRAY)
      m.box([x, -3.215, 0.5081], [width - 0.038, 0, 0], [0, 0.034, 0.00528], [0, 0, 0.01], TRAY)
    }
    const ends = Math.max(1, n / 2)
    for (let i = 0; i <= ends; i++) {
      const x = ((2 * i) / ends - 1) * (w - 0.075)
      m.bar(
        [
          [x, -3.46, 0.356],
          [x, -3.454, 0.442],
          [x, -3.437, 0.476],
          [x, -3.391, 0.526],
          [x, -3.18, 0.556],
        ],
        0.017,
        STEEL,
        6,
      )
    }
  } else {
    m.box([0, -3.398, 0.214], [w - 0.012, 0, 0], up(0.04), [0, 0, 0.199], SEAT)
    m.box([0, -3.213, 0.468], [w - 0.012, 0, 0], [0, 0.055, 0.008], [0, 0, 0.031], BACK)
  }
  return m
}
