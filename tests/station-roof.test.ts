// Check the haul rope against the hall it actually passes through.
// The cable can keep climbing after it has left the wheel.
import { expect, test } from 'bun:test'
import { station } from '../src/engine/station'
import { cables } from '../src/engine/wheel'
import { Shape } from '../src/engine/shape'
import { Workspace } from '../src/engine/resort-module'
import { liftAxes, mountain, rusutsu } from './hill'

type Point = number[]
// Keep only the part of a triangle in a strip along the cable.
// On a gable the eave can be below the rope several metres away.
function clip(row: Point[], axis: number, edge: number, sign: number) {
  const next = []
  for (let i = 0; i < row.length; i++) {
    const p = row[(i + row.length - 1) % row.length],
      q = row[i]
    const a = sign * (p[axis] - edge),
      b = sign * (q[axis] - edge)
    if (a < 0 !== b < 0) next.push(p.map((x, j) => x + ((q[j] - x) * a) / (a - b)))
    if (b >= 0) next.push(q)
  }
  return next
}

function clear(path: { d: number; y: number }[], corners: Point[], edge: number) {
  let gap = Infinity
  const side = clip(clip(corners, 0, edge - 0.125, 1), 0, edge + 0.125, -1)
  if (!side.length) return gap
  for (let j = 1; j < path.length; j++) {
    const a = path[j - 1],
      b = path[j]
    const strip = clip(clip(side, 1, a.d - 0.05, 1), 1, b.d + 0.05, -1)
    if (!strip.length) continue
    const heights = strip.map(([, d, y]) => y - (a.y + ((b.y - a.y) * (d - a.d)) / (b.d - a.d)))
    gap = Math.min(gap, Math.max(Math.min(...heights), -Math.max(...heights)))
  }
  return gap
}

const work = new Workspace()
for (const { made, resort } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  for (const [id, l] of resort.lifts.entries()) {
    if (l.way === 'back') continue
    for (const [k, s] of l.sheds.entries()) {
      if (s.kind === 'none' || s.kind === 'pod' || s.kind === 'bare') continue
      test(l.name + ' has room for both ropes under the roof at ' + k, () => {
        const { local } = liftAxes(l, k)
        const wire = new Shape()
        cables(wire, l)
        const line = wire.build(work).v
        // The four corners of each section straddle its centre.
        const path = []
        for (let i = 0; i < line.length / 2; i += 40) {
          let y = 0,
            d = 0
          for (let j = i; j < i + 40; j += 10) {
            d += local(line[j], line[j + 2])[1] * 0.25
            y += line[j + 1] * 0.25
          }
          path.push({ d, y })
        }
        if (k) path.reverse()
        const m = new Shape()
        const signs: string[] = []
        m.words = (text) => {
          signs.push(text)
        }
        for (const close of [false, true]) station(m, l, k, close, resort.lifts[id + 1], resort.lifts)
        if (s.kind === 'gable') expect(signs.join(' ')).toContain('STATION')
        const { v, ix } = m.build(work)
        let snow = 0,
          light = 0,
          glass = 0,
          gap = Infinity
        const edge = Math.abs(l.gauge) / 2
        for (let i = 0; i < v.length; i += 10) {
          const mat = v[i + 9]
          if (mat === 1) snow++
          if (mat === 30) glass++
          if (mat === 32) light++
        }
        for (let i = 0; i < ix.length; i += 3) {
          const corners = Array.from(ix.subarray(i, i + 3), (j) => [...local(v[j * 10], v[j * 10 + 2]), v[j * 10 + 1]])
          gap = Math.min(gap, clear(path, corners, edge), clear(path, corners, -edge))
        }
        // A platform below snow level closes the gap to the posts
        // at the far end of No.4 Quad.
        if (s.kind === 'stilts') {
          let floor = 0
          for (let i = 0; i < ix.length; i += 3) {
            const tri = ix.subarray(i, i + 3)
            if (!tri.every((j) => v[j * 10 + 1] < s.floor && v[j * 10 + 1] > s.floor - 0.19)) continue
            const [a, b, c] = Array.from(tri, (j) => [v[j * 10], v[j * 10 + 2]])
            floor += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * 0.5
          }
          expect(floor).toBeGreaterThan(s.wide * s.long * 0.94)
        }
        expect(v.every(Number.isFinite)).toBe(true)
        expect(m.vertices).toBeLessThan(8000)
        expect(snow).toBeGreaterThan(12)
        expect(light).toBeGreaterThan(8)
        if (s.kind !== 'roof') expect(glass).toBeGreaterThan(4)
        expect(Number.isFinite(gap)).toBe(true)
        expect(gap).toBeGreaterThan(0.115)
      })
    }
  }
}
