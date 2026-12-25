// Rides one player for soak.test.ts, checking every frame for traps, NaNs and broken rules.

import { BINS, D, E, KINDS, OVER, PRACTICE, RIDING, TITLE, U, type Game, type Readout } from '../src/engine/module'
import { clamp, dice, loadGame, quantile, start, type Move } from './ride'

export interface Soak {
  /** What went wrong, at most thirty of them. */
  bad: string[]
  events: Record<string, number>
  runs: number
  furthest: number
  chain: number
  laid: number
  combo: number
  /** Slides ridden sideways, and the most half turns in one butter. */
  slides: number
  spun: number
  report: string
}

const NAMES = Object.fromEntries(Object.entries(E).map(([name, code]) => [code, name]))
const live = (h: Readout) => h.mode === RIDING || h.mode === PRACTICE

/** These play by the real rules, where one crash ends the run. The rest practise, so that they see the whole mountain. */
const REAL = new Set(['casual', 'human', 'idle'])
interface Memory {
  q: number[]
  wob: number
  way?: number
  spin: number
}
type Player = (h: Readout, r: () => number, t: number, g: Game, m: Memory) => Move
/** Players: how each one steers. */
const PLAYERS: Record<string, Player> = {
  title: () => [0, 0, 0],
  // Follows the valley and jumps now and then: a sensible first-timer.
  casual: (h, r, t) => [clamp(-h.u * 0.06 - h.dir * 1.2 + Math.sin(t * 0.8) * 0.45), 1, r() < 0.006 ? 1 : 0],
  // A decent player: sees the line a quarter of a second late, wobbles, and tries tricks.
  human: (h, r, _t, g, m) => {
    m.q.push(g.guide())
    m.wob = m.wob * 0.985 + (r() - 0.5) * 0.09
    const seen = m.q.length > 15 ? (m.q.shift() ?? 0) : 0
    const trick = h.air > 0.15 && h.air < 0.3 && r() < 0.05
    return [
      clamp(seen * 0.8 + m.wob),
      1,
      trick ? 2 : h.air === 0 && r() < 0.008 ? 1 | [0, 8, 16][Math.floor(r() * 3)] : 0,
    ]
  },
  // Rides the park line: slides what is there, sideways as often as not, and spins off jumps.
  jibber: (h, r, _t, g, m) => {
    if (h.grind > 0) {
      m.way ??= r() < 0.3 ? 0 : r() < 0.5 ? 1 : -1
      return [m.way, 1, 0]
    }
    m.way = undefined
    if (h.air === 0) m.spin = r() < 0.6 && h.park > 0.5 ? (r() < 0.5 ? 8 : 16) : 0
    const flick = h.air > 0.12 ? m.spin : 0
    if (flick) m.spin = 0
    return [g.guide(), 1, flick]
  },
  // Links carves on pressed snow, laying each one down, and butters every ninth second.
  carver: (h, _r, t, g) => {
    const press = h.groom > 0.9 && t % 9 > 7.4 && Math.abs(h.u) < 16
    if (press) return [0.9, 2, 0]
    const go = h.groom > 0.9 && h.park < 0.1 && Math.abs(h.u) < 24
    return [go ? (Math.sin(t * 2.1) > 0 ? 1 : -1) : g.guide(), 1, 0]
  },
  // Hands off.
  idle: () => [0, 0, 0],
  // Full lock one way, then the other, with every button mashed.
  masher: (_h, r, t) => [Math.sin(t * 1.7) > 0 ? 1 : -1, Math.floor(r() * 3), Math.floor(r() * 32)],
  // Rides well for a while, then leans into the edge of the valley and hops along it.
  hopper: (_h, r, t, g) => (t % 40 < 12 ? [g.guide(), 1, 0] : [t % 80 < 40 ? 1 : -1, 1, r() < 0.05 ? 31 : 0]),
  // Holds one direction for ever.
  leaner: () => [1, 1, 0],
}

