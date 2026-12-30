// Compare the measured cable with the snow on the passenger side.
// A chair must not lift the rider a metre in the first tick.
import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { GRAB, U, BOARD_M, OFF_M, CHAIR_CM, CABIN_CM } from '../src/engine/layout.gen'
import { CABIN, heightAt } from '../src/engine/resort'
import { mountain, rusutsu, toward } from './hill'

setDefaultTimeout(60000)

for (const hill of [rusutsu, await mountain('hirafu')]) {
  const { made, resort, ride: g } = hill
  if (!made) continue
  describe.each(resort.lifts)('$name', (lift) => {
    const { line, gauge, seat, gap } = lift
    const n = line.length / 3,
      end = (n - 1) * gap,
      angle = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
    const side = gauge / 2,
      drop = (seat === CABIN ? CABIN_CM : CHAIR_CM) / 100
    const beside = (s: number) =>
      [
        line[0] + Math.sin(angle) * s + Math.cos(angle) * side,
        line[2] - Math.cos(angle) * s + Math.sin(angle) * side,
      ] as const
    test('matches the snow where the rider gets on and off', () => {
      for (const s of [BOARD_M, end - OFF_M]) {
        const [x, z] = beside(s),
          i = Math.floor(s / gap),
          t = s / gap - i
        const height = line[i * 3 + 1] * (1 - t) + line[i * 3 + 4] * t
        expect(Math.abs(height - drop - heightAt(resort, x, z))).toBeLessThan(0.065)
      }
    })
    test('clears both sides of the cable beyond the two platforms', () => {
      const W = seat === CABIN ? 1.13 : 0.81,
        F = seat === CABIN ? 1.32 : 0.17
      let low = 10
      const u = Math.sin(angle),
        v = Math.cos(angle)
      for (let i = 0; i < n - 1; i++) {
        if (i * gap > 80 && i * gap < end - 80) continue
        for (let t = 0; t < 1; t += 0.0625) {
          const x = line[i * 3] * (1 - t) + line[i * 3 + 3] * t
          const y = line[i * 3 + 1] * (1 - t) + line[i * 3 + 4] * t
          const z = line[i * 3 + 2] * (1 - t) + line[i * 3 + 5] * t
          for (const sg of [-1, 1])
            for (const w of [-W, 0, W])
              for (const f of [-F, 0, F]) {
                const a = sg * side + w
                low = Math.min(low, y - drop - heightAt(resort, x + v * a + u * f, z + u * a - v * f))
              }
        }
      }
      expect(low).toBeGreaterThan(-0.025)
    })
    test('bends gradually into the guides at both ends', () => {
      let bend = 0
      for (let i = 1; i < n - 1; i++) {
        if (i * gap > 80 && i * gap < end - 80) continue
        const rise = line[i * 3 + 1] - line[i * 3 - 2]
        const next = line[i * 3 + 4] - line[i * 3 + 1]
        bend = Math.max(bend, Math.abs(next - rise) / gap)
      }
      expect(bend).toBeLessThan(0.39)
    })
    if (lift.way === 'both')
      test('the way back runs on the same pair of cables', () => {
        const back = resort.lifts.find(
          (l) => l.way === 'back' && l.line[0] === line.at(-3) && l.line[2] === line.at(-1),
        )!
        expect(back.line.length).toBe(line.length)
        for (let i = 0; i < n; i++) {
          const dy = Math.abs(line[3 * i + 1] - back.line[3 * (n - i - 1) + 1])
          expect(dy).toBeLessThan(0.005)
        }
      })
    test('the cable rests on each tower', () => {
      for (const p of lift.towers) {
        const s = (p.x - line[0]) * Math.sin(angle) - (p.z - line[2]) * Math.cos(angle)
        const i = Math.floor(s / gap),
          t = s / gap - i
        const height = line[i * 3 + 1] * (1 - t) + line[i * 3 + 4] * t
        expect(Math.abs(p.top - height)).toBeLessThan(0.005)
        expect(Math.abs(p.ground - heightAt(resort, p.x, p.z))).toBeLessThan(0.01)
      }
    })
    test('resumes with the camera on the new chair', () => {
      const [x, z] = beside(-2)
      g.startHill(x, z, angle)
      g.setLifts(0, true)
      const steer = toward(...beside(24))
      const advance = () => {
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, 390 / 844, 300, 1)
      }
      for (let i = 0; i < 2400 && (i === 0 || g.hud.chair < 0); i++) {
        const [turn, brake] = steer(g.hud)
        g.fillHill()
        g.frame(1 / 60, turn, brake ? 2 : 0, brake ? GRAB : 0, 390 / 844, 300, 1)
      }
      expect(g.hud.lift).toBe(resort.lifts.indexOf(lift))
      const u = g.uni
      const gap = () => Math.hypot(u[U.eye] + u[U.org] - g.hud.x, u[U.eye + 2] + u[U.org + 2] - g.hud.z)
      // On return from a pause the shared clock chooses another
      // chair. A short change can take it into the previous camera.
      for (let i = 0; i < 120; i++) advance()
      const now = u[U.misc + 3]
      g.setLifts((now - 0.44 * lift.every) * 1000, true)
      advance()
      expect(gap()).toBeGreaterThan(3.2)
      expect(gap()).toBeLessThan(5.8)
      for (let i = 0; i < 120; i++) advance()
      expect(gap()).toBeGreaterThan(3.2)
    })
    test('leaves no step between the platform and the chair', () => {
      const [x, z] = beside(-2)
      g.startHill(x, z, angle)
      g.setLifts(0, true)
      const steer = toward(...beside(24))
      let start = -1,
        finish = -1,
        highest = 0
      for (let i = 0; i < 4200; i++) {
        const h = g.hud
        const [turn, brake] = start < 0 ? steer(h) : ([0, false] as const)
        g.fillHill()
        g.frame(1 / 60, turn, brake ? 2 : 0, brake ? GRAB : 0, 844 / 390, 300, 1)
        const after = g.hud
        if (start < 0 && after.chair >= 0) {
          expect(after.lift).toBe(resort.lifts.indexOf(lift))
          start = i
        }
        if (start >= 0 && after.chair < 0 && finish < 0) finish = i
        // Skip over the middle of the line. Compare the last approach
        // and the first few metres on snow at full frame rate.
        if (start >= 0 && i === start + 120) g.skipLift()
        if (start >= 0 && i !== start + 121) highest = Math.max(highest, Math.abs(after.y - h.y))
        if (finish >= 0) {
          expect(after.chair).toBe(-1)
          if (i >= finish + 30) break
        }
      }
      expect(start).toBeGreaterThan(0)
      expect(finish).toBeGreaterThan(start)
      expect(highest).toBeLessThan(0.1)
    })
  })
}

