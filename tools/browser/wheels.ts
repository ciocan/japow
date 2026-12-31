// Can a turning seat hit someone coming through either reader or
// getting off on the ramp? Use the actual boots, board and clothing.
// doors.ts checks contact with the cabin we are getting into or out of.
import assert from 'node:assert/strict'
import { liftAxes, mountain, rusutsu } from '../../tests/hill'
import { U, RIDER_BONES, RIDER_FLOATS, HANGER, WHEEL_CM } from '../../src/engine/layout.gen'
import { GRAB } from '../../src/engine/module'
import { CABIN, lineup, platform } from '../../src/engine/resort'
import { travel } from '../../src/engine/lift'
import { skin } from './skin'

const bones = new Float32Array(RIDER_BONES * 12)
const hz = 30,
  inset = WHEEL_CM / 100
let moving = Infinity,
  aisle = Infinity,
  vertices = 0,
  frames = 0,
  trips = 0,
  braked = 0,
  starts = 0
for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  assert(made)
  const model = g.body(2),
    { v, ix } = model
  const indices = travel(model).map(({ first, count }) =>
    Array.from(new Set(ix.slice(first / 2, first / 2 + count))).map((i) => i * RIDER_FLOATS),
  )
  for (const [id, l] of resort.lifts.entries()) {
    const { gauge } = l,
      sign = Math.sign(gauge),
      cabin = l.seat === CABIN
    // Include the folded cover on the back of an empty chair.
    const width = [1.36, 1.08, 1.32, 1.93, 0.39][l.seat]
    const rear = cabin ? 1.32 : l.look.hood === 'none' ? 0.64 : 1.04
    const radius = Math.abs(gauge) / 2 + width,
      sweep = Math.hypot(radius, rear)
    const base = liftAxes(l, 0),
      summit = liftAxes(l, 1),
      p = platform(l, 0)
    const centres = [base, summit].map((h) => h.at(0, inset, 0))
    const turn = l.way === 'up' ? id : id + (l.way === 'both' ? 1 : -1)
    const lines = turn === id ? [id] : [turn, id]
    const menu = lineup(
      resort,
      resort.names.find((p) => p.lift && p.text === l.name)!,
    )
    for (const input of [0, 1, -1, 2, 3]) {
      const shift = input === 2 ? -sign : input
      const start =
        input === 3
          ? ([menu.x, menu.z, menu.dir] as const)
          : p.gate
            ? base.at(sign * (p.reach + 2.35), p.gate + shift, (-sign * Math.PI) / 2 + 0.24 * shift)
            : base.at(p.readers[0] + shift, p.rear - 2.45, -0.24 * shift)
      g.startHill(...start)
      g.setLifts(1000 * (12 / l.creep - 1.23 + input * l.every * 0.23), true)
      const label = l.name + ' run ' + input
      let seated = 0,
        off = 0,
        wait = 0
      for (let i = 0; i < 80 * hz; i++) {
        // Hold the brake after a map start until a seat passes.
        if (input === 3 && i > (l.every + 1) * hz) break
        if (seated === hz * 3) g.skipLift()
        // Stop and let a full interval between chairs go by in the bend.
        if (input === 2 && !seated && !wait && i > 1) {
          const [a, b] = base.local(g.hud.u, -g.hud.world)
          if (p.gate ? sign * a < p.reach - 0.62 : b > 1.78) wait = 1
        }
        const pause = wait > 0 && wait < (l.every + 1) * hz
        if (pause) wait++
        const hold = input === 3 || pause || (input === 2 && off > hz && off < 20 * hz)
        const steer = off && off < 7 * hz && Math.abs(input) === 1 ? input : 0
        g.fillHill()
        g.frame(1 / hz, steer, hold ? 2 : 0, hold ? GRAB : 0, 390 / 844, 300, 1)
        const h = g.hud
        if (h.chair >= 0) {
          seated++
          continue
        }
        if (seated && ++off > hz * 22) break
        const top = seated > 0
        const [x0, z0, d] = centres[Number(top)]
        const dr = Math.hypot(h.u - x0, h.world + z0)
        if (input !== 3 && dr > radius + 1.6) {
          if (top && dr > 11) break
          continue
        }
        const origin = g.uni.subarray(U.org, U.org + 3)
        bones.set(g.uni.subarray(U.rider, U.rider + bones.length))
        const range = indices[g.onBench(bones)]
        const local = top ? summit : base
        // At the entry a rider can wait indefinitely. Test every
        // position of the chair, even when no seat is nearby.
        if (!top && (input === 3 || base.local(h.u, -h.world)[1] < 7.16)) {
          let gap = Infinity
          for (const k of range) {
            const y = skin(bones, v, k, 4) + origin[1] - l.line[1]
            if (y < (cabin ? -3.06 : -3.5) || y > -1.6) continue
            const [a, z] = base.local(skin(bones, v, k, 0) + origin[0], skin(bones, v, k, 8) + origin[2])
            const room = z < inset + rear ? Math.hypot(a, Math.max(0, inset - z)) - sweep : sign * a - radius
            gap = Math.min(room, gap)
          }
          assert(gap > 0.01, label + ' inside the turn at ' + i + ', ' + gap + 'm')
          aisle = Math.min(aisle, gap)
          vertices += range.length
        }
        for (const line of lines) {
          const rows = g.chairs(line, g.uni[U.misc + 3], -1)
          for (let j = 0; j < rows.length; j += HANGER) {
            const x = rows[j],
              z = rows[j + 2],
              a = rows[j + 3]
            const straight = Math.abs(Math.sin(a - d)) < 0.0001
            if (input !== 3 && straight && Math.abs(local.local(x, z)[1]) > 8.2) continue
            if (straight && top && off < (cabin ? 2.36 : 0.52) * hz) continue
            if (Math.hypot(x - h.u, z + h.world) > width + 2.52) continue
            frames++
            const x1 = origin[0] - x,
              y1 = origin[1] - rows[j + 1],
              z1 = origin[2] - z,
              c = Math.cos(a),
              s = Math.sin(a)
            let gap = Infinity
            for (const k of range) {
              const y = skin(bones, v, k, 4) + y1
              if (y < -3.5 || y > -1.6) continue
              const dx = skin(bones, v, k, 0) + x1,
                dz = skin(bones, v, k, 8) + z1
              const across = Math.abs(dx * c + dz * s),
                aft = dz * c - dx * s
              const body = cabin
                ? Math.max(-3.06 - y, Math.abs(aft) - 1.11)
                : Math.max(-3.49 - y, -0.04 - aft, aft - rear)
              gap = Math.min(gap, Math.max(across - width, body))
            }
            assert(gap > 0, label + ' meets seat ' + j / HANGER + ' at ' + i + ', ' + gap + 'm')
            moving = Math.min(moving, gap)
            vertices += range.length
          }
        }
      }
      if (input === 3) {
        assert(!seated && g.hud.speed < 0.01, label + ' moved with the brake on')
        starts++
        continue
      }
      assert(off > 0, label + ' missed the lift')
      if (wait > hz * l.every) braked++
      trips++
    }
  }
}
console.log({
  trips,
  braked,
  starts,
  frames,
  vertices,
  seatMm: Math.floor(moving * 1000),
  aisleMm: Math.floor(aisle * 1000),
})
assert(trips === 116 && braked === 29 && starts === 29 && frames > 1000 && Number.isFinite(aisle + moving))
