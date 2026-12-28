// Simpler models of the rider, for the others on a resort. The whole model has 65,902 triangles, and 36 of those are too
// many for a phone.

import { RIDER_FLOATS as F } from './module'

const PIECE = 6, // places in a vertex, as in rider.ts
  FACE = 9,
  BONE = 10,
  WEIGHT = 13,
  BOARD = 5

/** Merge all the vertices that share a cell of `size` metres, a bone and a piece, and drop the triangles that closes. */
export function simplify(v: Float32Array, ix: ArrayLike<number>, size: number) {
  const verts = v.length / F,
    cells = new Map<number, number>(),
    to = new Uint16Array(verts),
    sums: number[] = [],
    counts: number[] = []
  for (let i = 0; i < verts; i++) {
    const o = i * F,
      w = [v[o + WEIGHT], v[o + WEIGHT + 1], 1 - v[o + WEIGHT] - v[o + WEIGHT + 1]],
      bone = v[o + BONE + w.indexOf(Math.max(...w))],
      piece = Math.round(v[o + PIECE]),
      // The top, the base and the edges of the board are painted differently.
      face = piece === BOARD ? Math.min(Math.round(v[o + FACE]), 2) : v[o + FACE] > 0 ? 1 : 0
    // Cells count from 0 to 127 each way, and the model is less than 2 m across.
    const [x, y, z] = [0, 1, 2].map((a) => Math.round(v[o + a] / size) + 64),
      key = ((((x * 128 + y) * 128 + z) * 32 + bone) * 8 + piece) * 4 + face
    let at = cells.get(key)
    if (at === undefined) {
      at = counts.length
      cells.set(key, at)
      counts.push(0)
      // Which piece it is and what carries it cannot be mixed, so those are the first one's.
      for (let k = 0; k < F; k++) sums.push(k < PIECE ? 0 : v[o + k])
    }
    to[i] = at
    counts[at]++
    for (let k = 0; k < PIECE; k++) sums[at * F + k] += v[o + k]
  }
  const out = new Float32Array(sums)
  counts.forEach((n, i) => {
    const o = i * F
    for (let k = 0; k < 3; k++) out[o + k] /= n
    const l = Math.hypot(out[o + 3], out[o + 4], out[o + 5]) || 1
    for (let k = 3; k < 6; k++) out[o + k] /= l
  })
  const left: number[] = [],
    seen = new Set<number>()
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [to[ix[i]], to[ix[i + 1]], to[ix[i + 2]]]
    if (a === b || b === c || a === c) continue
    // The same three the other way round are the other side of a thin part, and stay.
    const low = Math.min(a, b, c),
      [p, q] = low === a ? [b, c] : low === b ? [c, a] : [a, b],
      key = (low * 65_536 + p) * 65_536 + q
    if (seen.has(key)) continue
    seen.add(key)
    left.push(a, b, c)
  }
  return { v: out, ix: new Uint16Array(left) }
}
