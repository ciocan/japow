// Try a complete swing over the helmet. Check the moving edge
// while sitting, riding under the screen and getting off again.
import assert from 'node:assert/strict'
import { U, RIDER_BONES, RIDER_FLOATS } from '../../src/engine/module'
import { CABIN, lineup } from '../../src/engine/resort'
import { travel } from '../../src/engine/lift'
import { Workspace } from '../../src/engine/resort-module'
import { chairs, mountain, rusutsu } from '../../tests/hill'
import { skin } from './skin'

const work = new Workspace()
const bones = new Float32Array(RIDER_BONES * 12)
let frames = 0,
  probes = 0,
  trips = 0,
  lowest = Infinity
for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  assert(made)
  const model = g.body(2),
    { v, ix } = model
  const indices = travel(model).map(({ first, count }) =>
    Array.from(new Set(ix.slice(first / 2, first / 2 + count))).map((i) => i * RIDER_FLOATS),
  )
  for (const [id, l] of resort.lifts.entries()) {
    if (l.seat === CABIN || l.look.hood === 'none') continue
    const width = work.e.jp_width(l.seat)
    const start = lineup(
      resort,
      resort.names.find((p) => p.lift && p.text === l.name)!,
    )
    const { line } = l,
      d = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!),
      c = Math.cos(d),
      s = Math.sin(d)
    for (const hz of [30, 60, 120]) {
      g.startHill(start.x, start.z, start.dir)
      g.setLifts(1000 * (12 / l.creep - 1.23), true)
      let seated = 0,
        off = 0,
        closing = 0,
        lifting = 0,
        checked = 0,
        gap = Infinity,
        label = ''
      let last = 1.22
      let atRest = 0,
        under = 0,
        open = 0
      for (let i = 0; i < 60 * hz; i++) {
        if (seated === hz * 12) g.skipLift()
        g.fillHill()
        g.frame(1 / hz, 0, 0, 0, 390 / 844, 300, 1)
        const h = g.hud
        if (h.chair >= 0) seated++
        else if (seated && ++off > hz * 3) break
        if (!g.onFoot && !seated) continue
        const list = chairs(g, id, g.uni[U.misc + 3], h.chair)
        const seat =
          list.find((a) => a.own) ??
          list.find(
            (a) =>
              Math.abs((a.x - h.u) * s - (a.z + h.world) * c) < 1.76 &&
              Math.abs((a.x - h.u) * c + (a.z + h.world) * s) < 0.72 &&
              Math.cos(a.dir - d) > 0.9,
          )
        if (!seat) continue
        if (seat.own) {
          if (seat.angle < last - 0.0001) closing++
          else if (seat.angle > last + 0.0001) lifting++
          if (seat.angle < 0.0001) atRest++
          if (seat.angle > 1.2199) open++
          last = seat.angle
        }
        const angle = seat.angle * (1.565 / 1.22)
        const z0 = Math.cos(angle - 0.135),
          y0 = Math.sin(angle - 0.135)
        const z1 = Math.cos(angle + 1.57),
          y1 = Math.sin(angle + 1.57)
        const x = g.uni[U.org] - seat.x,
          y = g.uni[U.org + 1] - seat.y + 2.84,
          z = g.uni[U.org + 2] - seat.z
        bones.set(g.uni.subarray(U.rider, U.rider + bones.length))
        const range = indices[g.onBench(bones)]
        for (let j = 0; j < range.length; j++) {
          const k = range[j],
            up = skin(bones, v, k, 4) + y
          if (up < -0.3) continue
          const dx = skin(bones, v, k, 0) + x,
            dz = skin(bones, v, k, 8) + z
          const u = Math.abs(dx * c + dz * s),
            front = 0.184 - (dz * c - dx * s)
          const r2 = up * up + front * front
          // The middle of the pane has a shallow bow. Neither elbow
          // should reach the tighter bends at its two outer corners.
          if (u > 0.92 * (width + 0.132)) throw Error(l.name + ' at frame ' + i + ' across ' + u)
          if (r2 < 0.39) continue
          under++
          const r = Math.sqrt(r2)
          // Round the screen inward for the chords of the glass mesh.
          const bow = 0.027 * (u / (width + 0.132)) ** 2 + 0.0016
          // Front visor and rubber lip. Inside the swept angle
          // keep the whole body on the inside of the curved window.
          const lower = up * z0 - front * y0,
            upper = up * z1 - front * y1
          const radius = 0.965 - bow
          const ahead = lower >= 0 && upper <= 0 ? radius - r - 0.004 : 100
          const lipDistance = (front - radius * z0) ** 2 + (up - radius * y0) ** 2
          const lip = lipDistance < 0.16 ? Math.sqrt(lipDistance) - 0.016 : 100
          const aft = front < 0.021 * r && up > 0.065 * r ? 0.841 - bow - r - 0.004 : 100
          const min = Math.min(ahead, lip, aft)
          if (min < gap) {
            gap = min
            label = [i, seated, off, v[k + 6], u, up, front, angle, ahead, lip, aft].map((n) => n.toFixed(3)).join(' ')
          }
        }
        checked++
        probes += range.length
      }
      assert(under > 0 && off > hz * 3 && open > hz && atRest > hz, l.name + ' missed a stop')
      assert(closing > hz * 1.35 && lifting > hz * 1.35, l.name + ' missed half the swing')
      assert(gap > 0.02 && Number.isFinite(gap), l.name + ' ' + hz + ' ' + gap + ' ' + label)
      trips++
      frames += checked
      lowest = Math.min(lowest, gap)
      console.log(l.name, hz + ' Hz', checked + ' frames', Math.round(gap * 1000) + ' mm')
    }
  }
}
assert(trips >= 27)
console.log({ trips, frames, probes, lowest })
