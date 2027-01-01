// The mouth of each door is level with the platform, 3.02 m below
// the rope. A pair of panels slides along the outside of the car.
import { grip } from './carrier'
import { type Paint, Shape, type Triple, up } from './shape'

const glass: Paint = [0.046, 0.084, 0.112, 48],
  smoked: Paint = [0.063, 0.038, 0.029, 48],
  red: Paint = [0.51, 0.012, 0.02, 49],
  white: Paint = [0.76, 0.8, 0.85, 49],
  black: Paint = [0.016, 0.021, 0.032, 49],
  seal: Paint = [0.009, 0.013, 0.021, 50],
  trim: Paint = [0.54, 0.59, 0.66, 51],
  belt: Paint = [0.027, 0.034, 0.043, 52],
  ink: Paint = [0.94, 0.96, 1, 53],
  plate: Paint = [0.095, 0.11, 0.13, 54],
  seat: Paint = [0.049, 0.066, 0.088, 55],
  cloth: Paint = [0.185, 0.125, 0.082, 55],
  roof: Paint = [0.127, 0.147, 0.175, 56],
  steel: Paint = [0.34, 0.41, 0.49, 40],
  dark: Paint = [0.043, 0.052, 0.061, 40]

const cars = {
  red: { w: 0.92, l: 0.98, r: 0.094, bow: 0.16, paint: red, window: smoked, sill: -2.215, sign: 'ルスツ高原' },
  white: { w: 1, l: 1.16, r: 0.132, bow: 0.147, paint: white, window: glass, sill: -2.25, sign: 'HIRAFU' },
  black: { w: 1.1, l: 1.32, r: 0.182, bow: 0.205, paint: black, window: glass, sill: -2.576, sign: '' },
}
type Car = typeof cars.red
type Section = [height: number, width: number, length: number]
const mouth = 0.55

// The windows bow in both directions. The car is widest at the belt.
function sizes({ w, l, bow }: Car, y: number): Section {
  const t = (y + 2.113) / 1.146
  return [y, w * (1 - bow * t * t), l * (1 - bow * 0.86 * t * t)]
}
function turn([y, x, z]: Section, r: number, a: number, b: number, n: number) {
  const points: Triple[] = []
  for (let i = 0; i <= n; i++) {
    const u = (i * Math.PI) / (2 * n)
    points.push([a * (x - r + r * Math.cos(u)), y, b * (z - r + r * Math.sin(u))])
  }
  return points
}
function loop(row: Section, r: number, n: number) {
  return [
    ...turn(row, r, 1, -1, n),
    ...turn(row, r, -1, -1, n).toReversed(),
    ...turn(row, r, -1, 1, n),
    ...turn(row, r, 1, 1, n).toReversed(),
  ]
}

