// The glass is part of the wall. The shader gets the four corners
// in order and measures the frame in metres from the middle.
import { expect, test } from 'bun:test'
import { town } from '../src/engine/houses'
import { Workspace } from '../src/engine/resort-module'
import { mountain, rusutsu } from './hill'

const order = [0, 1, 2, 0, 2, 3]
const work = new Workspace()
for (const { resort, made } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  test('window sizes and corners at ' + resort.lifts[0].name, () => {
    const surfaces = new Set<number>()
    let windows = 0,
      miss = 0
    for (const shape of town(resort.houses)) {
      const { v, ix } = shape.build(work)
      for (let j = 0; j < v.length; j += 40) {
        const mat = v[j + 9]
        surfaces.add(mat)
        if (mat !== 22) continue
        windows++
        const base = j / 10,
          start = 6 * (base / 4)
        if (!ix.subarray(start, start + 6).every((p, k) => p === base + order[k])) miss++
        const width = Math.hypot(v[j + 10] - v[j], v[j + 12] - v[j + 2])
        const rise = v[j + 31] - v[j + 1]
        if (Math.abs(width - 2 * v[j + 6]) > 0.001 || Math.abs(rise - 2 * v[j + 7]) > 0.001 || rise <= 0 || width <= 0)
          miss++
        if (v[j + 8] < 0 || v[j + 8] >= 1) miss++
      }
    }
    expect(windows).toBeGreaterThan(resort.houses.length)
    expect(miss).toBe(0)
    expect(surfaces.has(33)).toBe(true)
    if (resort.houses.some((h) => h.look === 'tower')) expect(surfaces.has(19)).toBe(true)
    if (resort.houses.some((h) => h.look === 'hotel')) expect(surfaces.has(20)).toBe(true)
  })
}
