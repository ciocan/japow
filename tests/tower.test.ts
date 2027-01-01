import { padRadius } from '../src/engine/resort'
import { expect, test } from 'bun:test'
import { mountain, rusutsu } from './hill'

for (const { resort, made, put, go } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  for (const l of resort.lifts) {
    if (l.way === 'back') continue
    test(l.name + ' starts clear of each padded post, even from a tap in the middle', () => {
      let near = Infinity,
        far = 0
      for (const { x, z } of l.towers) {
        put(x, z, 0)
        const h = go(1 / 60, () => [0])
        const d = Math.hypot(h.x - x, h.z - z)
        near = Math.min(near, d)
        far = Math.max(far, d)
      }
      expect(near).toBeGreaterThan(padRadius(l) + 0.9)
      expect(far).toBeLessThan(2)
    })
    test(l.name + ' keeps a whole board outside the pads in motion', () => {
      let near = Infinity
      for (const { x, z } of l.towers) {
        put(x, z + 1.85, 0)
        go(
          1.02,
          () => [0],
          (h) => {
            near = Math.min(near, Math.hypot(h.x - x, h.z - z))
          },
        )
      }
      expect(near).toBeGreaterThan(padRadius(l) + 0.9)
    })
  }
}