// At a distance keep the belly, the belt and the colour of the ends.
// The interior is smaller than the window reflections.
function distant(m: Shape, c: Car) {
  const { sill, paint, r } = c
  const rim = (y: number) => loop(sizes(c, y), r, 1)
  m.loft([rim(-3.06), rim(sill - 0.082)], paint, 'solid')
  m.loft([rim(sill - 0.082), rim(sill)], belt, 'tube')
  m.loft([rim(sill), rim(-1.78), rim(-1.082)], [c.window[0], c.window[1], c.window[2], 57], 'tube')
  const [cap, w, l] = sizes(c, -0.984)
  m.loft([rim(-1.082), loop([cap, w, l - 0.141], r, 1)], paint, 'solid')
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const post = [sill, -1.78, -1.082].map((y) => {
        const [, x, z] = sizes(c, y)
        return [a * (x - r * 0.36), y, b * (z - r * 0.36)] as Triple
      })
      m.bar(post, 0.059, paint, 3)
    }
}
function hanger(m: Shape, c: Car, fine: boolean, hand: number) {
  grip(m, fine, hand)
  const neck: Triple[] = [
    [0.228 * hand, -0.02, 0],
    [0.228 * hand, -0.345, 0],
    [0.221 * hand, -0.433, 0],
    [0.201 * hand, -0.515, 0],
    [0.115 * hand, -0.604, 0],
    [0, -0.672, 0],
    [-0.256, -0.71, 0],
    [-0.472, -0.735, 0],
    [-0.55, -0.797, 0],
  ]
  m.bar(fine ? neck : [neck[0], neck[3], neck[8]], fine ? 0.066 : 0.053, c === cars.black ? dark : steel, fine ? 10 : 4)
  m.bar(
    [
      [-0.62, -0.812, 0],
      [0.09, -0.812, 0],
    ],
    0.064,
    steel,
    fine ? 8 : 3,
  )
  if (!fine) {
    m.bar(
      [
        [0, -0.812, 0],
        [0, -1.026, 0],
      ],
      0.095,
      dark,
      4,
    )
    return
  }
  for (const a of [-1, 1]) {
    const rail = c.w * 0.536
    m.bar(
      [
        [a * rail, -0.929, -0.48],
        [a * rail, -0.886, -0.38],
        [a * rail, -0.886, 0.38],
        [a * rail, -0.929, 0.48],
      ],
      0.045,
      dark,
      8,
    )
    m.box([a * rail, -0.922, 0], [0.046, 0, 0], up(0.043), [0, 0, 0.49], steel, 0.8)
    m.bar(
      [
        [-0.55, -0.835, 0.094 * a],
        [-0.55, -0.835, 0.114 * a],
      ],
      0.084,
      dark,
      10,
    )
    m.bar(
      [
        [0, -0.812, 0.111 * a],
        [0, -0.812, 0.126 * a],
      ],
      0.045,
      steel,
      8,
    )
    m.bar(
      [
        [0.55 * a, -0.9768, -0.55],
        [0.55 * a, -0.902, -0.55],
        [0.55 * a, -0.875, -0.534],
        [0.55 * a, -0.861, -0.503],
        [0.55 * a, -0.861, 0.503],
        [0.55 * a, -0.875, 0.534],
        [0.55 * a, -0.902, 0.55],
        [0.55 * a, -0.9768, 0.55],
      ],
      0.018,
      steel,
      6,
    )
    for (const b of [-1, 1]) {
      m.bar(
        [
          [0, -0.83, b * 0.08],
          [a * rail, -0.86, b * 0.334],
        ],
        0.024,
        steel,
        6,
      )
      m.box([a * rail, -0.9108, b * 0.448], [0.073, 0, 0], up(0.066), [0, 0, 0.069], dark)
    }
  }
  m.box([0, -0.848, 0], [0.146, 0, 0], up(0.095), [0, 0, 0.098], dark, 0.77)
}

const slide = ([u, v, w, k]: Paint): Paint => [u, v, w, k + 10]

