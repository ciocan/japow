// The outer jaw runs above and below the same wheels on the way up.
import { expect, test } from 'bun:test'
import { chair } from '../src/engine/carrier'
import { cabin } from '../src/engine/cabin'
import { Workspace } from '../src/engine/resort-module'
import { CABIN } from '../src/engine/resort'
import { Shape } from '../src/engine/shape'
import { bogies, tower } from '../src/engine/tower'
import { BOGIE, LINER_MM, SHEAVES } from '../src/engine/layout.gen'
import { liftAxes, mountain, rusutsu } from './hill'

const work = new Workspace()
for (const { made, resort } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  for (const l of resort.lifts) {
    test(l.name + ' hanger clears the running faces of the tower wheels', () => {
      const hand = Math.sign(l.gauge)
      for (const fine of [true, false]) {
        const panes = new Shape()
        const m =
          l.seat === CABIN
            ? cabin(l.look.cabin ?? 'red', fine, false, panes, hand)
            : chair(work.e.jp_width(l.seat), l.seat, fine, l.look.hood, panes, hand)
        const { v } = m.build(work)
        let bad = 0,
          neck = 0,
          jaw = 0
        for (let j = 0; j < v.length; j += 10) {
          const x = v[j] * hand,
            y = v[j + 1]
          if (y < -0.495) continue
          if (x < 0.052 && Math.abs(y) > 0.034) bad++
          if (x > 0.152 && y < -0.01) neck++
          if (Math.abs(x) < 0.052 && Math.abs(y) < 0.0335) jaw++
        }
        expect(bad).toBe(0)
        expect(neck).toBeGreaterThan(0)
        expect(jaw).toBeGreaterThan(0)
      }
    })
  }
}
// Sweep the highest points of the moving roof past every cross
// beam and wheel. The overhang climbs ahead of the low end
// of the car on a steep cable. Check the return side as well.
for (const { resort, made } of [rusutsu, await mountain('hirafu')])
  if (made)
    for (const l of resort.lifts) {
      if (l.seat !== CABIN || l.way === 'back') continue
      for (const fine of [true, false])
        test(l.name + ' clears each tower on the climb, ' + (fine ? 'near' : 'far'), () => {
          const { line, gap } = l,
            heads = bogies(l),
            { local } = liftAxes(l, 0)
          const { v } = cabin(l.look.cabin ?? 'red', fine, false, undefined, Math.sign(l.gauge)).build(work)
          // Keep the highest point for each distance from the hanger.
          const profile = new Map<number, number>()
          for (let i = 0; i < v.length; i += 10) {
            if (v[i + 1] < -1.46 || v[i + 1] > -0.75) continue
            const z = Math.abs(v[i + 2])
            profile.set(z, Math.max(profile.get(z) ?? -Infinity, v[i + 1]))
          }
          const envelope = Array.from(profile)
          let steel = Infinity,
            rubber = Infinity
          for (const [i, t] of l.towers.entries()) {
            const row = heads.subarray(i * BOGIE, (i + 1) * BOGIE)
            const [, d] = local(t.x, t.z)
            const cable = (along: number) => {
              const step = (d + along) / gap,
                k = Math.floor(step)
              return line[3 * k + 1] + (step - k) * (line[3 * k + 4] - line[3 * k + 1]) - row[1]
            }
            const m = new Shape()
            tower(m, l, i, heads)
            const { v: a } = m.build(work)
            for (let j = 0; j < a.length; j += 10) {
              const [u, s] = local(a[j], a[j + 2]),
                y = a[j + 1] - row[1],
                b = s - d
              if (Math.abs(Math.abs(u) - row[5]) > 1.2 || y < -1.91) continue
              for (const [z, h] of envelope) steel = Math.min(steel, y - Math.max(cable(b + z), cable(b - z)) - h)
            }
            for (let k = 0; k < SHEAVES; k++) {
              const s = row[10 + 2 * k],
                y = row[11 + 2 * k]
              for (let cut = -20; cut <= 20; cut++) {
                const db = cut * 0.0077,
                  b = s + db,
                  edge = y - Math.sqrt((LINER_MM / 1000) ** 2 - db ** 2)
                for (const [z, h] of envelope)
                  rubber = Math.min(rubber, edge - Math.max(cable(b + z), cable(b - z)) - h)
              }
            }
          }
          expect(profile.size).toBeGreaterThan(3)
          expect(Number.isFinite(steel + rubber)).toBe(true)
          expect(steel).toBeGreaterThan(0.03)
          expect(rubber).toBeGreaterThan(0.025)
        })
    }
