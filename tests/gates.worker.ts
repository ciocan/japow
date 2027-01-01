// Plays whole runs by the real rules for gates.test.ts.

import { E, OVER, RIDING, type Game, type Readout } from '../src/engine/module'
import { clamp, dice, loadGame, seedOf, start, type Move } from './ride'

export interface Runs {
  gates: number[]
  secs: number[]
  how: Record<string, number>
  over: number
  tricks: number
}
interface Memory {
  seen: number[]
  wobble: number
}
type Player = (h: Readout, m: Memory, r: () => number, g: Game) => Move

const TRICKS = [0, 2, 4, 8, 16]
const jump = (h: Readout, r: () => number, often: number) =>
  h.air === 0 && r() < often ? 1 | TRICKS[Math.floor(r() * 5)] : 0

/** Someone who sees the line `lag` seconds late, wobbles, and jumps or throws a trick now and then. */
const person =
  (lag: number, wobble: number, jumps: number): Player =>
  (h, m, r, g) => {
    m.seen.push(g.guide())
    m.wobble = m.wobble * 0.985 + (r() - 0.5) * wobble
    const seen = m.seen.length > lag * 60 ? (m.seen.shift() ?? 0) : 0
    return [clamp(seen * 0.85 + m.wobble), 1, jump(h, r, jumps)]
  }

const PLAYERS: Record<string, Player> = {
  'steady hand': (_h, _m, _r, g) => [g.guide(), 0, 0],
  'steady, with tricks': (h, _m, r, g) => [g.guide(), 1, jump(h, r, 0.008)],
  expert: person(0.18, 0.06, 0.004),
  regular: person(0.3, 0.12, 0.006),
  beginner: person(0.42, 0.2, 0.004),
  // Ignores the gates and hops every fence.
  hopper: (h) => [
    clamp(-h.u * 0.05 - h.dir * 1.5),
    0,
    h.air === 0 &&
    [2, 32].some((at) => {
      const d = (at - (h.world % 60) + 60) % 60
      return d < h.speed * 0.42 && d > h.speed * 0.2
    })
      ? 1
      : 0,
  ],
  'hands off': () => [0, 0, 0],
}

async function play(who: string, mountains: number) {
  const g = await loadGame(),
    steer = PLAYERS[who],
    out: Runs = { gates: [], secs: [], how: {}, over: 0, tricks: 0 }
  for (let n = 1; n <= mountains; n++) {
    start(g, seedOf(n), RIDING)
    const r = dice(n * 99991),
      m: Memory = { seen: [], wobble: 0 }
    let t = 0,
      h = g.hud
    for (; t < 60 * 240; t++) {
      const [s, hold, flags] = steer(h, m, r, g)
      g.build(3)
      g.observe(1 / 60, s, hold, flags, 0.46, 'none')
      const now = g.hud
      for (const [code, , b] of g.events) {
        if (code === E.gate && b < 0) out.over++
        if (code === E.trick) out.tricks++
      }
      if (now.mode === OVER) {
        const at = now.world % 30
        const why = at > 1 && at < 3.4 ? 'fence' : h.air > 0 && now.air === 0 ? 'landing' : `zone ${h.zone}`
        out.how[why] = (out.how[why] ?? 0) + 1
        break
      }
      h = now
    }
    out.gates.push(g.hud.gates)
    out.secs.push(Math.round(t / 60))
  }
  return out
}

declare const self: Worker
self.addEventListener('message', (e: MessageEvent<{ who: string; mountains: number }>) => {
  void play(e.data.who, e.data.mountains).then((out) => postMessage(out))
})