// The two door leaves part in the middle. They lift off their seals
// before sliding, so their window frames pass outside the fixed ones.
function windows(m: Shape, c: Car, show: boolean, panes: Shape) {
  const { sill, paint, r, window, sign } = c
  const sillEnd = sill - 0.094
  const y = [-2.998, -2.922, (sillEnd - 2.922) * 0.5, sillEnd, sill, -2.038, -1.784, -1.543, -1.306, -1.176, -1.122]
  const sections = y.map((h) => sizes(c, h))
  const upper = sections.slice(4),
    lower = sections.slice(0, 4)
  const runs: [Section[], Paint][] = [
    [upper, window],
    [sections.slice(3, 5), belt],
    [lower, paint],
  ]
  // In the game the second pass adds 32 to the finish. Plain mesh
  // exports keep the same material for both parts of the frame.
  const pane = ([a, b, c, k]: Paint): Paint => [a, b, c, k + (panes === m ? 0 : 32)]
  for (const a of [-1, 1]) {
    for (const [rows, material] of runs) {
      for (const b of [-1, 1]) {
        const end = b * mouth
        panes.loft(
          rows.map(([h, x, z]) => [
            [a * x, h, b * (z - r)],
            [a * x, h, end],
          ]),
          pane(material),
        )
        panes.loft(
          rows.map(([h, x]) => [
            [a * (x + 0.021), h, b * 0.002],
            [a * (x + 0.021), h, b * (mouth - 0.006)],
          ]),
          pane(slide(material)),
        )
      }
    }
    for (const b of [-1, 1]) {
      // Form the corner in one piece from the threshold to the roof.
      m.loft(
        sections.map((row) => turn(row, r, a, b, 4)),
        paint,
      )
      m.bar(
        sections.map(([h, x, z]) => [a * (x - r - 0.008), h, b * z]),
        0.018,
        seal,
        7,
      )
      m.bar(
        sections.map(([h, x, z]) => [a * x, h, b * (z - r)]),
        0.013,
        seal,
        7,
      )
      m.bar(
        sections.map(([h, x]) => [a * (x + 0.026), h, b * 0.019]),
        0.018,
        slide(seal),
        7,
      )
      m.bar(
        sections.map(([h, x]) => [a * (x + 0.023), h, b * (mouth - 0.024)]),
        0.018,
        slide(paint),
        7,
      )
      m.bar(
        sections.map(([h, x]) => [a * x, h, b * (mouth + 0.014)]),
        0.015,
        belt,
        6,
      )
      // Rubber bumpers protect the belt at the end of each car.
      const [, x, z] = sizes(c, sill - 0.05)
      m.bar(
        [
          [a * (x - r * 0.66), sill - 0.147, b * (z - r * 0.42)],
          [a * (x - r * 0.66), sill + 0.067, b * (z - r * 0.42)],
        ],
        0.082,
        belt,
        9,
      )
      m.bar(
        [
          [a * (x - r * 0.66), sill + 0.065, b * (z - r * 0.42)],
          [a * (x - r * 0.66), sill + 0.08, b * (z - r * 0.42)],
        ],
        0.084,
        seal,
        9,
      )
    }
    const [, tx, tz] = sizes(c, -1.128)
    m.bar(
      [
        [-tx + r, -1.125, tz * a],
        [tx - r, -1.125, tz * a],
      ],
      0.027,
      seal,
      8,
    )
    m.bar(
      [
        [tx * a, -1.09, tz - r],
        [tx * a, -1.09, -tz + r],
      ],
      0.022,
      trim,
      8,
    )
  }
  // Both ends share the same draw as the doors. Put the window
  // behind the rider last, over the side panels at the corners.
  for (const a of [-1, 1]) {
    for (const [rows, material] of runs) {
      // A single pane from post to post, with a seal at each side.
      const finish = c === cars.white && material === paint ? black : material
      panes.loft(
        rows.map(([h, x, z]) => [
          [-x + r, h, a * z],
          [x - r, h, a * z],
        ]),
        pane(finish),
      )
    }
    // A continuous polished rub rail below the end window.
    const [, w, z] = sizes(c, sill - 0.038)
    panes.bar(
      [
        [-w + r, sill - 0.04, a * (z + 0.014)],
        [w - r, sill - 0.04, a * (z + 0.014)],
      ],
      0.024,
      pane(c === cars.red ? trim : belt),
      8,
    )
    // The existing resort lettering fits on the paint below the window.
    if (sign && show) {
      const h = sill - 0.313
      const [, , front] = sizes(c, h)
      const lean = (sizes(c, h + 0.08)[2] - sizes(c, h - 0.08)[2]) / 0.16
      panes.words(
        sign,
        [0, h, a * (front + 0.012)],
        [a, 0, 0],
        [0, 1, a * lean],
        0.132,
        pane(ink),
        'italic 900 30px sans-serif',
      )
    }
  }
}

function cabinEnds(m: Shape, c: Car) {
  const [x, z, w] = sizes(c, -1.122)
  const [, dx, dz] = sizes(c, -3.005)
  m.loft(
    [
      loop([-3.127, dx - 0.102, dz - 0.11], c.r, 4),
      loop([-3.043, dx - 0.028, dz - 0.03], c.r, 4),
      loop([-3.02, dx, dz], c.r, 4),
    ],
    plate,
    'solid',
  )
  // Roll the outer lip down to the window. A square roof hits
  // the first wheel on the steepest pitch at King Gondola.
  m.loft(
    [
      loop([x, z, w], c.r, 4),
      loop([x + 0.039, z + 0.005, w - 0.032], c.r, 4),
      loop([-0.977, z - 0.058, w - 0.181], c.r, 4),
    ],
    roof,
    'solid',
  )
  m.loft(
    [loop([x + 0.006, z + 0.018, w + 0.006], c.r, 4), loop([x + 0.026, z + 0.018, w - 0.013], c.r, 4)],
    seal,
    'tube',
  )
  // Sliding rails under the doors and a non-slip step to the platform.
  for (const side of [-1, 1]) {
    const reach = side * (dx + 0.071)
    m.box([reach, -3.051, 0], [0.073, 0, 0], up(0.031), [0, 0, 0.61], plate)
    for (const d of [0, 0.054])
      m.bar(
        [
          [reach + side * d, -3.019, -0.572],
          [reach + side * d, -3.019, 0.572],
        ],
        0.007,
        belt,
        5,
      )
  }
}

