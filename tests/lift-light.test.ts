// The shadow camera has its own bounds. Check both ends of a
// lift and an intermediate tower, including behind the eye.
import { expect, test } from 'bun:test'
import { U } from '../src/engine/layout.gen'
import { Scenery } from '../src/engine/scenery'
import { Workspace, resortModule } from '../src/engine/resort-module'
import { canopy, booth } from '../src/engine/canopy'
import { still } from '../src/engine/lift'
import { ends } from '../src/engine/wheel'
import { Shape } from '../src/engine/shape'
import { platform, type LiftMap } from '../src/engine/resort'
import { mountain, liftAxes, rusutsu } from './hill'

test.skipIf(!rusutsu.made)('keep buildings between the sun and the rider, including behind the lens', () => {
  const scene = new Scenery(new WebAssembly.Instance(resortModule), rusutsu.resort)
  const u = new Float32Array(128)
  u.set([400, 650, 515], U.org)
  u[U.view] = 1
  u[U.view + 5] = 1
  u[U.view + 15] = 1
  for (const j of [0, 5, 10, 15]) u[U.light + j] = 1
  scene.look(u)
  scene.casters.set([
    401, 650, 515, 1, 1, 30, 18, 402, 650, 515, 2, 1, 48, 30, 406, 650, 515, 3, 1, 78, 24, 401, 650, 515, 2, 2, 12, 30,
  ])
  scene.casterCount = 4
  const n = scene.cast(u)
  expect(n).toBe(2)
  expect([...scene.shadows.subarray(0, n * 3)]).toEqual([1, 30, 48, 2, 12, 30])
  u[U.light + 14] = 10
  expect(scene.cast(u)).toBe(0)
})
// The canvas lettering is added in the browser. Here we want to
// measure the glass and return wheel without any letters in the way.
function unmarked(l: LiftMap): LiftMap {
  const [base, top] = l.sheds
  return {
    ...l,
    sheds: [
      { ...base, sign: '' },
      { ...top, sign: '' },
    ],
  }
}

// Every edge of the snow, including the lip over the gable, must
// meet another triangle in the snow or the timber under it.
function checkCap(v: Float32Array, ix: Uint16Array) {
  const edges = new Map<string, number>(),
    cap = new Set<string>()
  const point = (i: number) => v.subarray(10 * i, 10 * i + 3).join(',')
  for (let n = 0; n < ix.length; n += 3) {
    const p = [point(ix[n]), point(ix[n + 1]), point(ix[n + 2])]
    if (new Set(p).size < 3) continue
    for (let j = 0; j < 3; j++) {
      const a = p[j],
        b = p[(j + 1) % 3]
      const edge = a < b ? a + '/' + b : b + '/' + a
      edges.set(edge, 1 + (edges.get(edge) ?? 0))
      if (v[ix[n] * 10 + 9] === 1) cap.add(edge)
    }
  }
  expect(cap.size).toBeGreaterThan(0)
  expect(Array.from(cap).filter((e) => edges.get(e) !== 2).length).toBe(0)
}

