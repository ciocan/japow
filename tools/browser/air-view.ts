// Record an approach once. Compare both cameras on exactly these moves.
import assert from 'node:assert/strict'
import { loadGame, start, clamp } from '../../tests/ride'
import { M, U, JUMP, SPIN_LEFT, GRAB, RIGHT_FOOT, RUN, TRAINING, RIDING } from '../../src/engine/module'
const hz = 120
const g = await loadGame()
type Line = {
  name: 'indy' | 'melon' | 'japan'
  seed: number
  mode: number
  foot: number
  marks: { air: number; grip: number; begin: number; release: number; land: number }
  moves: number[][]
}
type View = { origin: number[]; view: Float32Array; eye: number[]; f: number[]; velocity: number[] | null }
function record() {
  const rows: Line[] = []
  for (const seed of [3359, 1637, 8811, 307, 9901, 2445, 713, 2881, 105, 5799])
    for (const name of ['indy', 'melon', 'japan'] as const)
      for (const foot of [0, RIGHT_FOOT]) {
        const moves = [],
          mode = RUN + TRAINING + RIDING + foot
        start(g, seed, mode)
        let startAir = 0,
          begin = 0,
          land = 0,
          holding = 0,
          release = 0
        for (let i = 0; i < 16800; i++) {
          const h = g.hud
          const steer = i === 0 || h.air ? 0 : clamp(g.aim(13, true) * 3.2)
          const hold = h.metres > 131 && h.air > 0.15 && h.air < 1.1
          const flags =
            (name === 'melon' && i === 240 ? JUMP | SPIN_LEFT : 0) |
            (name === 'japan' && hold && h.air > 0.21 ? GRAB : 0)
          moves.push([steer, hold ? 1 : 0, flags])
          g.prepare()
          g.frame(1 / hz, steer, hold ? 1 : 0, flags, 1.8, 330, 1)
          if (g.hud.mode !== RIDING || g.hud.tumble) throw Error('lost ' + seed + ' ' + name)
          if (h.metres <= 131) continue
          if (land) {
            if (i > land + 32) break
            continue
          }
          if (!g.hud.air) {
            if (holding) land = i
            else startAir = 0
            continue
          }
          if (!startAir) startAir = i
          const m = g.motion(),
            kind = m[M.grip_kind],
            grip = m[M.held]
          if (grip <= 0 || grip <= holding) continue
          if (kind !== { indy: 1, melon: 4, japan: 5 }[name])
            throw Error('wrong grip ' + name + ' ' + seed + ' ' + i + ' ' + kind)
          if (!begin) begin = i
          holding = grip
          release = i
        }
        if (!land || holding < 0.18 || !begin) throw Error('missing ' + seed + ' ' + name)
        rows.push({
          name,
          seed,
          mode,
          foot,
          marks: { air: startAir, grip: Math.round((begin + release) * 0.5), begin, release, land },
          moves,
        })
      }
  return rows
}
// Supply a prior set on the command line to compare two builds.
const folder = Bun.argv[2] ?? 'tools/shots'
const captures: Line[] = Bun.argv[3] ? await Bun.file(Bun.argv[3]).json() : record()
if (!Bun.argv[3]) await Bun.write(folder + '/air-lines.json', JSON.stringify(captures))
assert.equal(captures.length, 60)
const sub = (p: number[], q: number[], k = 1) => p.map((x, i) => (x - q[i]) * k)
const rows = []
for (const aspect of [390 / 844, 844 / 390, 1440 / 900])
  for (const { name, mode, moves, seed, marks, foot } of captures) {
    start(g, seed, mode)
    let margin = 1,
      kick = 0,
      turn = 0,
      board = 1,
      held = 0,
      roll = 0
    const shots: View[] = []
    const u = g.uni
    const joint = (bone: number, x: number, y: number, z: number) =>
      [0, 4, 8].map((row) => {
        const a = U.rider + bone * 12 + row
        return u[a + 3] + x * u[a] + y * u[a + 1] + z * u[a + 2]
      })
    const project = ({ view, origin }: View, at: number[]) => {
      const a = sub(at, origin)
      const z = (j: number) => a.reduce((s, x, k) => s + x * view[j + 4 * k], view[j + 12])
      if (z(3) < 0.2) throw Error('point behind')
      return (1 - Math.max(Math.abs(z(0)), Math.abs(z(1))) / z(3)) * 0.5
    }
    let prior: View | undefined
    for (const [i, [steer, hold, mask]] of moves.entries()) {
      g.prepare()
      g.frame(1 / hz, steer, hold, mask, aspect, 330, 1)
      if (i < marks.air - 18) continue
      const m = g.motion(),
        view = u.slice(U.view, U.view + 16)
      const origin = [0, 1, 2].map((k) => u[U.org + k]),
        world = (a: number[]) => a.map((x, k) => x + origin[k])
      const eye = world([...u.slice(U.eye, U.eye + 3)])
      const f = [view[3], view[7], view[11]]
      const velocity: number[] | null = prior ? sub(eye, prior.eye, hz) : null
      if (velocity && prior?.velocity) kick = Math.max(kick, Math.hypot(...sub(velocity, prior.velocity, hz)))
      if (prior) turn = Math.max(turn, (Math.asin(0.5 * Math.hypot(...sub(f, prior.f))) * 2 * hz * 180) / Math.PI)
      const ang = Math.atan2(
        -view[4] / Math.hypot(view[0], view[4], view[8]),
        view[5] / Math.hypot(view[1], view[5], view[9]),
      )
      roll = Math.max(roll, (Math.abs(ang) * 180) / Math.PI)
      const info: View = { origin, view, eye, f, velocity }
      prior = info
      // Include the free wrist. On a Japan it can go above the helmet.
      for (const p of [
        joint(17, 0.78, 0.05, 0),
        joint(18, -0.78, 0.05, 0),
        joint(2, 0, 1.66, 0),
        joint(4, 0.532, 0.974, 0.178),
        joint(6, -0.532, 0.974, 0.178),
      ])
        board = Math.min(board, project(info, world(p)))
      if (i >= marks.begin && i <= marks.release) {
        if (!g.hud.air || m[M.held] <= held) throw Error('missing grab ' + name + seed)
        held = m[M.held]
        shots.push(info)
      }
      if (i === marks.land) {
        if (g.hud.air || g.hud.tumble) throw Error('lost landing')
        // Project the point we actually reached into every frame of contact.
        const target = world(joint(16, 0, 0, 0))
        for (const frame of shots) margin = Math.min(margin, project(frame, target))
      }
    }
    const row = { name, seed, foot, aspect, margin, kick, turn, roll, board, held, frames: shots.length }
    rows.push(row)
  }
await Bun.write(folder + '/air-view.json', JSON.stringify(rows, null, 2))
console.log(
  rows.length,
  'jumps',
  rows.reduce((n, r) => n + r.frames, 0),
  'held frames',
)
for (const x of rows) {
  const tag = [x.seed, x.name, x.foot, x.aspect].join(' ')
  assert(x.margin > 0.08 && x.board > 0.04, tag + ' edge of frame')
  assert(x.held > 0.18 && x.frames > 20, tag + ' lost grip')
  assert(x.kick < 75 && x.turn < 60 && x.roll < 8, tag + ' camera kick')
}
