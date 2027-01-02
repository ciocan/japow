import { place } from '../src/engine/fox-line'
import { pressedAt, type Resort } from '../src/engine/resort'

/** Index the trunks once per mountain. A tree can be in the next square. */
export function forest(map: Resort) {
  const { x, z } = map.trees
  const cells = new Map<number, number[]>()
  const size = 18
  const stride = Math.ceil((map.cols * map.step) / size) + 3
  const cell = (a: number, b: number) => Math.floor(a / size) + stride * Math.floor(b / size)
  for (let i = 0; i < x.length; i++) {
    const key = cell(x[i], z[i])
    const list = cells.get(key)
    if (list) list.push(i)
    else cells.set(key, [i])
  }

  return function measure(line: Float32Array) {
    let length = 0
    for (let i = 2; i < line.length; i += 2) length += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1])
    let woods = 0,
      close = 0,
      visits = 0,
      clear = 100,
      stretch = 0,
      longest = 0
    // A turn along the edge of a piste can pass many trees on just one side.
    for (let s = 0; s < length; s += 2) {
      const [a, b] = place(line, s, 0)
      let left = Infinity,
        right = Infinity
      if (pressedAt(map, a, b) < 0.4) {
        const [u, v] = place(line, s + 2, 0)
        const key = cell(a, b)
        for (let row = -1; row <= 1; row++)
          for (let col = -1; col <= 1; col++) {
            const nearby = cells.get(key + row * stride + col)
            if (!nearby) continue
            for (const i of nearby) {
              const dx = x[i] - a,
                dz = z[i] - b,
                d = dx * dx + dz * dz
              if (dx * (v - b) < dz * (u - a)) left = Math.min(left, d)
              else right = Math.min(right, d)
            }
          }
      }
      const both = Math.max(left, right)
      if (both <= size * size) {
        woods += 2
        if (both <= 12 * 12) close += 2
        if (clear > 40) visits++
        clear = 0
        stretch += 2
        longest = Math.max(longest, stretch)
      } else {
        clear += 2
        stretch = 0
      }
    }
    return { woods, close, visits, longest, share: woods / length }
  }
}
