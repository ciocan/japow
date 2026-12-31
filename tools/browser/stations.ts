// Try the four walls, the staff hut, a jump and a fast diagonal.
// Follow the whole rider. A centre point can stop on the right
// side while the hands go through the wall in a fall.
import assert from 'node:assert/strict'
import { GRAB, JUMP, U, RIDER_BONES, RIDER_FLOATS } from '../../src/engine/module'
import { travel } from '../../src/engine/lift'
import { heightAt, lineup, platform } from '../../src/engine/resort'
import { liftAxes, mountain, rusutsu } from '../../tests/hill'
import { skin } from './skin'

const bones = new Float32Array(RIDER_BONES * 12)
const mm = (d: number) => Math.round(1000 * d)
let trials = 0,
  contacts = 0,
  air = 0,
  hard = 0,
  diagonal = 0,
  fastest = 0
let checks = 0,
  clearance = Infinity,
  point = Infinity,
  passages = 0,
  read = 0,
  readerGap = Infinity
let exits = 0,
  held = 0,
  excess = 0
for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  assert(made)
  const model = g.body(2),
    { v, ix } = model
  const used = travel(model).map(({ first, count }) =>
    Array.from(new Set(ix.slice(first / 2, first / 2 + count))).map((i) => i * RIDER_FLOATS),
  )
  for (const [id, l] of resort.lifts.entries()) {
    for (const [k, s] of l.sheds.entries()) {
      // The connecting gondola uses the building of another lift.
      if (s.kind === 'none') continue
      const { at, local } = liftAxes(l, k),
        p = platform(l, k)
      const {
          left,
          right,
          rear,
          front,
          hut: [staff, along],
        } = p,
        mid = (front + rear) / 2
      const edge = (x: number, z: number) => Math.max(left - x, x - right, rear - z, z - front)
      const distance = (a: number, b: number) => {
        const room = edge(a, b)
        return staff ? Math.min(room, Math.max(Math.abs(a - staff) - 1.75, Math.abs(b - along) - 2.2)) : room
      }
      const cases = [
        at(left - 6, mid + 0.32 * (front - rear), Math.PI / 2),
        at(right + 5.4, mid + 0.29 * (front - rear), -Math.PI / 2),
        at(0, rear - 5.8, 0),
        at(-l.gauge / 2, front + 4.4, Math.PI),
        at(left - 29, mid - 6.15, Math.PI * 0.42),
        at(right + 29, mid - 6.15, -Math.PI * 0.42),
        at(3.55, front + 36, Math.PI + 0.09),
      ]
      if (staff) cases.push(at(staff + Math.sign(staff) * 6.5, along, (-Math.sign(staff) * Math.PI) / 2))
      for (const [i, start] of cases.entries()) {
        g.startHill(...start)
        const fast = i >= 4 && i < 7,
          hz = fast ? 30 : 60
        let jumped = false,
          prev = 0,
          closest = Infinity,
          speed = 0,
          up = false,
          body = Infinity
        for (let t = 0; t < hz * (fast ? 14 : 4.5); t++) {
          const jump = !jumped && i !== 2 && prev > 1 && prev < Math.max(1.75, g.hud.speed * 0.18 + 0.98)
          if (jump) jumped = true
          g.fillHill()
          g.frame(1 / hz, 0, 0, jump ? JUMP : 0, 1.8, 300, 1)
          const h = g.hud,
            [a, b] = local(h.u, -h.world)
          // One pass slides along the hut to the gate at East Quad.
          if (g.onFoot || h.chair >= 0) {
            assert(
              !k && !p.gate && Math.abs(a - p.readers[0]) < 1.05 && b < rear && b >= rear - 3 && h.speed <= 4,
              l.name + ' joined away from the gate',
            )
            break
          }
          prev = distance(a, b)
          closest = Math.min(closest, prev)
          if (prev < 2.1) {
            bones.set(g.uni.subarray(U.rider, U.rider + bones.length))
            const x = g.uni[U.org],
              z = g.uni[U.org + 2]
            for (const j of used[0]) {
              const [u, w] = local(x + skin(bones, v, j, 0), z + skin(bones, v, j, 8))
              body = Math.min(body, distance(u, w))
            }
            checks += used[0].length
          }
          if (prev < 1.6) {
            speed = Math.max(speed, h.speed)
            if (h.air > 0 && jumped) up = true
          }
          if (t > hz * 0.8 && prev > closest + 4) break
        }
        const label = l.name + ' end ' + k + ' run ' + i
        assert(closest >= 0.939 && Number.isFinite(closest), label + ' centre ' + mm(closest))
        assert(body > 0, label + ' mesh ' + mm(body))
        point = Math.min(point, closest)
        clearance = Math.min(clearance, body)
        if (closest < 0.965) {
          contacts++
          if (up) air++
          if (speed > 5) hard++
          if (fast) diagonal++
          fastest = Math.max(fastest, speed)
        }
        trials++
      }
    }

    // Come in a metre to either side as well as straight through.
    // Fit the carried board and both boots past the pass readers.
    const { at, local } = liftAxes(l, 0),
      p = platform(l, 0),
      side = Math.sign(l.gauge)
    const [aisle, row, spacing] = p.readers
    const readers = [-1, 1].map((s) => {
      const a = p.gate ? aisle : aisle + spacing * s
      const d = p.gate ? row + spacing * s : row
      const [x, z] = at(a, d, 0)
      return { a, d, y: heightAt(resort, x, z) }
    })
    for (const shift of [-1, 0, 1]) {
      const hz = shift < 0 ? 30 : shift > 0 ? 60 : 120
      const start = p.gate
        ? at(side * (p.reach + 2.35), p.gate + shift, (-side * Math.PI) / 2 + 0.24 * shift)
        : at(aisle + shift, p.rear - 2.45, -0.24 * shift)
      g.startHill(...start)
      g.setLifts(1000 * (12 / l.creep - 1.23), true)
      let passing = 0,
        gap = Infinity
      for (let t = 0; t < hz * 55; t++) {
        g.fillHill()
        g.frame(1 / hz, 0, 0, 0, 390 / 844, 300, 1)
        const h = g.hud
        if (h.chair >= 0) break
        const [u, w] = local(h.u, -h.world)
        const to = p.gate ? (aisle - u) * side : w - row
        if (Math.abs(to) > 1.65) continue
        if (to > -0.25 && to < 0.32) {
          passing++
          assert(g.onFoot && h.speed < 2.5, l.name + ' crossed strapped in or too fast')
        }
        bones.set(g.uni.subarray(U.rider, U.rider + bones.length))
        const range = used[g.onBench(bones)],
          x = g.uni[U.org],
          y = g.uni[U.org + 1],
          z = g.uni[U.org + 2]
        for (const j of range) {
          const [a, d] = local(x + skin(bones, v, j, 0), z + skin(bones, v, j, 8))
          const yy = y + skin(bones, v, j, 4)
          for (const r of readers) {
            const height = yy - r.y
            const width = Math.abs(p.gate ? d - r.d : a - r.a),
              depth = p.gate ? (r.a - a) * side : d - r.d
            const base = Math.max(Math.hypot(width, depth) - 0.105, height - 0.83)
            const plate = Math.max(width - 0.17, Math.abs(depth) - 0.195, height - 1.5, 0.815 - height)
            gap = Math.min(gap, base, plate)
          }
        }
        read += range.length
      }
      assert(
        passing > 0 && gap > 0 && g.hud.lift === id,
        l.name + ' approach ' + shift + ' at ' + hz + ' Hz, gap ' + mm(gap),
      )
      readerGap = Math.min(readerGap, gap)
      passages++
    }

    // Hold each turn against the ropes. Then wait a minute on the
    // ramp and release the brake. The exit must stay open throughout.
    const shed = l.sheds[1]
    const shared = shed.kind === 'none'
    const hall = shared
      ? resort.lifts.find(
          (o) =>
            o.sheds[0].kind === 'gable' &&
            Math.hypot(shed.x - o.sheds[0].x, shed.z - o.sheds[0].z) < o.sheds[0].long / 2,
        )!
      : l
    const top = liftAxes(hall, shared ? 0 : 1),
      q = platform(hall, shared ? 0 : 1)
    const start = lineup(
      resort,
      resort.names.find((p) => p.lift && p.text === l.name)!,
    )
    for (const input of [-1, 0, 1, 2]) {
      g.startHill(start.x, start.z, start.dir)
      g.setLifts(0, true)
      const hz = 30,
        label = l.name + ' exit ' + input
      let seated = 0,
        off = 0,
        through = false,
        prev: [number, number, number] | null = null
      for (let t = 0; t < hz * 140; t++) {
        if (seated === hz * 3) g.skipLift()
        const hold = input === 2 && off > hz && off < hz * 64
        const steer = off && off < 7 * hz && Math.abs(input) === 1 ? input : 0
        g.fillHill()
        g.frame(1 / hz, steer, hold ? 2 : 0, hold ? GRAB : 0, 1.8, 300, 1)
        const h = g.hud
        if (h.chair >= 0) {
          seated++
          continue
        }
        if (!seated) continue
        off++
        if (hold && off === hz * 59 && h.speed < 0.18) held++
        const [u, w] = top.local(h.u, -h.world)
        if (prev) {
          // A change in the width of the lane cannot snap the rider across it.
          const j = Math.hypot(h.u - prev[0], h.world - prev[1]) * hz - Math.max(prev[2], h.speed)
          assert(j < 1.5, label + ' moved ' + j + ' m/s faster than the board')
          excess = Math.max(excess, j)
        }
        prev = [h.u, h.world, h.speed]
        if (!shared && w > -0.8) assert(-u * side > 0.55, label + ' cut across the return line')
        const edge = Math.max(q.left - u, u - q.right, q.rear - w, w - q.front)
        if (edge < 0.935) continue
        const straight = !l.door && w < q.rear && Math.abs(u) < 4.87
        const open = l.door && -l.door * u >= (l.door < 0 ? q.right : -q.left) && Math.abs(w) < 5.71
        assert(shared ? u < q.left && Math.abs(w - 4.3) < 1.9 : straight || open, label + ' missed the door')
        through = true
        break
      }
      assert(through, label + ' stayed in the station')
      exits++
    }
  }
}
console.log({ trials, contacts, air, hard, diagonal, fastest, checks, centreMm: mm(point), meshMm: mm(clearance) })
console.log({ passages, read, readerMm: mm(readerGap), exits, held, excess })
assert(trials >= 421 && contacts >= 130 && air >= 65 && hard >= 25 && diagonal >= 22 && fastest >= 13)
assert(passages === 87 && exits === 116 && held === 29)
