// The triangles of the running surface after all three board bones have
// moved. Query the actual edge and camber where they touch the rail.
import { RIDER_FLOATS, U, type Game } from '../src/engine/module'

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
