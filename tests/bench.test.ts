// Compare the posed joints with the top and the front of the
// cushion. Take the measurements in the moving chair's own frame.
import { describe, expect, test, setDefaultTimeout } from 'bun:test'
import { U, type Game } from '../src/engine/module'
import { CABIN } from '../src/engine/resort'
import { mountain, rusutsu, toward } from './hill'

setDefaultTimeout(60_000)
const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, t) => v - b[t]))

function point(g: Game, bone: number, x: number, y: number, z: number) {
  const u = g.uni,
    b = U.rider + bone * 12
  return [0, 4, 8].map(
    (row) => u[b + row] * x + u[b + row + 1] * y + u[b + row + 2] * z + u[b + row + 3] + u[U.org + row / 4],
  )
}

for (const { ride: g, resort, made } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  describe.each(resort.lifts)('$name', (l) => {
    test('sits against the cushion, looks ahead and stands up before the exit', () => {
      const { line, gauge } = l
      const dir = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
      const x = line[0] + (Math.cos(dir) * gauge) / 2,
        z = line[2] + (Math.sin(dir) * gauge) / 2
      const walk = toward(x + 24 * Math.sin(dir), z - 24 * Math.cos(dir))
      g.startHill(x - 2 * Math.sin(dir), z + 2 * Math.cos(dir), dir)
      g.setLifts(0, true)
      let start = -1,
        end = -1,
        frames = 0,
        slip = 0,
        hands = 0,
        wide = 0,
        error = 0,
        seat = 0,
        highest = 0,
        closest = Infinity,
        speed = 0,
        face = 1
      let previous: number[][] | undefined
      for (let i = 0; i < 5600; i++) {
        const [steer, brake] = start < 0 ? walk(g.hud) : ([0, false] as const)
        g.fillHill()
        g.frame(1 / 60, steer, brake ? 2 : 0, 0, 390 / 844, 300, 1)
        const h = g.hud
        if (start < 0 && h.chair >= 0) start = i
        if (start >= 0 && end < 0 && h.chair < 0) end = i
        if (start < 0) continue
        const elapsed = i - start
        const hips = point(g, 0, 0, 0.893, 0),
          cap = point(g, 2, 0, 1.708, -0.01)
        const track = [point(g, 16, -0.8, 0, 0), point(g, 16, 0.8, 0, 0), hips, cap]
        if (previous && elapsed !== 301) {
          for (let j = 0; j < track.length; j++) {
            const then = previous[j]
            speed = Math.max(speed, 60 * distance(track[j], then))
          }
        }
        previous = track
        if (elapsed >= 120 && elapsed <= 300) {
          const chair = g.riding(h.lift, g.aboard)!
          const aside = (p: number[]) => Math.abs((p[0] - chair.x) * Math.cos(dir) + (p[2] - chair.z) * Math.sin(dir))
          const ahead = (p: number[]) => (p[0] - chair.x) * Math.sin(dir) - (p[2] - chair.z) * Math.cos(dir)
          const cabin = l.seat === CABIN
          const floor = chair.y - chair.drop
          const middle = (hips[0] - chair.x) * Math.cos(dir) + (hips[2] - chair.z) * Math.sin(dir)
          const bench = floor + (cabin ? 0.45 : 0.38)
          seat = Math.max(seat, Math.abs(hips[1] - bench - 0.14))
          slip = Math.max(slip, Math.abs(middle), Math.abs(ahead(hips) + (cabin ? 0.61 : 0.21)))
          // Knees clear the front of the bench. The rider's back
          // may lean a little forward, never over the bindings.
          const neck = point(g, 2, 0, 1.44, -0.01)
          highest = Math.max(highest, Math.abs(ahead(neck) - ahead(hips)))
          face = Math.min(face, ahead(point(g, 2, 0, 1.44, 0.99)) - ahead(neck))
          for (let j = 0; j < 2; j++) {
            const k = j === 0 ? 1 : -1
            const knee = point(g, 8 + 2 * j, k * 0.2419, 0.4842, 0.1571)
            const ankle = point(g, 11 + j, k * 0.254858389, 0.133, -0.0193278)
            const thigh = point(g, 7 + 2 * j, k * 0.09, 0.843, 0)
            const wrist = point(g, 14 + j, k * 0.532, 0.974, 0.178)
            const elbow = point(g, 4 + 2 * j, k * 0.401, 1.131, 0.015)
            wide = Math.max(wide, aside(elbow), aside(wrist))
            const over = knee.map((v, q) => 0.71 * v + 0.29 * thigh[q])
            hands = Math.max(hands, Math.hypot(wrist[0] - over[0], wrist[1] - over[1] - 0.177, wrist[2] - over[2]))
            error = Math.max(error, Math.abs(distance(thigh, knee) - 0.419), Math.abs(distance(knee, ankle) - 0.393))
            closest = Math.min(closest, ahead(knee) - ahead(hips))
          }
          frames++
        }
        if (elapsed === 300) g.skipLift()
        if (end >= 0 && i >= end + 20) break
      }
      expect(frames).toBe(181)
      expect(end).toBeGreaterThan(start)
      expect(slip).toBeLessThan(0.034)
      expect(seat).toBeLessThan(0.022)
      expect(closest).toBeGreaterThan(0.335)
      expect(wide).toBeLessThan(0.255)
      expect(hands).toBeLessThan(0.03)
      expect(error).toBeLessThan(0.002)
      expect(highest).toBeLessThan(0.17)
      expect(face).toBeGreaterThan(0.68)
      expect(speed).toBeLessThan(9)
    })
  })
}
