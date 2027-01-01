// Measure the cut at rest, then the clearances as the rider changes edges.
import { expect, test } from 'bun:test'
import { U, RUN, PRACTICE, TRAINING, CONTACT, RIGHT_FOOT, FORWARD_STANCE, RIDER_FLOATS } from '../src/engine/module'
import { loadGame, start } from './ride'

const game = await loadGame()
const { v, ix, indices } = game.body(0)
function span(piece: number, side: number, height: number, from: number, to: number) {
  let inside = Infinity,
    outside = -Infinity,
    front = -Infinity,
    back = Infinity
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    const x = v[i] * side,
      y = v[i + 1],
      z = v[i + 2]
    if (v[i + 6] !== piece || x < from || x > to || Math.abs(y - height) > 0.014) continue
    inside = Math.min(inside, x)
    outside = Math.max(outside, x)
    front = Math.max(front, z)
    back = Math.min(back, z)
  }
  expect(Number.isFinite(outside)).toBe(true)
  return { inside, outside, wide: outside - inside, deep: front - back }
}

test('the jacket hangs straight past the waist and drops over each shoulder', () => {
  for (const side of [-1, 1]) {
    const waist = span(0, side, 1.01, 0, 0.26)
    const hem = span(0, side, 0.781, 0, 0.26)
    const sleeve = span(0, side, 1.11, 0.295, 0.62)
    const shoulder = span(0, side, 1.315, 0.22, 0.46)
    expect(waist.outside).toBeGreaterThan(0.215)
    expect(waist.deep).toBeGreaterThan(0.315)
    expect(hem.outside).toBeGreaterThan(0.219)
    expect(Math.abs(hem.outside - waist.outside)).toBeLessThan(0.028)
    expect(shoulder.outside).toBeGreaterThan(0.35)
    expect(sleeve.deep).toBeGreaterThan(0.24)
    expect(waist.outside).toBeLessThan(sleeve.inside - 0.023)
  }
})
test('both legs drape from the cargo pocket over the boots with room between the knees', () => {
  for (const side of [-1, 1]) {
    const pocket = span(1, side, 0.63, 0, 0.45)
    const knee = span(1, side, 0.48, 0, 0.45)
    const shin = span(1, side, 0.32, 0, 0.45)
    const stack = span(1, side, 0.19, 0, 0.45)
    const opening = span(1, side, 0.109, 0, 0.45)
    expect(pocket.wide).toBeGreaterThan(0.266)
    expect(pocket.deep).toBeGreaterThan(0.244)
    expect(knee.wide).toBeGreaterThan(0.235)
    expect(knee.inside).toBeGreaterThan(0.073)
    expect(shin.wide).toBeGreaterThan(0.24)
    expect(stack.wide).toBeGreaterThan(0.258)
    expect(stack.deep).toBeGreaterThan(0.25)
    expect(opening.wide).toBeGreaterThan(0.218)
    expect(stack.wide - opening.wide).toBeGreaterThan(0.01)
    expect(stack.outside).toBeLessThan(0.425)
  }
})

function pose(bone: number, x: number, y: number, z: number) {
  return [0, 4, 8].map((row) => {
    const i = U.rider + 12 * bone + row,
      m = game.uni
    return x * m[i] + y * m[i + 1] + z * m[i + 2] + m[i + 3]
  })
}
// The tips can pass inside the cargo pocket even when the wrist clears it.
function gloveClearance() {
  const legs = [1, -1].map((s) => {
    const bone = s > 0 ? 8 : 10
    return [
      pose(bone - 1, 0.09 * s, 0.843, 0),
      pose(bone, 0.2419 * s, 0.4842, 0.1571),
      pose(bone, 0.26 * s, 0.133, -0.02),
    ]
  })
  let min = Infinity
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    // Only the palm and fingers are fully weighted to the hand.
    if (v[i + 6] !== 3 || v[i + 13] !== 1) continue
    const [x, y, z] = pose(v[i + 10], v[i], v[i + 1], v[i + 2])
    for (const leg of legs)
      for (let k = 0; k < 2; k++) {
        const [a, b, c] = leg[k],
          u = leg[k + 1]
        const dx = u[0] - a,
          dy = u[1] - b,
          dz = u[2] - c
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (y - b) * dy + (z - c) * dz) / (dx * dx + dy * dy + dz * dz)))
        const d = (x - a - t * dx) ** 2 + (y - b - t * dy) ** 2 + (z - c - t * dz) ** 2
        min = Math.min(min, d)
      }
  }
  return Math.sqrt(min)
}
for (const mode of [
  0,
  CONTACT,
  TRAINING + RIGHT_FOOT,
  TRAINING + FORWARD_STANCE,
  TRAINING + FORWARD_STANCE + RIGHT_FOOT,
]) {
  test('both gloves stay clear of the cargo pockets at the deepest part of a turn ' + mode, () => {
    let closest = Infinity
    for (const s of [-1, 1]) {
      start(game, 4242, RUN + PRACTICE + mode)
      for (let i = 0; i <= 185; i++) {
        game.build(3)
        game.build(3)
        game.frame(1 / 60, i < 129 ? 0 : (s * 108) / 127, 0, 0, 0.46, 330, 1)
        if (i >= 157 && i % 4 === 1) closest = Math.min(closest, gloveClearance())
      }
    }
    // Leave the radius of a trouser leg on either side of the bone.
    expect(closest).toBeGreaterThan(0.13)
  })
}