const bench = new Workspace()
for (const { resort, made } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  test('one shadow bound round each station and tower on ' + resort.lifts[0].name, () => {
    const scene = new Scenery(new WebAssembly.Instance(resortModule), resort)
    let count = 0
    for (const [id, l] of resort.lifts.entries()) {
      const cuts: number[] = []
      const lift = unmarked(l)
      const mesh = still(lift, resort.lifts[id + 1], resort.lifts, cuts)
      const { v, ix, parts } = mesh.build(bench, cuts, id)
      const start = scene.casterCount
      if (parts) scene.addParts(parts)
      if (l.way !== 'back') count += l.towers.length + 2
      expect(scene.casterCount).toBe(count)
      let index = 0
      for (let step = start; step < count; step++) {
        const j = 7 * step
        const [x, y, z, r, group, first, n] = scene.casters.subarray(j, j + 7)
        expect(group).toBe(id)
        expect(n % 3).toBe(0)
        expect(n).toBeGreaterThan(0)
        expect(r).toBeLessThan(41)
        if (index) expect(first).toBe(index)
        index = first + n
        let far = 0
        for (let at = first; at < index; at++) {
          const p = ix[at] * 10
          far = Math.max(far, Math.hypot(x - v[p], y - v[p + 1], z - v[p + 2]))
        }
        expect(far).toBeLessThanOrEqual(r + 0.0001)
      }
      expect(index).toBe(ix.length)
    }
  })
  for (const l of resort.lifts) {
    for (const [k, s] of l.sheds.entries()) {
      const { hut } = platform(l, k)
      if (!hut[0] || l.way === 'back') continue
      test(l.name + ' has no low timber beyond the hut wall at ' + k, () => {
        const { local } = liftAxes(l, k)
        const m = new Shape()
        booth(m, l, k, false)
        booth(m, l, k, true)
        const { v, ix } = m.build(bench)
        checkCap(v, ix)
        let peak = -Infinity,
          windows = 0,
          lights = 0,
          depth = -Infinity
        for (let i = 0; i < v.length; i += 10) {
          const [a, b] = local(v[i], v[i + 2])
          const y = v[i + 1] - s.floor
          peak = Math.max(peak, y)
          if (v[i + 9] === 30) windows++
          if (v[i + 9] === 32) lights++
          if (y < 2.31) depth = Math.max(depth, Math.abs(a - hut[0]) - 1.75, Math.abs(b - hut[1]) - 2.2)
        }
        expect(depth).toBeLessThan(0.001)
        expect(peak).toBeGreaterThan(3.12)
        expect(windows).toBeGreaterThan(36)
        expect(lights).toBeGreaterThan(40)
        expect(m.vertices).toBeLessThan(1900)
      })
      if (s.kind !== 'pod') continue
      test(l.name + ' cover clears the turning drive at ' + k, () => {
        const { centre, r, high } = ends(l, k)
        const lift = unmarked(l)
        const m = new Shape()
        canopy(m, lift, k, false)
        canopy(m, lift, k, true)
        const { v } = m.build(bench)
        let head = Infinity,
          panes = 0,
          lights = 0,
          snow = 0
        for (let i = 0; i < v.length; i += 10) {
          const mat = v[i + 9]
          if (mat === 30) panes++
          if (mat === 32) lights++
          if (mat === 1) snow++
          if (Math.hypot(v[i] - centre[0], v[i + 2] - centre[2]) < r + 0.26)
            head = Math.min(head, v[i + 1] - centre[1] - high)
        }
        expect(Number.isFinite(head)).toBe(true)
        expect(head).toBeGreaterThan(0.15)
        expect(lights).toBeGreaterThan(300)
        expect(panes).toBeGreaterThan(36)
        expect(snow).toBeGreaterThan(90)
        expect(m.vertices).toBeLessThan(5400)
      })
    }
  }
}

test.skipIf(!rusutsu.made)('only streets inside the frame reach the camera', () => {
  const scene = new Scenery(new WebAssembly.Instance(resortModule), rusutsu.resort)
  const u = new Float32Array(128)
  u.set([420, 610, 530], U.org)
  for (const j of [0, 5, 10, 15]) u[U.view + j] = 1
  const parts = new Float64Array([
    420, 610, 535, 1, 1, 0, 9, 420, 610, 532, 1, 1, 9, 12, 420, 610, 530, 1, 1, 21, 24, 420, 610, 511, 2, 1, 45, 18000,
    422, 610, 530, 1, 1, 18045, 6,
  ])
  scene.addParts(parts, true)
  // The sun sees the same houses with one face for each side.
  for (let i = 0; i < 5; i++) {
    parts[7 * i + 4] = 11
    parts[7 * i + 5] = i * 6
    parts[7 * i + 6] = 6
  }
  scene.addParts(parts)
  scene.look(u)
  scene.buildings(u)
  expect(scene.streetCount).toBe(2)
  expect([...scene.street.subarray(0, 6)]).toEqual([1, 9, 36, 1, 18045, 6])
  // A house just behind the lens still blocks the sun.
  for (const j of [0, 5, 10, 15]) u[U.light + j] = 1
  u[U.light] = 1.1
  u[U.light + 10] = 0.1
  const n = scene.cast(u)
  expect(n).toBe(1)
  expect([...scene.shadows.subarray(0, 3)]).toEqual([11, 0, 18])
  u[U.org + 2] = 546
  scene.look(u)
  scene.buildings(u)
  expect(scene.streetCount).toBe(0)
})