async function soak(who: string, minutes: number): Promise<Soak> {
  const g = await loadGame(),
    play = PLAYERS[who],
    random = dice(who.length * 7919 + 1),
    memory: Memory = { q: [], wob: 0, spin: 0 }
  const bad: string[] = [],
    events: Record<string, number> = {},
    ms: number[] = []
  const check = (ok: boolean, text: () => string) => {
    if (!ok && bad.length < 30) bad.push(text())
  }
  let runs = 0,
    furthest = 0,
    chain = 0,
    laid = 0,
    combo = 0,
    slides = 0,
    spun = 0,
    top = 0,
    instances = 0
  let last: Readout | null = null,
    mark: { clock: number; metres: number } | null = null
  const begin = (seed: number) => {
    start(g, seed, who === 'title' ? TITLE : REAL.has(who) ? RIDING : PRACTICE)
    runs++
  }
  begin(1234)
  g.frame(1 / 60, 0, 0, 0, 0.5, 300, 1)
  for (let i = 0; i < minutes * 3600; i++) {
    // Mostly 60 and 120 frames a second, with a hitch now and then.
    const dt = i % 97 === 0 ? 0.05 : i % 3 ? 1 / 60 : 1 / 120,
      [steer, hold, flags] = play(g.hud, random, i / 60, g, memory),
      t0 = performance.now()
    g.build(3)
    g.frame(dt, steer, hold, flags, 0.46, 300, 1)
    ms.push(performance.now() - t0)
    const now = g.hud,
      at = `frame ${i}`
    const nan = g.uni.subarray(0, U.events).findIndex((x) => !Number.isFinite(x))
    if (nan >= 0) {
      check(false, () => `${at}: uniform ${nan} is ${g.uni[nan]}`)
      break
    }
    const eye = Math.hypot(...g.uni.subarray(U.eye, U.eye + 3))
    check(eye < 90, () => `${at}: camera is ${eye.toFixed(1)} m from the origin`)
    check(Math.abs(now.u) <= 38.6, () => `${at}: left the valley at u=${now.u}`)
    check(now.speed < 45, () => `${at}: speed ${now.speed}`)
    check(now.flock <= 12 && now.flock >= 0, () => `${at}: flock ${now.flock}`)
    check(now.following === now.flock, () => `${at}: the flock counts ${now.flock} but ${now.following} birds follow`)
    check(g.draws[0] > 10 || i < 5, () => `${at}: only ${g.draws[0]} strips drawn`)
    if (last && live(now) && live(last)) {
      const before = last.score
      check(now.score >= before, () => `${at}: score fell from ${before} to ${now.score}`)
    }
    let inst = 0
    for (let j = 0; j < BINS + KINDS; j++) inst += g.draws[D.counts + j]
    check(inst > 0 && inst <= 3600, () => `${at}: ${inst} instances`)
    for (let j = 0; j < inst * 8; j += 8)
      if (!Number.isFinite(g.inst[j] + g.inst[j + 1] + g.inst[j + 2])) {
        check(false, () => `${at}: instance ${j / 8} is not a number`)
        break
      }
    for (const [code, a] of g.events) {
      const name = NAMES[code] ?? String(code)
      events[name] = (events[name] ?? 0) + 1
      if (code === E.slide && a % 10 === 1) slides++
      if (code === E.butter) spun = Math.max(spun, Math.abs(a))
    }
    // Nobody may get stuck: every ten seconds of riding must cover ground, falls included.
    if (!live(now)) mark = null
    else if (!mark || now.clock < mark.clock) mark = { clock: now.clock, metres: now.metres }
    else if (now.clock - mark.clock > 10) {
      const went = now.metres - mark.metres
      check(went > 35, () => `${at}: only ${went.toFixed(0)} m in 10 s, at u=${now.u.toFixed(1)}, zone ${now.zone}`)
      mark = null
    }
    chain = Math.max(chain, now.chain)
    laid = Math.max(laid, now.laid)
    combo = Math.max(combo, now.combo)
    top = Math.max(top, now.speed)
    furthest = Math.max(furthest, now.metres)
    instances = Math.max(instances, inst)
    last = now
    if (now.mode === OVER && now.clock > 2) {
      begin(Math.floor(random() * 1e9))
      last = null
    }
  }
  const report = `${who.padEnd(7)} runs ${runs}  furthest ${furthest.toFixed(0)} m  top ${(top * 3.6).toFixed(0)} km/h  frame ms p50 ${quantile(ms).toFixed(3)} p99 ${quantile(ms, 0.99).toFixed(3)}  instances ${instances}  ${Object.entries(
    events,
  )
    .map(([k, v]) => `${k} ${v}`)
    .join(', ')}`
  return { bad, events, runs, furthest, chain, laid, combo, slides, spun, report }
}

declare const self: Worker
self.addEventListener('message', (e: MessageEvent<{ who: string; minutes: number }>) => {
  void soak(e.data.who, e.data.minutes).then((out) => postMessage(out))
})
