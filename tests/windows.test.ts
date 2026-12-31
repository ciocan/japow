// The glass is part of the wall. The shader gets the four corners
// in order and measures the frame in metres from the middle.
import { expect, test } from 'bun:test'
import { town } from '../src/engine/houses'
import { Workspace } from '../src/engine/resort-module'
import { mountain, rusutsu } from './hill'

const order = [0, 1, 2, 0, 2, 3]
const work = new Workspace()
const places = [rusutsu, await mountain('hirafu')]
for (const { resort, made } of places) {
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

// Compare the boxes Blood measured with every corner of every wall,
// including the first and last house in each batch of vertices.
for (const { resort, made } of places) {
  if (!made) continue
  test('the camera can skip complete buildings at ' + resort.lifts[0].name, () => {
    let houses = 0,
      miss = 0,
      spread = -Infinity
    for (const [id, m] of town(resort.houses).entries()) {
      const { v, ix, parts } = m.build(work, m.cuts, id)
      if (!parts) throw new Error('Empty street')
      let end = 0
      for (let at = 0; at < parts.length; at += 7) {
        const [x, y, z, r, model, first, count] = parts.subarray(at, at + 7)
        if (first !== end || model !== id || count % 3 !== 0 || count < 3 || first + count > ix.length) miss++
        const low = m.cuts[at / 7],
          high = m.cuts[at / 7 + 1] ?? m.vertices
        end = first + count
        for (let j = first; j < end; j++) {
          const vertex = ix[j],
            i = vertex * 10
          if (vertex < low || vertex >= high) miss++
          spread = Math.max(spread, Math.hypot(v[i] - x, v[i + 1] - y, v[i + 2] - z) - r)
        }
        houses++
      }
      expect(end).toBe(ix.length)
    }
    expect(houses).toBe(resort.houses.length)
    expect(miss).toBe(0)
    expect(Number.isFinite(spread)).toBe(true)
    expect(spread).toBeLessThan(0.00001)
  })
}
