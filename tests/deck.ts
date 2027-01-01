// The triangles of the running surface after all three board bones have
// moved. Query the actual edge and camber where they touch the rail.
import { M, RIDER_FLOATS, TRAIL_N, U, type Game } from '../src/engine/module'

export function baseOf(game: Game) {
  const skin = game.body(0)
  const index = new Map<number, number>()
  const vertices: number[] = []
  const edges: number[][] = []
  for (let i = 0; i < skin.indices; i += 3) {
    const face = skin.ix.subarray(i, i + 3)
    if (!face.every((v) => skin.v[v * RIDER_FLOATS + 6] === 5 && skin.v[v * RIDER_FLOATS + 4] < -0.8)) continue
    const ids = []
    for (const v of face) {
      if (!index.has(v)) {
        index.set(v, vertices.length)
        vertices.push(v * RIDER_FLOATS)
      }
      ids.push(index.get(v)!)
    }
    for (let j = 0; j < 3; j++) edges.push([ids[j], ids[(j + 1) % 3]])
  }

  return {
    edges,
    points() {
      const b = game.uni,
        v = skin.v
      return vertices.map((i) => {
        const a = U.rider + 12 * v[i + 10],
          z = U.rider + 12 * v[i + 11]
        const w = v[i + 13]
        return [0, 1, 2].map((k) => {
          const n = a + 4 * k,
            m = z + 4 * k
          const x = b[n] * v[i] + b[n + 1] * v[i + 1] + b[n + 2] * v[i + 2] + b[n + 3]
          const y = b[m] * v[i] + b[m + 1] * v[i + 1] + b[m + 2] * v[i + 2] + b[m + 3]
          return b[U.org + k] + w * x + (1 - w) * y
        })
      })
    },
  }
}

/** Height of the drawn snow at a point: the lattice under the board plus the cut track. */
export function snowAt(g: Game, x: number, z: number, tracks: boolean) {
  const [, , rz] = g.uni.subarray(U.patch, U.patch + 3),
    P = g.patch
  const gy = Math.min(Math.max((rz - z) * 2, 0), 30.99),
    j = Math.floor(gy),
    fy = gy - j
  const at = (r: number, c: number, k: number) => P[(r * 32 + c) * 4 + k]
  const x0 = at(32 + j, 0, 2) * (1 - fy) + at(33 + j, 0, 2) * fy
  const gx = Math.min(Math.max((x - x0) * 2, 0), 30.99),
    i = Math.floor(gx),
    fx = gx - i
  const row = (r: number) => at(r, i, 0) * (1 - fx) + at(r, i + 1, 0) * fx
  let h = row(j) * (1 - fy) + row(j + 1) * fy
  if (tracks) {
    const u = (x * TRAIL_N) / 32 - 0.5,
      v = (z * TRAIL_N) / 32 - 0.5,
      a = Math.floor(u),
      b = Math.floor(v),
      p = u - a,
      q = v - b
    const t = (m: number, n: number) => g.trail[((n & (TRAIL_N - 1)) * TRAIL_N + (m & (TRAIL_N - 1))) * 2]
    h += (t(a, b) * (1 - p) + t(a + 1, b) * p) * (1 - q) + (t(a, b + 1) * (1 - p) + t(a + 1, b + 1) * p) * q
  }
  return h
}

// Include every loss to the snow and air, and subtract work by the rider.
export const account = (p: Float32Array) =>
  0.5 * (p[M.vx] ** 2 + p[M.vy] ** 2 + p[M.vz] ** 2) +
  9.81 * p[M.y] +
  p[M.stored] +
  p[M.wind] +
  p[M.snow] +
  p[M.damper] +
  p[M.brake] +
  p[M.impact] +
  p[M.brush] -
  p[M.work]
