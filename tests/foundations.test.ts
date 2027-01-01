// A wall can sit well below the platform at one end. Walk its
// bottom edge against the same survey the rider sees.
import { expect, test } from 'bun:test'
import { town } from '../src/engine/houses'
import { station } from '../src/engine/station'
import { heightAt } from '../src/engine/resort'
import { Shape } from '../src/engine/shape'
import { Workspace } from '../src/engine/resort-module'
import { mountain, rusutsu } from './hill'

const work = new Workspace()
for (const { resort, made } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  const gap = (shape: Shape, floor: number) => {
    const { v } = shape.build(work)
    let worst = -Infinity
    for (let i = 0; i + 39 < v.length; i += 10) {
      if (v[i + 1] >= floor - 1 || v[i + 1] !== v[i + 11] || Math.abs(v[i + 4]) > 0.01 || v[i + 21] <= floor) continue
      if (v[i + 10] !== v[i + 20] || v[i + 12] !== v[i + 22]) continue
      const x = v[i],
        z = v[i + 2],
        dx = v[i + 10] - x,
        dz = v[i + 12] - z
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) * 4))
      for (let j = 0; j <= steps; j++) {
        const snow = heightAt(resort, x + (dx * j) / steps, z + (dz * j) / steps)
        worst = Math.max(worst, v[i + 1] - snow)
      }
    }
    return worst
  }
  for (const [id, lift] of resort.lifts.entries())
    for (const [k, shed] of lift.sheds.entries()) {
      if (!['hall', 'gable'].includes(shed.kind) || lift.way === 'back') continue
      test('snow meets the walls at end ' + k + ' of ' + lift.name, () => {
        const shape = new Shape()
        station(shape, lift, k, false, resort.lifts[id + 1], resort.lifts)
        const bottom = gap(shape, shed.floor)
        expect(Number.isFinite(bottom)).toBe(true)
        expect(bottom).toBeLessThan(-0.15)
      })
    }
  test('no daylight under the houses near ' + resort.lifts[0].name, () => {
    const gaps = resort.houses.map((h) => gap(town([h])[0], h.floor))
    expect(gaps.every(Number.isFinite)).toBe(true)
    expect(Math.max(...gaps)).toBeLessThan(-0.15)
  })
}
