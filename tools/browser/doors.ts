// Walk through a moving door, sit with the board upright and walk
// out again. Test every vertex in the drawing, including
// the bindings. A point at the rider's feet can miss the whole door.
import assert from 'node:assert/strict'
import { U, RIDER_BONES, RIDER_FLOATS } from '../../src/engine/module'
import { CABIN, lineup } from '../../src/engine/resort'
import { travel } from '../../src/engine/lift'
import { chairs, mountain, rusutsu } from '../../tests/hill'

const b = new Float32Array(RIDER_BONES * 12)
const board = 16 * 12
function skin(v: Float32Array, j: number, row: number) {
  const x = v[j],
    y = v[j + 1],
    z = v[j + 2]
  const i = 12 * v[j + 10] + row,
    k = 12 * v[j + 11] + row,
    l = 12 * v[j + 12] + row
  const a = v[j + 13],
    w = v[j + 14]
  return (
    a * (x * b[i] + y * b[i + 1] + z * b[i + 2] + b[i + 3]) +
    w * (x * b[k] + y * b[k + 1] + z * b[k + 2] + b[k + 3]) +
    (1 - a - w) * (x * b[l] + y * b[l + 1] + z * b[l + 2] + b[l + 3])
  )
}
const mm = (d: number) => Math.round(1000 * d)
const hills = [rusutsu, await mountain('hirafu')]
for (const hz of [30, 60, 120]) {
  let cabins = 0,
    frames = 0
  for (const { resort, made, ride: g } of hills) {
    assert(made)
    const model = g.body(2),
      { v, ix } = model
    const { first, count } = travel(model)[2]
    const used = Array.from(new Set(ix.slice(first / 2, first / 2 + count))).map((i) => i * RIDER_FLOATS)
    for (const [id, l] of resort.lifts.entries()) {
      if (l.seat !== CABIN) continue
      const p = lineup(
        resort,
        resort.names.find((p) => p.lift && p.text === l.name)!,
      )
      g.startHill(p.x, p.z, p.dir)
      // Reach the queue too late for the first seat.
      g.setLifts(1000 * (12 / l.creep - 1.23), true)
      const { line, gauge } = l,
        dir = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!),
        c = Math.cos(dir),
        s = Math.sin(dir)
      const w = l.look.cabin === 'black' ? 1.1 : l.look.cabin === 'white' ? 1 : 0.92
      const bow = l.look.cabin === 'black' ? 0.205 : l.look.cabin === 'white' ? 0.147 : 0.16
      let seated = 0,
        off = 0,
        entry = 0,
        exit = 0,
        shut = 0
      let opening = Infinity,
        gap = Infinity,
        top = 0,
        low = Infinity
      let folded = 0,
        knock = 0,
        behind = 0,
        miss = 0
      for (let i = 0; i < hz * 68; i++) {
        if (seated === hz * 9) g.skipLift()
        g.fillHill()
        g.frame(1 / hz, 0, 0, 0, 390 / 844, 300, 1)
        const h = g.hud
        if (h.chair >= 0) seated++
        else if (seated > 0) off++
        if (!seated && i / hz < l.every + 1.23 - 2.0) continue
        if (off > hz * 2.35) break
        const list = chairs(g, id, g.uni[U.misc + 3], h.chair)
        const a =
          list.find((a) => a.own) ??
          list.find((a) => Math.abs((a.x - h.x) * s - (a.z - h.z) * c) < 2 && Math.cos(a.dir - dir) > 0.9)
        if (!a) continue
        if (h.chair >= 0 && a.angle === 0) shut++
        if (seated > 3 * hz && !off && (a.angle === 0 || seated < 9 * hz)) continue
        const out = (seated > hz * 9 ? l.door : 0) || Math.sign(gauge)
        b.set(g.uni.subarray(U.rider, U.rider + b.length))
        if (g.onBench(b) !== 2) continue
        const tx = g.uni[U.org] - a.x,
          ty = g.uni[U.org + 1] - a.y,
          tz = g.uni[U.org + 2] - a.z
        let beside = false,
          palm = false,
          thumb = false
        const inside = seated > 0 && !off
        for (const j of used) {
          const x = skin(v, j, 0),
            y = skin(v, j, 4),
            z = skin(v, j, 8)
          const dx = x + tx,
            dz = z + tz
          const across = dx * c + dz * s,
            up = y + ty,
            along = Math.abs(dz * c - dx * s)
          const round = (up + 2.113) / 1.146
          const wall = w * (1 - bow * round * round)
          const part = v[j + 6]
          const height = up + 3.02
          // The glass slides 111 mm away from the sill. The bottom
          // of the ski basket sticks out farther than the glass.
          if (across * out >= wall - 0.025 && across * out <= wall + 0.292) {
            beside = true
            gap = Math.min(gap, 0.532 - along)
            opening = Math.min(opening, a.angle * out)
            top = Math.max(top, height)
          }
          if (part === 5 || part === 7) {
            if (!inside) continue
            low = Math.min(low, height)
            if ((height > 0.38 && height < 0.45 && along > 0.454) || (height > 0.33 && height < 0.38 && along > 0.474))
              knock++
            if (height > 0.45 && height < 0.65 && along > 0.815) behind++
          } else {
            // In the frame of the upright board a finger curls around
            // the edge while the thumb stays on the base.
            const ex = x - b[board + 3],
              ey = y - b[board + 7],
              ez = z - b[board + 11]
            const base = ex * b[board + 1] + ey * b[board + 5] + ez * b[board + 9]
            if (Math.abs(base) > 0.09) continue
            const tip = ex * b[board] + ey * b[board + 4] + ez * b[board + 8]
            const side = ex * b[board + 2] + ey * b[board + 6] + ez * b[board + 10]
            if (part === 3) {
              if (tip > 0 && tip < 0.168 && side > 0.09 && side < 0.145) {
                if (base > 0.008) palm = true
                if (base < -0.008) thumb = true
              }
            } else if (
              (Math.abs(tip) < 0.78 && Math.abs(base) < 0.014 && Math.abs(side) < 0.132) ||
              (Math.abs(Math.abs(tip) - 0.26) < 0.1 && base < 0.082 && base > 0.011 && Math.abs(side) < 0.116)
            )
              folded++
          }
        }
        if (!thumb || !palm) miss++
        if (beside) {
          if (off > 0) exit++
          else if (!seated) entry++
        }
        frames++
      }
      cabins++
      const route = l.name + ' at ' + hz + ' Hz'
      console.log(
        `${route}, ${entry} in and ${exit} out, ${mm(gap)} mm at the door, ${mm(top)} mm high, ${mm(low)} mm above the floor`,
      )
      assert(entry > 0 && exit > 0 && shut > hz, route + ' missed a door or travelled with the door open')
      assert(gap > 0.015 && top < 1.867 && opening > 0.999, route + ' clipped the frame or a moving door')
      assert(low > -0.003 && low < 0.015, route + ' did not rest the tail on the floor')
      assert(knock === 0 && behind === 0, route + ' put the board through a bench')
      assert(folded === 0, route + ' put the rider through the board or a binding')
      assert(miss === 0, route + ' lost the grip')
    }
  }
  assert(cabins === 7)
  console.log(hz + ' Hz, ' + cabins + ' rides, ' + frames + ' frames')
}
