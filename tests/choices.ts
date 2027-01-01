// Ride a known safe approach. Only the part after the choice tests the rider's view.
import { RANKED } from '../src/engine/mode'
import { D, E, INST, M, MOVE, OVER, U, type Game } from '../src/engine/module'
import type { Recorder } from '../src/engine/recording'
import { clamp, start } from './ride'

// See chunks_tests.blood. A twelfth wave brings back the bowl and then the pipe.
export const mountains = [4242, 285529, 763983, 1581985, 123472, 254661, 300963, 1504815, 3233423]

export const safeTurn = (g: Game) => clamp(g.aim(g.hud.speed * 0.75, false) * 2.6, -0.6, 0.6)

/** The torii in the picture at this fence. Each model has three levels of detail. */
export function openings(g: Game, s: number) {
  const gates = []
  let at = 0
  for (let bin = 0; bin < 12; bin++) {
    const end = at + g.draws[D.counts + bin]
    if (bin >= 9)
      for (let i = at * INST; i < end * INST; i += INST) {
        if (Math.abs(s + g.inst[i + 2] + g.uni[U.org + 2]) < 0.5)
          gates.push({ x: g.inst[i] + g.uni[U.org], scale: g.inst[i + 3], index: i + 3 })
      }
    at = end
  }
  return gates
}

interface Gate {
  x: number
  scale: number
  clear: boolean
  pixels: number
  open: number
}

/** Use the same pixel test as approach.mjs. A single opening gives no choice. */
export function choose(gates: Gate[]) {
  if (gates.length !== 2 || !gates.every((g) => g.clear && g.open > 0 && g.pixels >= 6 && g.pixels >= g.open / 2))
    return undefined
  return (gates[0].scale < gates[1].scale ? gates[0] : gates[1]).x
}

/** Remember just the centre of the narrow opening. Never ask where the risky line goes. */
export function tryTurn(
  g: Game,
  tape: Recorder,
  seed: number,
  seen: { x: number; s: number; frame: number },
  wait: number,
  gain = 3,
) {
  start(g, seed, RANKED)
  tape.reset()
  for (let frame = 0; frame < seen.frame + 360; frame++) {
    const h = g.hud
    let steer = 0
    if (frame >= seen.frame + wait) {
      const m = g.motion()
      const turn = Math.atan2(seen.x - m[M.x], Math.max(3, seen.s + m[M.z])) - h.dir
      const limit = h.wear > 0.85 ? 0.6 : 1
      steer = h.skid ? 0 : clamp(turn * gain, -limit, limit)
    } else if (frame) steer = safeTurn(g)
    g.prepare()
    const move = tape.take(1 / 60, steer, 0, 0)
    g.observe(move.dt, move.steer, 0, 0, 390 / 844, 'none')
    const now = g.hud
    const crossed = g.events.some(([code]) => code === E.gate) && Math.abs(seen.s + g.motion()[M.z]) < 2
    if (!crossed && now.mode !== OVER && !now.tumble) continue
    if (frame < seen.frame) throw Error('Lost the safe approach')
    // The centres are at least 13 m apart. Even the widest narrow gate is under 4 m each side.
    const result = !crossed ? 'fall' : Math.abs(g.motion()[M.x] - seen.x) < 4 ? 'narrow' : 'wide'
    const moves = tape.moves
    if (!moves) throw Error('Missing recording')
    // Stop at the crossing or the hit. Even a fall ends before the full result screen.
    const scored = g.replay(seed, RANKED, moves)
    if (
      scored.ended ||
      scored.frames !== moves.length / MOVE ||
      scored.score !== now.score ||
      scored.metres !== now.metres ||
      scored.how !== now.how ||
      scored.flock !== now.best
    )
      throw Error('The judge disagrees on the turn')
    return { result, moves, ...scored }
  }
  throw Error('Did not reach the fence')
}
