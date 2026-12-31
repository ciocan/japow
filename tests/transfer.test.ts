// The return cable enters East Gondola 2 at an angle.
import { expect, test } from 'bun:test'
import { still } from '../src/engine/lift'
import { Workspace } from '../src/engine/resort-module'
import { cabin } from '../src/engine/cabin'
import { liftAxes, rusutsu } from './hill'

if (rusutsu.made)
  test('both cabins on the transfer clear the rear door of the shared hall', () => {
    const work = new Workspace()
    const lifts = rusutsu.resort.lifts
    const l = lifts.find((l) => l.sheds[0].kind === 'none')!
    const start = l.sheds[0]
    const h = lifts.find((l) => {
      const s = l.sheds[0]
      return s.kind === 'gable' && Math.hypot(s.x - start.x, s.z - start.z) < s.long / 2
    })!
    const s = h.sheds[0]
    const { local } = liftAxes(h, 0)
    const rear = local(s.x, s.z)[1] - s.long / 2
    const { v, ix } = still(h, undefined, lifts).build(work)
    const opening = [Infinity, Infinity]
    for (let i = 0; i < ix.length; i += 3) {
      const points = Array.from(ix.subarray(i, i + 3), (j) => [
        ...local(v[j * 10], v[j * 10 + 2]),
        v[j * 10 + 1] - s.floor,
      ])
      if (!points.every(([, z]) => Math.abs(z - rear) < 0.003) || !points.some(([, , y]) => y < 2.8)) continue
      for (const [x] of points) {
        const side = Number(x > 0)
        opening[side] = Math.min(opening[side], Math.abs(x))
      }
    }
    expect(opening.every(Number.isFinite)).toBe(true)
    const { at } = liftAxes(l, 0)
    for (const near of [false, true]) {
      const body = cabin(l.look.cabin ?? 'red', near, false).build(work).v
      for (const sign of [-1, 1]) {
        let gap = Infinity
        // Project the whole car along its path, including the baskets.
        for (let j = 0; j < body.length; j += 10) {
          const u = (l.gauge / 2 + body[j]) * sign
          const [x, z] = at(u, 0, 0),
            [a, b] = at(u, 30, 0)
          const [x0, z0] = local(x, z),
            [x1, z1] = local(a, b)
          const cross = x0 + ((x1 - x0) * (rear - z0)) / (z1 - z0)
          gap = Math.min(gap, opening[0] + cross, opening[1] - cross)
        }
        expect(gap).toBeGreaterThan(0.24)
      }
    }
  })
