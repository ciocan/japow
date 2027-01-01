// Compare the velocity and the board on the same patch of snow.
// Reconstruct the joints from their rest positions in the game mesh.
import { expect, test } from 'bun:test'
import { GRAB, JUMP, SPIN_LEFT, M, U, D, PRACTICE, TRAINING, RUN, RIGHT_FOOT } from '../src/engine/module'
import { loadGame, start } from './ride'
const g = await loadGame()
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const base = PRACTICE + TRAINING + RUN
function stop(side: number, mode: number, switched: boolean) {
  const onset = 154,
    n = 300,
    hz = 60
  start(g, 4242, mode)
  const rows = []
  const seen = new Set<number>()
  let plume = new Map<number, number[]>()
  for (let i = 0; i < onset + n; i++) {
    const t = (i - onset) / hz
    const stop = t >= 0 && t < 4.2
    g.prepare()
    g.frame(
      1 / hz,
      stop && t < 0.14 ? side : 0,
      stop ? 2 : 0,
      stop ? GRAB : switched && i === Math.round(1.2 * hz) ? JUMP | SPIN_LEFT : 0,
      1.8,
      320,
      1,
    )
    if (i < onset - 1) continue
    const h = g.hud,
      m = g.motion()
    const b = U.rider + 16 * 12
    const norm = [m[M.nx], m[M.ny], m[M.nz]]
    const speed = m[M.speed]
    const axis = (j: number) => [g.uni[b + j], g.uni[b + j + 4], g.uni[b + j + 8]]
    const above = (a: number[]) => dot(norm, a)
    const relative = (x: number, y: number, z: number) => [x - m[M.deck_x], y - m[M.deck_y], z - m[M.deck_z]]
    const toe = axis(2),
      nose = axis(0)
    const v = [m[M.vx], m[M.vy], m[M.vz]]
    const up = axis(1)
    const edge = -Math.atan2(above(toe), above(up))
    const high = above(relative(m[M.x], m[M.terrain], m[M.z]))
    const mass = relative(m[M.com_x], m[M.com_y], m[M.com_z])
    const joint = (i: number, px: number, py: number, pz: number) =>
      [0, 4, 8].map((row) => {
        const j = U.rider + 12 * i + row
        return g.uni[j] * px + g.uni[j + 1] * py + g.uni[j + 2] * pz + g.uni[j + 3] - g.uni[b + row + 3]
      })
    const hips = joint(0, 0, 0.893, 0),
      face = joint(2, 0, 1.55, -0.01)
    const knees = [joint(8, 0.2419, 0.4842, 0.1571), joint(10, -0.2419, 0.4842, 0.1571)]
    const offset = (p: number[]) => dot(p, toe) * Math.cos(edge) + dot(p, up) * Math.sin(edge)
    const flat = dot(v, toe) * Math.cos(edge) + dot(v, up) * Math.sin(edge)
    // Sample a fan twice in world space. A moving camera can
    // reverse the direction of the shutter vector on the screen.
    const next = new Map<number, number[]>()
    let fresh = 0,
      carried = 0,
      outside = 0,
      width = 0
    for (let j = 0; j < g.draws[D.puffs] * 12; j += 12) {
      const puff = g.puffs
      if (puff[j + 6] !== 3) continue
      const id = puff[j + 5]
      const p = [0, 1, 2].map((k) => puff[j + k] + g.uni[U.org + k])
      const old = plume.get(id)
      if (old) {
        const step = p.map((q, k) => q - old[k])
        const speed = (dot(step, toe) * Math.cos(edge) + dot(step, up) * Math.sin(edge)) * hz
        if (speed * flat < 0) outside++
        carried++
      }
      if (!seen.has(id)) {
        seen.add(id)
        if (t >= 0.38 && t < 1.12) {
          fresh++
          width = Math.max(width, Math.abs(dot(relative(p[0], p[1], p[2]), nose)))
          next.set(id, p)
        }
      }
    }
    plume = next
    const axisZ = (i: number) => [2, 6, 10].map((k) => g.uni[U.rider + i * 12 + k])
    const eyes = axisZ(2)
    const neck = Math.acos(Math.min(1, dot(eyes, axisZ(1))))
    rows.push({
      t,
      eyes,
      neck,
      view: offset(eyes),
      fresh,
      outside,
      width,
      carried,
      x: m[M.x],
      z: m[M.z],
      speed,
      edge,
      flat,
      knee: 0.5 * (offset(knees[0]) + offset(knees[1])),
      brake: m[M.brake],
      push: m[M.normal],
      front: m[M.boot_front],
      rear: m[M.boot_rear],
      air: h.air,
      fall: h.tumble,
      high,
      pitch: above(nose),
      seat: offset(hips),
      head: offset(face),
      load: offset(mass),
      low: above(hips),
    })
  }
  return rows
}

