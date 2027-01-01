import { expect, test } from 'bun:test'
import { rusutsu, mountain, liftAxes } from './hill'
import { BOGIE, DAY_S, INST, SHEAVES, LINER_MM, U } from '../src/engine/layout.gen'
import { bogies, sheave, tower } from '../src/engine/tower'
import { Workspace, resortModule } from '../src/engine/resort-module'
import { Scenery } from '../src/engine/scenery'
import { cables } from '../src/engine/wheel'
import { padRadius } from '../src/engine/resort'
import { Shape } from '../src/engine/shape'

const bench = new Workspace()
const radius = LINER_MM / 1000
test('the spokes sit inside the rubber face on the outside of each axle', () => {
  const { v, ix } = sheave().build(bench)
  let steel = 0,
    tire = 0
  for (let i = 0; i < v.length; i += 10) {
    const r = Math.hypot(v[i + 1], v[i + 2])
    if (v[i + 9] === 35) tire = Math.max(tire, r)
    if (v[i + 9] === 36) steel = Math.max(steel, r)
  }
  expect(tire).toBeCloseTo(radius, 6)
  expect(steel).toBeGreaterThan(0.115)
  expect(steel).toBeLessThan(radius - 0.016)
  expect(v.every(Number.isFinite)).toBe(true)
  expect(ix.length / 3).toBeLessThan(400)
})

for (const { resort, made } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  const scene = new Scenery(new WebAssembly.Instance(resortModule), resort)
  const f = new Float32Array(128)
  for (const i of [0, 5, 10, 15]) f[U.view + i] = 1
  const at = (x: number, y: number, z: number, clock: number) => {
    f.set([x, y, z], U.org)
    f[U.misc + 3] = clock
    scene.look(f)
    scene.buildings(f)
  }
  for (const l of resort.lifts) {
    test(l.name + ' runs both banks against the rope from the drawing', () => {
      const heads = bogies(l)
      if (l.way === 'back') {
        expect(heads.length).toBe(0)
        return
      }
      const { gauge } = l,
        { local } = liftAxes(l, 0)
      const m = new Shape()
      cables(m, l)
      const { v } = m.build(bench)
      // Recover the centre of each four-sided ring on one of
      // the two identical ropes. A bend can fall between wheels.
      const path = []
      for (let i = 0; i < v.length / 2; i += 40) {
        let b = 0,
          y = 0
        for (let j = i; j < i + 40; j += 10) {
          b += local(v[j], v[j + 2])[1] / 4
          y += v[j + 1] / 4
        }
        path.push([b, y])
      }
      let mis = 0,
        clear = Infinity,
        offset = 0,
        padding = 0
      const base = new Shape(),
        detail = new Shape()
      for (const [i, p] of l.towers.entries()) {
        const [, t] = local(p.x, p.z)
        const row = heads.subarray(i * BOGIE, (i + 1) * BOGIE)
        const [cx, cy, cz, rx, rz, r, dir, omega] = row
        expect(Math.sign(omega)).toBe(-dir * Math.sign(gauge))
        expect(Math.abs(Math.abs(omega) * radius - l.full)).toBeLessThan(0.0011)
        const spokes = (omega * 6 * DAY_S) / (2 * Math.PI)
        expect(Math.abs(spokes - Math.round(spokes))).toBeLessThan(0.000001)
        // One head at a time in the real instance buffer.
        scene.heads.set(row)
        at(cx, cy, cz, 1)
        expect(scene.sheaveCount).toBe(2 * SHEAVES)
        expect([...scene.nearTowers.subarray(0, 2)]).toEqual([1, 0])
        const first = 1 + scene.wheelCount
        for (let bank = 0; bank < 2; bank++)
          for (let j = 0; j < SHEAVES; j++) {
            const side = bank ? -1 : 1,
              b = row[10 + j * 2],
              h = row[11 + j * 2]
            const k = (first + bank * SHEAVES + j) * INST
            const a = scene.hooks[k + 4]
            const u = scene.hooks[k] + f[U.org],
              z = scene.hooks[k + 2] + f[U.org + 2]
            offset = Math.max(
              offset,
              Math.abs(Math.cos(a) - rx * side),
              Math.abs(-Math.sin(a) - rz * side),
              Math.abs(omega - scene.hooks[k + 7]),
              Math.abs(scene.hooks[k + 1] + f[U.org + 1] - cy - h),
              Math.hypot(u - cx - rx * r * side - rz * b, z - cz - rz * r * side + rx * b),
            )
            const x = t + b,
              y = cy + h
            let d = 99
            for (let k = 1; k < path.length; k++) {
              const [a, b] = path[k - 1],
                dx = path[k][0] - a,
                dy = path[k][1] - b
              const f = Math.min(1, Math.max(0, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy)))
              d = Math.min(d, Math.hypot(x - a - dx * f, y - b - dy * f))
            }
            mis = Math.max(mis, Math.abs(d - radius - 0.035))
            if (j > 0) clear = Math.min(clear, Math.hypot(b - row[8 + j * 2], h - row[9 + j * 2]) - 2 * radius)
          }
        at(cx, cy - 8, cz, 4)
        expect(scene.sheaveCount).toBe(0)
        expect(scene.nearTowers[0]).toBe(1)
        at(cx, cy, cz - 130, 4)
        expect(scene.sheaveCount + scene.nearTowers[0]).toBe(0)
        tower(base, l, i, heads, detail)
        const post = new Shape()
        tower(post, l, i, heads)
        const mesh = post.build(bench).v
        let outer = 0
        for (let j = 0; j < mesh.length; j += 10) {
          if (mesh[j + 9] === 27 || mesh[j + 9] === 42)
            outer = Math.max(outer, Math.hypot(mesh[j] - cx, mesh[j + 2] - cz))
        }
        padding = Math.max(padding, Math.abs(outer - padRadius(l)))
      }
      // The cover and both straps end at the collision circle.
      expect(padding).toBeLessThan(0.0003)
      expect(mis).toBeLessThan(0.0002)
      expect(clear).toBeGreaterThan(0.1)
      expect(offset).toBeLessThan(0.00001)
      const all = detail.build(bench).ix.length
      expect(base.build(bench).ix.length).toBeLessThan(all / 2)
    })
  }
}
