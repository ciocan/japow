// Input recordings for local practice. Save what reached the ride after the
// input clock and steering have been rounded. These are never score tickets.
import { BANK_LINE, M, RIDING, RUN, TRAINING, type Game } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { start } from './ride'

export const bankMode = BANK_LINE + TRAINING + RUN + RIDING
export const banks = ['bypass', 'low', 'high', 'miss'] as const
export type Bank = (typeof banks)[number]

/** A small change on the return takes the board outside the right post. */
function steer(name: Bank, s: number) {
  if (name === 'bypass' || s < 6 || s >= 52) return 0
  if (s < 19) return name === 'low' ? 0.45 : 0.57
  if (s >= (name === 'miss' ? 32 : 36)) return 0.12
  if (name === 'miss') return -0.37
  return name === 'low' ? -0.43 : -0.46
}

export function recordBank(game: Game, tape: Recorder, name: Bank, hz: number) {
  const seed = 4242
  tape.reset()
  start(game, seed, bankMode)
  const moves: number[][] = [],
    marks: Record<string, number> = {}
  const path = ['frame,seconds,metres,u,speed,rise,up,heading,normal,air,birds,gates,fall']
  let height = -1,
    entry = 0,
    above = 0,
    climb = 0,
    bearing = 0,
    next = 0,
    air = 0,
    t = 0
  for (let i = 0; i < 9 * hz; i++) {
    game.build(6)
    game.frame(1 / hz, steer(name, i ? game.hud.metres : 0), 0, 0, 1.6, 330, 1, tape.at)
    const m = game.motion(),
      h = game.hud,
      dt = game.e.jp_record_dt(tape.at)
    t += dt
    moves.push([game.e.jp_record_steer(tape.at), 0, 0, dt])
    path.push(
      [
        i,
        t,
        h.metres,
        h.u,
        m[M.speed],
        m[M.rise],
        m[M.vy],
        m[M.heading],
        m[M.normal],
        h.air,
        h.flock,
        h.gates,
        h.how,
      ].join(','),
    )
    if (h.metres >= 10) marks.approach ??= i
    if (h.metres >= 19 && !entry) entry = m[M.speed]
    if (h.metres < 40 && m[M.rise] > height) {
      marks.crest = i
      height = m[M.rise]
    }
    if (m[M.rise] > 0.25) {
      above += dt
      if (m[M.vy] > 0) climb += dt
    }
    if (h.air > 0) air += dt
    if (h.metres >= 38 && !marks.return) {
      marks.return = i
      bearing = Math.atan2(m[M.vx], -m[M.vz])
    }
    if (h.metres >= 50) marks.gap ??= i
    if (h.gates > 0 || h.how > 0) {
      if (!marks.post) {
        marks.post = i
        next = h.u
      }
      if (i >= marks.post + hz / 4) break
    }
  }
  const { gates, skids, flock, how } = game.hud
  const summary = { height, entry, above, climb, bearing, next, air, gates, skids, flock, how }
  return { name, seed, mode: bankMode, hz, moves, marks, summary, path }
}
