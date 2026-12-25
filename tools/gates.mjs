// How hard is it, and is it fair? Plays whole runs by the real rules, where one crash ends the run.
// Run: node tools/gates.mjs [mountains] [wasm]
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { load, RIDING, OVER } from '../web/module.js'

const mountains = Number(process.argv[2] ?? 40), wasm = process.argv[3] ?? fileURLToPath(new URL('../web/japow.wasm', import.meta.url))
const clamp = (x) => Math.max(-1, Math.min(1, x))
/** Someone who sees the line `lag` seconds late, wobbles, and jumps or throws a trick now and then. */
const person = (lag, wobble, jumps) => (h, m, r, g) => {
  m.q ??= []; m.q.push(g.guide()); m.wob = (m.wob ?? 0) * 0.985 + (r() - 0.5) * wobble
  const seen = m.q.length > lag * 60 ? m.q.shift() : 0
  return [clamp(seen * 0.85 + m.wob), 1, h.air === 0 && r() < jumps ? 1 | [0, 2, 4, 8, 16][Math.floor(r() * 5)] : 0]
}
const PLAYERS = {
  'steady hand': (h, m, r, g) => [g.guide(), 0, 0],
  'steady, with tricks': (h, m, r, g) => [g.guide(), 1, h.air === 0 && r() < 0.008 ? 1 | [0, 2, 4, 8, 16][Math.floor(r() * 5)] : 0],
  expert: person(0.18, 0.06, 0.004),
  regular: person(0.30, 0.12, 0.006),
  beginner: person(0.42, 0.20, 0.004),
  // Ignores the gates and hops every fence.
  hopper: (h) => [clamp(-h.u * 0.05 - h.dir * 1.5), 0, h.air === 0 && [2, 32].some((at) => { const d = (at - h.world % 60 + 60) % 60; return d < h.speed * 0.42 && d > h.speed * 0.2 }) ? 1 : 0],
  'hands off': () => [0, 0, 0],
}

const who = process.argv[4]
if (who) {
  const g = await load(readFileSync(wasm)), out = { who, gates: [], secs: [], how: {}, over: 0, tricks: 0 }
  for (let n = 1; n <= mountains; n++) {
    g.start(n * 7717, RIDING)
    while (g.build(64) !== -2);
    let seed = n * 99991 % 2147483647, t = 0, h = g.hud
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, m = {}
    for (; t < 60 * 240; t++) {
      const [steer, hold, flags] = PLAYERS[who](h, m, r, g)
      g.build(3); g.frame(1 / 60, steer, hold, flags, 0.46, 300, 1)
      const now = g.hud
      for (const [c, , b] of g.events) { if (c === 5 && b < 0) out.over++; if (c === 3) out.tricks++ }
      if (now.mode === OVER) {
        const at = now.world % 30
        const why = at > 1 && at < 3.4 ? 'fence' : h.air > 0 && now.air === 0 ? 'landing' : `zone ${h.zone}`
        out.how[why] = (out.how[why] ?? 0) + 1
        break
      }
      h = now
    }
    out.gates.push(g.hud.gates); out.secs.push(Math.round(t / 60))
  }
  console.log(JSON.stringify(out))
} else {
  const runs = await Promise.all(Object.keys(PLAYERS).map((name) => new Promise((done, fail) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), String(mountains), wasm, name]); let text = ''
    p.stdout.on('data', (d) => { text += d }); p.stderr.on('data', (d) => process.stderr.write(d))
    p.on('close', () => { try { done(JSON.parse(text)) } catch (e) { fail(e) } })
  })))
  const q = (v, p) => [...v].sort((a, b) => a - b)[Math.min(Math.floor(v.length * p), v.length - 1)], by = {}
  for (const o of runs) {
    by[o.who] = o
    console.log(`${o.who.padEnd(20)} gates p10 ${q(o.gates, 0.1)} median ${q(o.gates, 0.5)} p90 ${q(o.gates, 0.9)} best ${Math.max(...o.gates)}   seconds median ${q(o.secs, 0.5)}   jumped ${o.over}, tricks ${o.tricks}   ended by ${Object.entries(o.how).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'nothing'}`)
  }
  const wrong = [], check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) wrong.push(text) }
  check(q(by['steady hand'].gates, 0.1) >= 25 && q(by['steady hand'].gates, 0.5) >= 50, `the course is fair: nine runs in ten on the line pass ${q(by['steady hand'].gates, 0.1)} gates or more, half pass ${q(by['steady hand'].gates, 0.5)}`)
  check(q(by.beginner.gates, 0.5) >= 1 && q(by.beginner.gates, 0.5) <= 10 && q(by.expert.gates, 0.5) < 30, `it is hard: a beginner passes ${q(by.beginner.gates, 0.5)} gates`)
  check(q(by.expert.gates, 0.5) > q(by.regular.gates, 0.5) && q(by.regular.gates, 0.5) > q(by.beginner.gates, 0.5), 'and practice pays')
  if (wrong.length) { console.error(`FAILED ${wrong.length}`); process.exit(1) }
}
