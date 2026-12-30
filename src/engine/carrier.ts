// The cable is at the origin. A chair faces -Z. All lengths are in metres.
import { PAIR, QUAD, SIX } from './resort'
import { type Paint, Shape, type Triple, up } from './shape'

const STEEL: Paint = [0.46, 0.52, 0.61, 40],
  BRIGHT: Paint = [0.67, 0.73, 0.79, 40],
  CAST: Paint = [0.16, 0.19, 0.23, 40],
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

// A spring jaw grips the haul rope. Rollers guide the truck through the station.
function grip(m: Shape, fine: boolean) {
  m.bar(
    [
      [0, 0, -0.224],
      [0, 0, 0.224],
    ],
    0.074,
    CAST,
    fine ? 10 : 3,
  )
  if (!fine) return
  m.box([0.053, -0.041, 0], [0.111, 0, 0], up(0.074), [0, 0, 0.092], STEEL, 0.87)
  for (const s of [-1, 1]) {
    const z = 0.139 * s
    m.bar(
      [
        [0, 0, z - 0.036],
        [0, 0, z + 0.036],
      ],
      0.087,
      STEEL,
      10,
    )
    m.bar(
      [
        [0.112, -0.032, z * 0.3],
        [0.156, 0.043, z],
        [0.16, 0.077, z * 1.65],
      ],
      0.032,
      CAST,
      7,
    )
    bolt(m, 0.185, 0.077, z * 1.65, 0.031, 0.086, RUBBER)
    bolt(m, 0.218, 0.077, z * 1.65, 0.012, 0.041, STEEL)
    bolt(m, -0.068, -0.064, 0.052 * s, 0.017, 0.023, BRIGHT)
  }
}

// The cross tube sits above a standing rider's helmet. Both sides
// turn into runners under the pan. The foot of the hanger sits aft.
export function chair(w: number, seat: number, fine: boolean) {
  const m = new Shape(),
    n = seat === QUAD ? 4 : seat === PAIR ? 2 : seat === SIX ? 6 : 1,
    side = w + 0.027,
    sides = fine ? 9 : 3
  grip(m, fine)
  const neck: Triple[] = [
    [0, -0.02, 0],
    [0.087, -0.242, 0.004],
    [0.093, -0.52, 0.052],
    [0.039, -0.744, 0.152],
    [0, -1.02, 0.358],
    [0, -1.178, 0.51],
    [0, -1.29, 0.591],
    [0, -1.45, 0.63],
    [0, -1.76, 0.63],
  ]
  m.bar(fine ? neck : [neck[0], neck[2], neck[6], neck[8]], 0.054, STEEL, sides)
  // Mounting saddle, bearing and clamp.
  if (fine) {
    bolt(m, 0, -0.109, 0, 0.109, 0.066, TRAY)
    bolt(m, 0, -0.109, 0, 0.123, 0.031, BRIGHT)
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
  const bow = fine ? arm : [arm[0], arm[3], arm[10], arm[13], arm[15]]
  m.bar([...bow, ...bow.toReversed().map(([x, y, z]): Triple => [-x, y, z])], n === 1 ? 0.022 : 0.027, STEEL, sides)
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
    m.bar(fine ? path : [path[0], path[4], path[5]], n === 1 ? 0.015 : 0.018, STEEL, fine ? 7 : 3)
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
