// Two fixed grid cells chosen by their shape. No GPS positions or live input.
import { M, PRACTICE, TRAINING, RESORT, type Game } from '../src/engine/module'
import { heightAt, type Resort } from '../src/engine/resort'
import type { Scenery } from '../src/engine/scenery'
import type { Recorder } from '../src/engine/recording'

const sites = {
  rusutsu: { i: 331, j: 289, side: -1, crest: -3 },
  hirafu: { i: 611, j: 419, side: 1, crest: 1 },
}

export function profile(name: keyof typeof sites, r: Resort) {
  const { i, j, side, crest } = sites[name],
    x = r.x0 + i * r.step,
    z = r.z0 + j * r.step
  const dx = heightAt(r, x + 5, z) - heightAt(r, x - 5, z),
    dz = heightAt(r, x, z + 5) - heightAt(r, x, z - 5)
  const dir = Math.atan2(-dx, dz),
    s = Math.sin(dir),
    c = Math.cos(dir)
  const at = (d: number, u = 0) => heightAt(r, x + s * d + c * u * side, z - c * d + s * u * side)
  const trunks: [number, number][] = []
  for (let k = 0; k < r.trees.x.length; k++) {
    const a = r.trees.x[k] - x,
      b = r.trees.z[k] - z
    if (Math.abs(a) < 50 && Math.abs(b) < 50) trunks.push([a, b])
  }
  return { x, z, dir, side, crest, s, c, at, trunks }
}

/** Follow a raised cosine across the slope. Look 7.5 m ahead and steer
 * through the same rounded controls as the player. A late line hits a tree. */
export function crossBank(
  g: Game,
  scene: Scenery,
  tape: Recorder,
  site: ReturnType<typeof profile>,
  width: number,
  aspect = 0.46,
  see?: (d: number) => void,
  hz = 60,
) {
  const { x, z, dir, side, crest, s, c, at, trunks } = site
  const path = (d: number) => (width * (1 + Math.cos(Math.PI * Math.min(1, Math.abs((d - crest) / 24))))) / 2
  let d = -37,
    u = 0,
    bearing = 0,
    above = 0,
    height = -Infinity,
    entry = 0,
    air = 0,
    climb = 0,
    turn = 0,
    exit = Infinity,
    clear = Infinity
  const moves: number[][] = []
  g.startHill(x + s * d, z - c * d, dir)
  g.start(1, PRACTICE + RESORT + TRAINING)
  g.fillHill()
  scene.reset()
  tape.reset()
  for (let i = 0; i < 14 * hz && d <= 32; i++) {
    const error = Math.atan2(path(d + 7.5) - u, 7.5) * side - bearing
    const steer = Math.min(0.72, Math.max(-0.72, 2.1 * Math.atan2(Math.sin(error), Math.cos(error))))
    const wood = scene.nearby(x + s * d + c * side * u, z - c * d + s * side * u)
    g.fillHill()
    if (wood) g.plantHill(wood)
    g.frame(1 / hz, steer, 0, 0, aspect, 300, 1, tape.at)
    const h = g.hud,
      m = g.motion(),
      dt = g.e.jp_record_dt(tape.at)
    moves.push([g.e.jp_record_steer(tape.at), 0, 0, dt])
    if (h.score !== 0 || h.flock !== 0) throw Error('A resort awarded points or birds')
    d = (h.x - x) * s - (h.z - z) * c
    u = ((h.x - x) * c + (h.z - z) * s) * side
    bearing = h.dir - dir
    for (const [a, b] of trunks) clear = Math.min(clear, Math.hypot(a - (h.x - x), b - (h.z - z)))
    if (h.air > 0) air += dt
    if (h.tumble > 0 || h.skids > 0) break
    if (d >= -11 && d < 14) {
      if (!entry) entry = m[M.speed]
      const rise = at(d, u) - at(d, 0)
      height = Math.max(height, rise)
      if (rise > 0.25) {
        above += dt
        if (m[M.vy] > 0) climb += dt
      }
    }
    if (d > 11 && !turn) turn = Math.atan2(side * (m[M.vx] * c + m[M.vz] * s), m[M.vx] * s - m[M.vz] * c)
    if (d >= 25 && exit === Infinity) exit = u
    see?.(d)
  }
  return { height, entry, above, climb, turn, exit, air, clear, reached: d >= 32, down: g.hud.tumble > 0, moves }
}
