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

// The sun sees the same surface area and the same corners. The
// window frames and the panes need no triangles of their own.
for (const { resort, made } of places) {
  if (!made) continue
  test('one solid wall for each shadow at ' + resort.lifts[0].name, () => {
    function measure(shadow: boolean) {
      let triangles = 0
      const sizes = []
      for (const m of town(resort.houses, shadow)) {
        const { v, ix, parts } = m.build(work, m.cuts, 0)
        if (!parts) throw Error('Missing house')
        triangles += ix.length / 3
        for (let at = 0; at < parts.length; at += 7) {
          const [x, y, z, r, , first, n] = parts.subarray(at, at + 7)
          let area = 0
          for (let j = first; j < first + n; j += 3) {
            const a = ix[j] * 10,
              b = ix[j + 1] * 10,
              c = ix[j + 2] * 10
            const u = v[b] - v[a],
              w = v[b + 1] - v[a + 1],
              p = v[b + 2] - v[a + 2]
            const h = v[c] - v[a],
              t = v[c + 1] - v[a + 1],
              s = v[c + 2] - v[a + 2]
            area += Math.hypot(w * s - p * t, p * h - u * s, u * t - w * h) / 2
          }
          sizes.push({ bounds: [x, y, z, r], area })
        }
      }
      return { sizes, triangles }
    }
    const whole = measure(false),
      plain = measure(true)
    expect(plain.triangles).toBeLessThan(whole.triangles / 5)
    expect(plain.sizes).toHaveLength(resort.houses.length)
    for (const [i, p] of plain.sizes.entries()) {
      const q = whole.sizes[i]
      expect(p.bounds).toEqual(q.bounds)
      expect(Math.abs(p.area - q.area) / q.area).toBeLessThan(0.0001)
    }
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