for (const first of [0, RIGHT_FOOT])
  for (const switched of [false, true])
    for (const side of [-0.32, 0.32]) {
      const name = (first ? 'right foot' : 'left foot') + (switched ? ' switch' : '') + (side > 0 ? ' right' : ' left')
      const run = stop(side, base + first, switched)
      test('sets the uphill edge before the stop, ' + name, () => {
        const moving = run.filter((r) => r.t >= 0.42 && r.t <= 1.05 && r.speed >= 5)
        expect(moving.length).toBeGreaterThan(20)
        const toe = side * (first ? -1 : 1) * (switched ? -1 : 1) > 0
        for (const r of moving) {
          expect(r.flat * (toe ? -1 : 1)).toBeGreaterThan(0.94 * r.speed)
          expect(-r.edge * Math.sign(r.flat)).toBeGreaterThan(0.3)
          expect(Math.abs(r.edge)).toBeLessThan(0.75)
          expect(Math.abs(r.pitch)).toBeLessThan(0.035)
          expect(Math.abs(r.front - r.rear)).toBeLessThan(0.001)
          expect(r.push).toBeGreaterThan(3)
          expect(r.air + r.fall).toBe(0)
          // Keep the seat uphill. On heels the back folds over the
          // knees. On toes the shins press into the tongues of both boots.
          expect(r.low).toBeLessThan(0.715)
          expect(r.seat * (toe ? 1 : -1)).toBeGreaterThan(0.095)
          expect(r.load * (toe ? 1 : -1)).toBeGreaterThan(0.068)
          if (toe) expect(r.knee).toBeGreaterThan(0.248)
          else expect(r.head - r.seat).toBeGreaterThan(0.046)
        }
      })
      test('look along the toe slide and down the hill on heels, ' + name, () => {
        const toe = side * (first ? -1 : 1) * (switched ? -1 : 1) > 0
        let sweep = 0
        for (let i = 1; i < run.length; i++) {
          const a = run[i - 1].eyes,
            r = run[i]
          sweep = Math.max(sweep, Math.acos(Math.min(1, dot(a, r.eyes))))
          if (r.t < 0.65 || r.t > 4.18) continue
          expect(r.neck).toBeLessThan(1.02)
          expect(r.view).toBeGreaterThan(toe ? 0.3 : 0.8)
          if (toe) {
            expect(r.view).toBeLessThan(0.95)
            expect(r.eyes[1]).toBeGreaterThan(-0.25)
          }
        }
        expect(sweep).toBeLessThan(0.18)
      })
      test('the board rests on the uphill edge, ' + name, () => {
        const still = run.filter((r) => r.t >= 3.3 && r.t < 4)
        const toe = side * (first ? -1 : 1) * (switched ? -1 : 1) > 0
        for (const r of still) {
          expect(r.edge * (toe ? 1 : -1)).toBeGreaterThan(0.046)
          expect(Math.abs(r.edge)).toBeLessThan(0.17)
          expect(Math.abs(r.high)).toBeLessThan(0.0125)
          expect(r.fresh).toBe(0)
        }
      })
      test('a stop throws snow along the whole edge, ' + name, () => {
        const found = run.reduce((n, r) => n + r.fresh, 0)
        expect(found).toBeGreaterThan(12)
        expect(run.reduce((n, r) => n + r.carried, 0)).toBeGreaterThan(0.85 * found)
        expect(run.reduce((n, r) => n + r.outside, 0)).toBe(0)
        expect(Math.max(...run.map((r) => r.width))).toBeGreaterThan(0.46)
      })
      test('a stop takes work from the slide, ' + name, () => {
        const first = run[0],
          end = run.find((r) => r.t >= 4)!
        // The straight part of the approach should not pay for a slide.
        expect(run[5].brake - first.brake).toBeLessThan(0.45)
        expect(run[30].brake - first.brake).toBeGreaterThan(19)
        expect(end.brake - first.brake).toBeGreaterThan(0.38 * first.speed ** 2)
        expect(Math.hypot(end.x - first.x, end.z - first.z)).toBeLessThan(17)
        expect(end.speed).toBeLessThan(0.15)
        expect(end.brake - run[208].brake).toBeLessThan(0.003)
        expect(run.at(-1)!.speed).toBeGreaterThan(0.9)
      })
    }
