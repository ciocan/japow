// Measure a real glove against the curved sidecut in the board's own frame.
// The label on a trick does not prove that the hand reached it.
import { type Game, RIDER_FLOATS, U } from '../src/engine/module'
import { skin as position } from '../tools/browser/skin'
import { clamp } from './ride'

const dot = (r: number[], p: number[]) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3]

function square(x: number, y: number, z: number, at: number[], to: number[]) {
  const dx = to[0] - at[0],
    dy = to[1] - at[1],
    dz = to[2] - at[2]
  x -= at[0]
  y -= at[1]
  z -= at[2]
  const d = clamp((x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz), 0, 1)
  return (x - d * dx) ** 2 + (y - d * dy) ** 2 + (z - d * dz) ** 2
}

export function sleevesOf(game: Game) {
  const skin = game.body(0)

  function handPoints(hand: number) {
    const points: number[][] = []
    for (let i = 0; i < skin.verts * RIDER_FLOATS; i += RIDER_FLOATS) {
      if (skin.v[i + 6] === 3 && skin.v[i + 10] === 14 + hand && skin.v[i + 13] === 1)
        points.push([...skin.v.subarray(i, i + 3)])
    }
    return points
  }
  const gloves = [handPoints(0), handPoints(1)]

  function grip(hand: number, side: number) {
    const u = game.uni,
      b = U.rider + 16 * 12,
      m = U.rider + (14 + hand) * 12
    const to = (i: number, j: number) => u[b + i] * u[m + j] + u[b + i + 4] * u[m + j + 4] + u[b + i + 8] * u[m + j + 8]
    const row = (k: number) => [
      to(k, 0),
      to(k, 1),
      to(k, 2),
      to(k, 3) - u[b + k] * u[b + 3] - u[b + k + 4] * u[b + 7] - u[b + k + 8] * u[b + 11],
    ]
    const a = row(0),
      h = row(1),
      z = row(2)
    let gap = Infinity,
      overlap = 0,
      below = 0,
      above = 0
    for (const p of gloves[hand]) {
      const x = Math.abs(dot(a, p))
      if (x > 0.205) continue
      const top = 0.004 * (1 - x / 0.555),
        y = dot(h, p) - top,
        out = dot(z, p) * side - (0.1255 + 0.0245 * (x / 0.6) ** 2)
      gap = Math.min(gap, Math.hypot(out, y - clamp(y, -0.0115, 0)))
      if (y < -0.0115 && out < -0.008) below++
      if (y >= 0 && y < 0.008 && out < -0.008) above++
      // A soft surface can touch the top. It cannot reach the centre of the board from inside.
      if (y < -0.003 && y > -0.0085) overlap = Math.max(overlap, -out)
    }
    const hips = [0, 1, 2].map((axis) => {
      let x = 0
      for (let i = 0; i < 12; i += 4)
        x += u[b + i + axis] * (u[U.rider + i + 1] * 0.893 + u[U.rider + i + 3] - u[b + i + 3])
      return x
    })
    return { gap, overlap, below, above, hips }
  }

  // The cuff follows two bones. Check the finished sleeve and glove against
  // the two capsules on each leg, including on the way out.
  const sleeves: number[][] = [[], []]
  for (let i = 0; i < skin.verts * RIDER_FLOATS; i += RIDER_FLOATS) {
    const bone = skin.v[i + 10]
    if (bone === 14 || bone === 3 || bone === 4) sleeves[0].push(i)
    if (bone === 15 || bone === 5 || bone === 6) sleeves[1].push(i)
  }

  function room(hand: number) {
    const side = hand ? -1 : 1,
      shift = hand * 2
    const u = game.uni,
      v = skin.v
    function joint(bone: number, x: number, y: number, z: number) {
      const n = U.rider + 12 * bone
      return [0, 4, 8].map((k) => x * u[n + k] + y * u[n + k + 1] + z * u[n + k + 2] + u[n + k + 3])
    }
    const knee = joint(8 + shift, side * 0.2419, 0.4842, 0.1571),
      hip = joint(7 + shift, side * 0.09, 0.843, 0),
      ankle = joint(8 + shift, side * 0.26, 0.133, -0.02)
    const otherKnee = joint(10 - shift, -side * 0.2419, 0.4842, 0.1571),
      otherHip = joint(9 - shift, -side * 0.09, 0.843, 0),
      otherAnkle = joint(10 - shift, -side * 0.26, 0.133, -0.02)
    const elbow = joint(4 + shift, side * 0.401, 1.131, 0.015),
      wrist = joint(14 + hand, side * 0.532, 0.974, 0.178)
    let near = 2
    const bones = u.subarray(U.rider)
    for (const i of sleeves[hand]) {
      const x = position(bones, v, i, 0),
        y = position(bones, v, i, 4),
        z = position(bones, v, i, 8)
      near = Math.min(
        near,
        square(x, y, z, knee, ankle),
        square(x, y, z, knee, hip),
        square(x, y, z, otherKnee, otherAnkle),
        square(x, y, z, otherKnee, otherHip),
      )
    }
    // Compare the elbow with the knee on the same side, along the deck.
    const along = (p: number[]) =>
      [0, 1, 2].reduce((d, axis) => d + (p[axis] - knee[axis]) * u[U.rider + 12 * 16 + axis * 4], 0)
    return { space: Math.sqrt(near), around: side * along(elbow), inside: side * (along(ankle) - along(wrist)) }
  }

  return { grip, room, skin }
}