// From Gondola 1 the way down goes through another queue. Given no
// input the rider walks past it. They can still steer into it.
for (const take of [false, true])
  test.skipIf(!rusutsu.made)(
    take ? 'steer from the gondola into the next queue' : 'coast past the queue after getting off the gondola',
    () => {
      const { resort, ride: g, put, go } = rusutsu
      const lift = resort.lifts.find((l) => l.name === 'Gondola 1 to East')!
      const { line, gauge } = lift
      const dir = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
      const x = line[0] + (Math.cos(dir) * gauge) / 2,
        z = line[2] + (Math.sin(dir) * gauge) / 2
      put(x - 2 * Math.sin(dir), z + 2 * Math.cos(dir), dir)
      g.setLifts(0, true)
      const steer = toward(x + 24 * Math.sin(dir), z - 24 * Math.cos(dir))
      for (let i = 0; i < 40 && (i === 0 || g.hud.chair < 0); i++) go(1, steer)
      expect(g.hud.lift).toBe(resort.lifts.indexOf(lift))
      g.skipLift()
      for (let i = 0; i < 60 && g.hud.chair >= 0; i++) go(1, () => [0])
      expect(g.hud.chair).toBe(-1)
      let boarded = -1
      // At 45 s the next queue lies just ahead. Aim five metres
      // past the waiting point with a brake above walking speed.
      const visit = resort.lifts.find((l) => l.name === 'East No.1 Pair')!
      const u = Math.atan2(visit.line.at(-3)! - visit.line[0], visit.line[2] - visit.line.at(-1)!)
      const seek = toward(
        visit.line[0] + (BOARD_M + 5) * Math.sin(u) + (Math.cos(u) * visit.gauge) / 2,
        visit.line[2] - (BOARD_M + 5) * Math.cos(u) + (Math.sin(u) * visit.gauge) / 2,
      )
      go(
        45,
        () => [0],
        (h) => {
          if (h.chair >= 0) boarded = h.lift
        },
      )
      go(
        23,
        (h) => (take && h.chair < 0 ? seek(h) : [0]),
        (h) => {
          if (h.chair >= 0) boarded = h.lift
        },
      )
      expect(boarded).toBe(take ? resort.lifts.indexOf(visit) : -1)
    },
  )
