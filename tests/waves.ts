// Ride the same way in the long recordings and the checks up to the great gate.
import { BACK, JUMP, type Game, type Readout } from '../src/engine/module'
import { clamp, dice, type Move } from './ride'

// See chunks_tests.blood. A twelfth wave brings back the bowl and then the pipe.
export const mountains = [4242, 285529, 763983, 1581985, 123472, 254661, 300963, 1504815, 3233423]
// Six pairs occur only later on these mountains. Two more starts bring them before 1,200 m.
export const toGreatGate = [...mountains, 46, 986]

export const safeTurn = (g: Game) => clamp(g.aim(g.hud.speed * 0.75, false) * 2.6, -0.6, 0.6)

export const styles = ['careful', 'fast', 'erratic'] as const
export type Style = (typeof styles)[number]

export function driver(g: Game, seed: number, style: Style, lap: boolean) {
  const lag: number[] = [],
    r = dice(seed)
  let drift = 0,
    held = 0,
    pulse = 0
  return (h: Readout, frame: number): Move => {
    if (!frame) return [0, 0, 0]
    if (style === 'careful') return [lap ? g.guide() : safeTurn(g), 0, 0]
    const late = style === 'erratic'
    lag.push(lap ? g.guide() : g.aim(h.speed * 0.7, true) * 3)
    drift = drift * 0.985 + (r() - 0.5) * (late ? 0.08 : 0.02)
    let turn = clamp((lag.length > (late ? 12 : 3) ? lag.shift()! : 0) + drift)
    let action = 0
    if (late) {
      // A missed change of edge, a hard reversal or a flip off the flat.
      if (--held <= 0 && r() < 0.002) {
        pulse = r() > 0.5 ? 1 : -1
        held = 22 + Math.floor(r() * 95)
        if (r() < 0.25) action = JUMP | BACK
      }
      if (held > 0) turn = pulse
      if (h.skid > 0.15 && held > 0 && held < 22 && pulse < 0) turn = -pulse
    }
    if (!late || held <= 0) {
      if (h.skid) turn = 0
      else if (h.wear > 0.85) turn = clamp(turn, -0.6, 0.6)
    }
    return [turn, 0, action]
  }
}
