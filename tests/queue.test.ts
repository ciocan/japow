// Start on the approach with both boots strapped in. No steering
// script, teleport or skip until the moving seat picks the rider up.
import { expect, test } from 'bun:test'
import { JUMP, E, SPIN_LEFT, U, RIDER_BONES } from '../src/engine/module'
import { CABIN, lineup, type LiftMap } from '../src/engine/resort'
import { Workspace } from '../src/engine/resort-module'
import { mountain, rusutsu } from './hill'

function lane({ line, gauge }: LiftMap) {
  const dir = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
  const dx = Math.sin(dir),
    dz = -Math.cos(dir)
  return [line[0] + 6 * dx - (gauge / 2) * dz, line[2] + 6 * dz + (gauge / 2) * dx, dir] as const
}
function point(b: Float32Array, i: number, offset: number) {
  const at = i * 12
  return [0, 4, 8].map((row) => b[at + row + 3] + offset * b[at + row])
}
const gap = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]))
const width = new Workspace()
const hirafu = await mountain('hirafu')
for (const { made, resort, ride: g } of [rusutsu, hirafu]) {
  for (const [id, lift] of (made ? resort.lifts : []).entries()) {
    test('take ' + lift.name + ' after letting the first seat pass', () => {
      const [x, z, dir] = lane(lift)
      g.startHill(x, z, dir)
      // An empty chair arrives at the line a fifth of a second later.
      // The rider cannot be ready for that one.
      g.setLifts(1000 * (12 / lift.creep - 0.2), true)
      let freed = 0,
        steps = 0,
        boot = 0,
        front = 0,
        fastest = 0,
        when = 0,
        walked = 0,
        planted = 0
      const cabin = lift.seat === CABIN
      let previous: number[] | undefined
      const passenger = new Float32Array(RIDER_BONES * 12)
      const advance = () => {
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, 390 / 844, 300, 1)
        passenger.set(g.uni.subarray(U.rider, U.rider + passenger.length))
        return g.onBench(passenger)
      }
      for (let i = 1; i <= 1800; i++) {
        const kit = advance(),
          h = g.hud
        if (h.chair >= 0) {
          expect(h.lift).toBe(id)
          when = i / 60
          break
        }
        if (!kit) continue
        freed++
        const loose = gap(point(passenger, 12, -0.26), point(passenger, 16, -0.26))
        const lead = gap(point(passenger, 11, 0.26), point(passenger, 16, 0.26))
        if (kit === 1) front = Math.max(front, lead)
        const foot = point(passenger, 12, -0.26).map((v, j) => v + g.uni[U.org + j])
        if (previous && h.speed > 0.6 && gap(foot, previous) < 0.003) planted++
        previous = foot
        // Carry the board upright through the side door with both
        // boots clear. Do not slide in still standing on the board.
        if (kit === 2 && h.speed > 0.5 && loose > 0.3 && lead > 0.3 && Math.abs(passenger[16 * 12 + 4]) > 0.92) walked++
        if (loose > 0.16 && h.speed > 0.4) steps++
        boot = Math.max(boot, loose)
        fastest = Math.max(fastest, h.speed)
      }
      expect(freed).toBeGreaterThan(60)
      expect(steps).toBeGreaterThan(20)
      expect(planted).toBeGreaterThan(10)
      if (cabin) expect(walked).toBeGreaterThan(45)
      else expect(walked).toBe(0)
      expect(boot).toBeGreaterThan(0.24)
      expect(front).toBeLessThan(0.008)
      expect(fastest).toBeGreaterThan(0.8)
      expect(fastest).toBeLessThan(3.2)
      expect(when).toBeGreaterThan(3)
      expect(when).toBeLessThan(30)
      for (let i = 0; i < 120; i++) advance()
      expect(advance()).toBe(lift.seat === CABIN ? 2 : 1)
    })

    test('clear the ramp and stop to fasten the bindings on ' + lift.name, () => {
      const from = lineup(
        resort,
        resort.names.find((p) => p.lift && p.text === lift.name)!,
      )
      g.startHill(from.x, from.z, from.dir)
      g.setLifts(1000 * (12 / lift.creep - 1.23), true)
      const { line, gauge } = lift
      const [, , angle] = lane(lift)
      // The ski baskets on the sliding doors also reach into the lane.
      const half = lift.seat === CABIN ? 1.32 : width.e.jp_width(lift.seat)
      let room = Infinity
      function measure() {
        const x = g.hud.x - line.at(-3)!,
          z = g.hud.z - line.at(-1)!
        // Stop clear of the entire return line, whatever the clock.
        const along = x * Math.sin(angle) - z * Math.cos(angle)
        const across = x * Math.cos(angle) + z * Math.sin(angle) + gauge / 2
        room = Math.min(room, Math.hypot(Math.max(0, along), Math.max(0, Math.abs(across) - half)))
      }
      let seated = 0,
        stopped = 0,
        fastened = false,
        kicks = 0,
        off = 0,
        coast = 0,
        back = 0
      let x = 0,
        z = 0,
        clear = Infinity,
        carried = 0,
        reachable = 0
      let previous: number[][] | undefined,
        feet = 0,
        tip = 0
      const passenger = new Float32Array(RIDER_BONES * 12)
      for (let i = 0; i < 60 * 90; i++) {
        if (seated === 128) g.skipLift()
        g.fillHill()
        g.frame(1 / 60, 0, 0, off > 0 && !fastened && off % 12 === 1 ? JUMP | SPIN_LEFT : 0, 844 / 390, 300, 1)
        const h = g.hud
        passenger.set(g.uni.subarray(U.rider, U.rider + passenger.length))
        const kit = g.onBench(passenger)
        const now = [
          [12, -0.26],
          [11, 0.26],
          [16, -0.73],
          [16, 0.73],
        ].map(([i, v]) => point(passenger, i, v).map((x, j) => x + g.uni[U.org + j]))
        if (previous && i > 10 && seated !== 128) {
          for (let j = 0; j < 4; j++) {
            const speed = gap(previous[j], now[j]) * 60
            if (j < 2) feet = Math.max(feet, speed)
            else tip = Math.max(tip, speed)
          }
        }
        previous = now
        if (g.events.some(([e]) => e === E.pop)) kicks++
        if (h.chair >= 0) {
          if (!seated) expect(h.lift).toBe(id)
          seated++
          continue
        }
        if (!seated) continue
        if (!off) {
          x = h.x
          z = h.z
        }
        off++
        measure()
        if (g.onFoot) {
          const dist = Math.hypot(h.x - x, h.z - z)
          if (h.speed < 0.05) {
            stopped++
            clear = Math.min(clear, dist)
          }
          if (kit === 2 && h.speed > 0.5 && Math.abs(passenger[16 * 12 + 4]) > 0.92) carried++
          if (gap(point(passenger, 12, -0.26), point(passenger, 16, -0.26)) < 0.035 && h.speed < 0.05) reachable++
          if (h.speed > 0.5 && gap(point(passenger, 12, -0.26), point(passenger, 16, -0.26)) > 0.1) coast++
        } else if (!fastened) {
          fastened = true
          back = i
        }
        if (fastened && i - back >= 120) break
      }
      expect(seated).toBeGreaterThan(128)
      expect(kicks).toBe(0)
      expect(coast).toBeGreaterThan(45)
      expect(fastened).toBe(true)
      expect(stopped).toBeGreaterThan(25)
      expect(feet).toBeLessThan(7.5)
      expect(tip).toBeLessThan(8.5)
      expect(reachable).toBeGreaterThan(0)
      if (lift.seat === CABIN) expect(carried).toBeGreaterThan(45)
      expect(clear).toBeGreaterThan(lift.seat === CABIN ? 2.0 : 5.9)
      expect(g.hud.speed).toBeGreaterThan(0.5)
      // Follow the turn after strapping in, past the other cable.
      for (let i = 0; i < 60 * 6; i++) {
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, 844 / 390, 300, 1)
        measure()
      }
      expect(room).toBeGreaterThan(1.0)
    })
  }
}
