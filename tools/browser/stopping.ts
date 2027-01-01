// Sample the same stop on the opening piste, in powder and on real snow.
import assert from 'node:assert/strict'
import { loadGame, start, clamp } from '../../tests/ride'
import { rusutsu, mountain } from '../../tests/hill'
import { type Game, E, M, U, GRAB, PRACTICE, TRAINING, RUN, RIGHT_FOOT } from '../../src/engine/module'
import { account } from '../../tests/deck'
import { heightAt } from '../../src/engine/resort'
const mode = PRACTICE + TRAINING + RUN
const free = await loadGame()
const step = (g: Game, hz: number, steer = 0, brake = false) => {
  if (g.map) g.fillHill()
  else g.prepare()
  g.frame(1 / hz, steer, brake ? 2 : 0, brake ? GRAB : 0, 1.8, 320, 1)
}
let checks = 0,
  slides = 0,
  drift = 0,
  feet = 0,
  cost = 0,
  worst = 0
const rows: {
  name: string
  hz: number
  side: number
  speed: number
  firm: number
  distance: number
  seconds: number
  peak: number
  staticRoll: number
  work: number
  restart: number
}[] = []
function stop(g: Game, hz: number, side: number, name: string) {
  const m = g.motion().slice()
  const old = g.hud
  let previous = account(m)
  const tag = name + ' ' + hz + ' ' + side
  assert(m[M.speed] > 5, tag + ' already stopped')
  const beginX = old.x,
    beginZ = old.z
  let peak = 0,
    dx = 0,
    dz = 0,
    w = 0,
    elapsed = 0,
    metres = 0,
    staticRoll = 0,
    last = 0,
    work = 0,
    after = 0
  for (let i = 0; i < 8.5 * hz; i++) {
    const t = i / hz
    step(g, hz, t < 0.13 ? side : 0, t < 7.5)
    const p = g.motion()
    const h = g.hud
    const c = U.rider + 16 * 12,
      u = g.uni
    const n = [p[M.nx], p[M.ny], p[M.nz]]
    const dot = (j: number) => n.reduce((a, x, k) => a + x * u[c + j + 4 * k], 0)
    const edge = -Math.atan2(dot(2), dot(1))
    const speed = p[M.speed]
    const cross = [p[M.vx], p[M.vy], p[M.vz]].reduce(
      (a, x, k) => a + x * (u[c + 2 + 4 * k] * Math.cos(edge) + u[c + 1 + 4 * k] * Math.sin(edge)),
      0,
    )
    if (t < 7.5) {
      checks++
      assert(
        h.tumble === 0 && h.air === 0 && !g.events.some(([e]) => e === E.butter || e === E.pop || e === E.trick),
        tag + ' lost contact',
      )
      const energy = account(p)
      worst = Math.max(worst, Math.abs(energy - previous))
      previous = energy
      if (t > 0.5 && speed > 3.9 && p[M.normal] > 1) {
        slides++
        assert(edge * cross <= 0, tag + ' wrong edge')
        feet = Math.max(feet, Math.abs(p[M.boot_front] - p[M.boot_rear]))
      }
      work = p[M.brake] - m[M.brake]
      peak = Math.max(peak, Math.abs(edge))
      if (!elapsed && speed < 0.17) {
        elapsed = t + 1 / hz
        metres = Math.hypot(h.x - beginX, h.z - beginZ)
      }
      if (i === 6 * hz) {
        dx = h.x
        dz = h.z
        w = p[M.brake]
      }
      if (i >= 6 * hz) {
        last = Math.max(last, speed)
        drift = Math.max(drift, Math.hypot(h.x - dx, h.z - dz))
        cost = Math.max(cost, p[M.brake] - w)
        staticRoll = Math.max(staticRoll, Math.abs(edge))
      }
    } else after = speed
  }
  assert(last < 0.01 && staticRoll > 0.03 && work > 10 && after > 1, tag + ' did not hold and release')
  assert(elapsed > 0 && metres > 1 && peak > 0.35, tag + ' missed the edge')
  rows.push({
    name,
    hz,
    side,
    speed: m[M.speed],
    firm: m[M.firm],
    distance: metres,
    seconds: elapsed,
    peak,
    staticRoll,
    work,
    restart: after,
  })
}
for (const seed of [4242, 125, 1337, 987, 256])
  for (const soft of [false, true])
    for (const hz of [30, 60, 120])
      for (const side of [-0.28, 0.28]) {
        start(free, seed, mode + (hz === 120 ? RIGHT_FOOT : 0))
        step(free, hz)
        for (let j = 0; j < hz * 80; j++) {
          const h = free.hud
          if (
            h.metres >= (soft ? 262 : 30) &&
            h.air === 0 &&
            h.tumble <= 0 &&
            h.speed > 9 &&
            free.motion()[M.normal] > 5
          )
            break
          step(free, hz, clamp(free.aim(h.speed * 0.75, false) * 2.6, -0.6, 0.6))
        }
        stop(free, hz, side, (soft ? 'soft' : 'firm') + seed)
      }
for (const [name, map] of [
  ['rusutsu', rusutsu],
  ['hirafu', await mountain('hirafu')],
] as const) {
  if (!map.made) throw Error('missing map')
  const r = map.resort,
    pts: { x: number; z: number; dir: number; deg: number }[] = []
  for (let j = 25; j < r.rows - 25; j += 5)
    for (let i = 25; i < r.cols - 25; i += 5) {
      if (r.groom[j * r.cols + i] < 200) continue
      const x = r.x0 + i * r.step,
        z = r.z0 + j * r.step
      const dx = heightAt(r, x + 5, z) - heightAt(r, x - 5, z),
        dz = heightAt(r, x, z + 5) - heightAt(r, x, z - 5)
      const dir = Math.atan2(-dx, dz),
        deg = (Math.atan(Math.hypot(dx, dz) / 10) * 180) / Math.PI
      if (deg < 12 || deg > 30) continue
      if (
        [5, 10, 15, 20, 25, 30, 35, 40].every(
          (t) =>
            r.groom[
              (j - Math.round((t * Math.cos(dir)) / r.step)) * r.cols + i + Math.round((t * Math.sin(dir)) / r.step)
            ] >= 200,
        )
      )
        pts.push({ x, z, dir, deg })
    }
  pts.sort((a, b) => a.deg - b.deg)
  for (let k = 0; k < 8; k++)
    for (const side of [-0.32, 0.32]) {
      const { x, z, dir } = pts[Math.floor(((k + 0.5) * pts.length) / 8)]
      map.put(x, z, dir)
      const hz = [30, 60, 120][k % 3]
      for (let i = 0; i < 3.6 * hz; i++) step(map.ride, hz)
      stop(map.ride, hz, side, name + k)
    }
}
console.log(JSON.stringify({ cases: rows.length, checks, slides, feet, drift, cost, worst }))
assert.equal(rows.length, 92)
assert(drift < 0.001 && cost < 0.001, 'static friction did work')
assert(feet < 0.001, 'uneven pressure')
assert(worst < 0.02, 'unaccounted work')
await Bun.write('tools/shots/stopping.json', JSON.stringify(rows, null, 2))
