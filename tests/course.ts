// What the tests of the course share: riding a run, and the people who ride it.

import { COURSE, E, OVER, RIDING, type Readout } from '../src/engine/module'
import { clamp, dice, loadGame, seedOf, start } from './ride'

const DT = 1 / 60
const g = await loadGame()

export type Rider = (h: Readout, t: number) => number
export interface Run {
  end: Readout
  secs: number
  best: number
  great: number // seconds to the great gate, 0 if it was never reached
  lines: [kind: number, risky: number][]
  flocks: number[]
  events: { code: number; h: Readout; was: Readout }[]
}

export function run(mountain: number, seconds: number, steer: Rider): Run {
  start(g, seedOf(mountain), RIDING + COURSE)
  g.frame(DT, 0, 0, 0, 0.46, 300, 1)
  const out: Run = { end: g.hud, secs: 0, best: 0, great: 0, lines: [], flocks: [], events: [] }
  for (let t = 0; t < seconds; t += DT) {
    const was = g.hud
    g.build(3)
    g.frame(DT, steer(was, t), 0, 0, 0.46, 300, 1)
    const h = g.hud
    out.end = h
    out.secs = t
    out.best = Math.max(out.best, h.flock)
    out.flocks.push(h.flock)
    for (const [code, a, b] of g.events) {
      out.events.push({ code, h, was })
      if (code === E.line) out.lines.push([a, b])
      if (code === E.great) out.great = t
    }
    if (h.mode === OVER) break
  }
  return out
}

/** Keeps to the safe line and never leans past the point where the edge wears. */
export const careful: Rider = (h) => clamp(g.aim(h.speed * 0.75, false) * 2.6, -0.6, 0.6)

/** A person: sees a line `lag` seconds late, with a thumb that wobbles, and eases off when the edge chatters. */
export function person(seed: number, risky: boolean, lag: number, wobble: number): Rider {
  const r = dice(seed * 99991),
    seen: number[] = []
  let off = 0
  return (h) => {
    seen.push(g.aim(h.speed * 0.7, risky) * 3)
    off = off * 0.985 + (r() - 0.5) * wobble
    const s = clamp((seen.length > lag / DT ? (seen.shift() ?? 0) : 0) + off)
    if (h.skid > 0) return 0
    return h.wear > 0.85 || !risky ? clamp(s, -0.6, 0.6) : s
  }
}
/** Goes for the birds, with good reactions. */
export const brave = (seed: number) => person(seed, true, 0.1, 0.05)