function smooth(x: number) {
  return x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)
}

// View the seat from behind the pelvis. A dark patch appears if the
// trousers sit closer to the eye than the jacket over the same point.
function seatGap() {
  const m = game.uni,
    at = U.rider,
    now = m[U.eye + 3]
  const wind = smooth((m[U.misc + 1] - 3) / 23)
  function project(p: number) {
    const x = v[p],
      y = v[p + 1],
      z = v[p + 2]
    // Give each piece the same gap and gust as rider.vert.glsl.
    const wave = 0.6 * Math.sin(y * 34 + x * 21 + now * 31) + 0.4 * Math.sin(y * 19 - z * 27 + now * 47 + 1.3)
    const gap = v[p + 6] === 1 ? -0.015 * smooth((y - 0.72) / 0.115) : 0.012 * (1 - smooth((y - 0.76) / 0.14))
    const offset = gap + v[p + 8] * wind * wave * 0.0075
    const a = [-m[at + 3], -m[at + 7], -m[at + 11]]
    for (let k = 0; k < 3; k++) {
      const weight = k === 2 ? 1 - v[p + 13] - v[p + 14] : v[p + 13 + k]
      if (!weight) continue
      const u = pose(v[p + 10 + k], x + offset * v[p + 3], y + offset * v[p + 4], z + offset * v[p + 5])
      for (let j = 0; j < 3; j++) a[j] += weight * u[j]
    }
    return [at, at + 1, at + 2].map((j) => m[j] * a[0] + m[j + 4] * a[1] + m[j + 8] * a[2])
  }
  const points = new Map<number, number[]>()
  function point(i: number) {
    if (!points.has(i)) points.set(i, project(i))
    return points.get(i)!
  }
  const probes = [-0.108, -0.045, 0, 0.045, 0.108].flatMap((x) =>
    [0.756, 0.778, 0.8, 0.83, 0.86].map((y) => ({ x, y, z: [Infinity, Infinity] })),
  )
  for (let i = 0; i < indices; i += 3) {
    const p = ix[i] * RIDER_FLOATS,
      k = v[p + 6]
    if (k > 1 || v[p + 1] < 0.6 || v[p + 1] > 1 || v[p + 2] > -0.07 || v[p + 5] > -0.25) continue
    const [x, y, z] = point(p),
      [bx, by, bz] = point(ix[i + 1] * RIDER_FLOATS),
      [cx, cy, cz] = point(ix[i + 2] * RIDER_FLOATS)
    if (Math.min(y, by, cy) > 0.86 || Math.max(y, by, cy) < 0.756) continue
    const den = (bx - x) * (cy - y) - (cx - x) * (by - y)
    if (!den) continue
    for (const ray of probes) {
      const b = ((ray.x - x) * (cy - y) - (ray.y - y) * (cx - x)) / den
      const c = ((ray.y - y) * (bx - x) - (ray.x - x) * (by - y)) / den
      if (b >= 0 && c >= 0 && b + c <= 1) ray.z[k] = Math.min(ray.z[k], z + b * (bz - z) + c * (cz - z))
    }
  }
  // The hem can lift clear of a probe. Compare only the covered part.
  const covered = probes.filter(({ z }) => Number.isFinite(z[0] + z[1]))
  return Math.min(...covered.map(({ z }) => z[1] - z[0]))
}

test('the trousers stay under the back of the jacket as the rider changes edges', () => {
  let gap = Infinity
  for (const mode of [0, CONTACT, TRAINING + RIGHT_FOOT, TRAINING + FORWARD_STANCE + RIGHT_FOOT]) {
    for (const sign of [-1, 1]) {
      start(game, 4242, RUN + PRACTICE + mode)
      for (let i = 0; i <= 209; i++) {
        game.build(3)
        game.build(3)
        const steer = i < 129 ? 0 : (sign * (i < 186 ? 108 : -108)) / 127
        game.frame(1 / 60, steer, 0, 0, 0.46, 330, 1)
        if (i >= 135 && i % 3 === 2 && (i <= 147 || i >= 195)) {
          const d = seatGap()
          expect(Number.isFinite(d)).toBe(true)
          gap = Math.min(gap, d)
        }
      }
    }
  }
  expect(gap).toBeGreaterThan(0)
})
