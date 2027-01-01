// What the tests of the course share: riding a run, and the people who ride it.

import { BACK, COURSE, E, FRONT, OVER, RIDING, type Readout } from '../src/engine/module'
import { clamp, dice, loadGame, seedOf, start, type Move } from './ride'

const DT = 1 / 60
const g = await loadGame()
export const game = g

export type Rider = (h: Readout, t: number) => number | Move
export interface Run {
  end: Readout
  secs: number
  best: number
  great: number // seconds to the great gate, 0 if it was never reached
  lines: [kind: number, risky: number][]
  flocks: number[]
  events: { code: number; a: number; b: number; h: Readout; was: Readout }[]
}

/** Ride one mountain of step 2, or of step 3 with `RUN`, until a fall, the time or `enough` ends it. */
export function run(
  mountain: number,
  seconds: number,
  steer: Rider,
  step = COURSE,
  enough: (r: Run) => boolean = () => false,
): Run {
  start(g, seedOf(mountain), RIDING + step)
  g.observe(DT, 0, 0, 0, 0.46, 'none')
  const out: Run = { end: g.hud, secs: 0, best: 0, great: 0, lines: [], flocks: [], events: [] }
  for (let t = 0; t < seconds; t += DT) {
    const was = g.hud,
      move = steer(was, t),
      [s, hold, flags] = typeof move === 'number' ? [move, 0, 0] : move
    g.build(3)
    g.observe(DT, s, hold, flags, 0.46, 'none')
    const h = g.hud
    out.end = h
    out.secs = t
    out.best = Math.max(out.best, h.flock)
    out.flocks.push(h.flock)
    for (const [code, a, b] of g.events) {
      out.events.push({ code, a, b, h, was })
      if (code === E.line) out.lines.push([a, b])
      if (code === E.great) out.great = t
    }
    if (h.mode === OVER || enough(out)) break
  }
  return out
}

/** Keeps to the safe line and never leans past the point where the edge wears. */
export const careful: Rider = (h) => clamp(g.aim(h.speed * 0.75, false) * 2.6, -0.6, 0.6)

/** A person: sees a line `lag` seconds late, with a thumb that wobbles, and eases off when the edge chatters. */
export function person(seed: number, risky: boolean, lag: number, wobble: number) {
  const r = dice(seed * 99991),
    seen: number[] = []
  let off = 0
  return (h: Readout) => {
    seen.push(g.aim(h.speed * 0.7, risky) * 3)
    off = off * 0.985 + (r() - 0.5) * wobble
    const s = clamp((seen.length > lag / DT ? (seen.shift() ?? 0) : 0) + off)
    if (h.skid > 0) return 0
    return h.wear > 0.85 || !risky ? clamp(s, -0.6, 0.6) : s
  }
}
/** Goes for the birds, with good reactions. */
export const brave = (seed: number) => person(seed, true, 0.1, 0.05)

/** The same, who also throws a flip or holds a grab off every kicker and drop. The bolder, the later they let go. */
export function showoff(seed: number, lag = 0.1, wobble = 0.05): Rider {
  const steer = person(seed, true, lag, wobble),
    r = dice(seed * 7907)
  let trick = 0,
    nerve = 0
  return (h) => {
    const s = steer(h),
      off = h.metres % 60
    if (h.air === 0) {
      trick = 0
      return s
    }
    // Only the lip of a kicker or a drop leaves the snow here.
    if (!trick && h.air < 0.1 && off > 26 && off < 36) {
      trick = r() < 0.5 && h.speed > 20 ? 1 : 2
      nerve = 0.35 + r() * 0.5
      if (trick === 1) return [s, 0, r() < 0.5 ? BACK : FRONT]
    }
    return [s, trick === 2 && h.air < nerve ? 1 : 0, 0]
  }
}
