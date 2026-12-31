// The lens should see the edge the hand reaches. A melon in
// switch puts the hand behind the boot. Check the real landing
// against the view the rider had while holding the board.
import { expect, test } from 'bun:test'
import { loadGame, start, clamp } from './ride'
import { RUN, RIDING, TRAINING, RIGHT_FOOT, CONTACT, U, M, JUMP, SPIN_LEFT } from '../src/engine/module'

const sub = (a: number[], b: number[]) => a.map((v, k) => (v - b[k]) * 120)
const g = await loadGame()
for (const setup of [CONTACT, TRAINING, TRAINING + RIGHT_FOOT])
  for (const switched of [false, true])
    for (const aspect of [390 / 844, 844 / 390, 1440 / 900]) {
      test(
        [
          switched ? 'melon' : 'Indy',
          setup === CONTACT ? 'ranked' : setup === TRAINING ? 'left' : 'right',
          aspect,
        ].join(' '),
        () => {
          start(g, 4242, RIDING + RUN + setup)
          let samples = 0,
            least = 1,
            most = 0,
            acc = 0,
            margin = 1,
            release = 0
          const frames: { eye: number[]; view: Float32Array; origin: Float32Array }[] = []
          const u = g.uni,
            b = U.rider + 12 * 16
          for (let i = 0; i < 1480; i++) {
            g.build(3)
            g.build(3)
            const h = g.hud
            const hold = i > 1200 && h.air > 0.15 && h.air < 1.1
            g.frame(
              1 / 120,
              i ? clamp(g.aim(13, true) * 3.2) : 0,
              hold ? 1 : 0,
              switched && i === 240 ? JUMP | SPIN_LEFT : 0,
              aspect,
              330,
              1,
            )
            if (i < 1223) continue
            const m = g.motion(),
              board = [0, 4, 8].map((row) => u[b + row + 3])
            const origin = u.slice(U.org, U.org + 3)
            const eye = [0, 1, 2].map((k) => u[U.eye + k] + origin[k])
            const view = u.slice(U.view, U.view + 16)
            const j = frames.length
            if (j >= 2)
              acc = Math.max(
                acc,
                Math.hypot(...sub(sub(eye, frames[j - 1].eye), sub(frames[j - 1].eye, frames[j - 2].eye))),
              )
            if (m[M.held] > 0.09 && hold) {
              // The sign of this dot product tells which edge faces the lens.
              expect(m[M.grip_kind]).toBe(switched ? 4 : 1)
              const dir = board.map((x, k) => u[U.eye + k] - x)
              const cos = dir.reduce((s, x, k) => s + x * u[b + 2 + 4 * k], 0) / Math.hypot(...dir)
              least = Math.min(least, cos * (switched ? -1 : 1))
              most = Math.max(most, Math.abs(cos))
              samples++
            }
            if (j > 40 && !g.hud.air) {
              // The next landing must be in frame all the way through the grab.
              release = i
              for (const old of frames.slice(70, -8)) {
                const rel = board.map((x, k) => x + origin[k] - old.origin[k])
                const p = (n: number) => rel.reduce((s, x, k) => s + x * old.view[n + 4 * k], old.view[n + 12])
                expect(p(3)).toBeGreaterThan(0)
                margin = Math.min(margin, (1 - Math.max(Math.abs(p(0)), Math.abs(p(1))) / p(3)) * 0.5)
              }
              break
            }
            frames.push({ eye, origin, view })
          }
          expect(release).toBeGreaterThan(1380)
          expect(samples).toBeGreaterThan(20)
          expect(acc).toBeLessThan(75)
          expect(margin).toBeGreaterThan(0.04)
          expect(most).toBeLessThan(0.45)
          expect(least).toBeGreaterThan(0.105)
        },
      )
    }