// Face the two benches across a 90 cm aisle. Keep the space below
// clear for boards lying across the car, with the straps upright.
function benches(m: Shape, c: Car) {
  const half = c.w - 0.101
  const pad = c === cars.red ? cloth : seat
  for (const z of [-1, 1]) {
    const seatRow = (x: number, shrink: number) => {
      const section = [
        [0.457, -2.636],
        [0.453, -2.603],
        [0.472, -2.57],
        [0.545, -2.562],
        [0.718, -2.573],
        [0.814, -2.56],
        [0.845, -2.579],
        [0.843, -2.636],
      ]
      return section.map(([d, h]): Triple => [
        x,
        h - (h > -2.6 ? 0.01 * shrink : 0),
        z * (0.65 + (d - 0.65) * (1 - shrink * 0.06)),
      ])
    }
    const backRow = (x: number, shrink: number) => {
      const section = [
        [0.818, -2.54],
        [0.809, -2.49],
        [0.813, -2.435],
        [0.837, -2.371],
        [0.87, -2.365],
        [0.904, -2.384],
        [0.911, -2.519],
      ]
      return section.map(([d, h]): Triple => [x, h, z * (d + shrink * 0.008)])
    }
    for (const shape of [seatRow, backRow])
      m.loft([shape(-half, 1), shape(-half + 0.026, 0), shape(half - 0.026, 0), shape(half, 1)], pad, 'solid')
    m.box([0, -2.659, z * 0.65], [half - 0.023, 0, 0], up(0.023), [0, 0, 0.175], dark)
    for (const side of [-1, 1]) {
      const x = side * (half - 0.082)
      m.bar(
        [
          [x, -2.657, z * 0.76],
          [x, -2.511, z * 0.899],
          [x, -2.398, z * 0.902],
        ],
        0.02,
        trim,
        6,
      )
      // Support the boards under the bench on two rubber strips.
      // The boards are centred on the bench, even in an end seat.
      const leg = side * 0.415
      m.box([leg, -2.852, z * 0.806], [0.018, 0, 0], up(0.168), [0, 0, 0.017], steel)
      for (const height of [0.1, 0.2]) {
        m.box([leg, height - 3.02, z * 0.64], [0.021, 0, 0], up(0.009), [0, 0, 0.166], steel)
        m.box([leg, height - 3.007, z * 0.63], [0.024, 0, 0], up(0.005), [0, 0, 0.148], seal)
      }
      // Grab loop on the roof over each end of the bench.
      const u = x * 0.79
      m.bar(
        [
          [u, -1.088, z * 0.59],
          [u, -1.225, z * 0.57],
          [u, -1.249, z * 0.54],
          [u, -1.249, z * 0.235],
          [u, -1.215, z * 0.212],
          [u, -1.087, z * 0.19],
        ],
        0.016,
        trim,
        7,
      )
    }
  }
}

function baskets(m: Shape, c: Car) {
  if (c === cars.black) return
  const rail: Paint = [trim[0], trim[1], trim[2], 61]
  const foot: Paint = [0.12, 0.15, 0.19, 60]
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const at = (u: number, h: number, v: number): Triple => [a * (c.w + u), h, b * (0.27 + v)]
      const ends = (u: number) => [at(u, -2.94, -0.141), at(u, -2.94, 0.141)]
      // Two open ski carriers ride out with each pair of doors.
      for (const z of [-0.141, 0.141]) {
        m.bar(
          [
            at(-0.048, -2.88, z),
            at(0.118, -2.94, z),
            at(0.16, -2.897, z),
            at(0.205, -2.469, z),
            at(0.181, -2.412, z),
            at(0.019, -2.38, z),
          ],
          0.013,
          rail,
          6,
        )
        m.bar([at(0.153, -2.887, z), at(0.19, -2.472, z)], 0.008, foot, 5)
      }
      m.bar(ends(0.12), 0.016, rail, 6)
      m.bar([at(0.197, -2.433, -0.141), at(0.197, -2.433, 0.141)], 0.014, rail, 6)
      m.box(at(0.068, -2.919, 0), [0.082, 0, 0], up(0.015), [0, 0, 0.132], foot)
      for (const z of [-0.053, 0.053])
        m.bar([at(0.111, -2.94, z), at(0.154, -2.9, z), at(0.197, -2.433, z)], 0.009, rail, 6)
    }
}

export function cabin(which: keyof typeof cars, fine: boolean, lettering = true, panes?: Shape, hand = 1) {
  const m = new Shape(),
    c = cars[which]
  hanger(m, c, fine, hand)
  if (fine) {
    cabinEnds(m, c)
    benches(m, c)
    baskets(m, c)
    windows(m, c, lettering, panes ?? m)
  } else distant(m, c)
  return m
}
