// Rides the compiled module without a browser, looking for traps, NaNs and broken rules.
//   node tools/soak.mjs [minutes of riding per player] [player]
// Without a player it runs all of them, each in its own process.
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { load, TITLE, RIDING, OVER, PRACTICE, U, D, KINDS, BINS } from '../web/module.js'

const minutes = Number(process.argv[2] ?? 6)
const wasm = readFileSync(new URL('../web/japow.wasm', import.meta.url))
const NAMES = { 1: 'pop', 2: 'land', 3: 'trick', 4: 'bird', 5: 'gate', 6: 'crash', 7: 'brush', 8: 'close', 9: 'slash', 10: 'place', 11: 'fox in', 12: 'fox joy', 13: 'fin', 14: 'fox out', 15: 'slide', 16: 'carve', 17: 'butter' }
let failures = 0
const check = (ok, text) => { if (!ok) { failures++; if (failures < 30) console.log('FAIL', text) } }

const live = (h) => h.mode === RIDING || h.mode === PRACTICE
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647 }

/** These play by the real rules, where one crash ends the run. The rest practise, so that they see the whole mountain. */
const REAL = new Set(['casual', 'human', 'idle'])
/** Players: how each one steers. */
const PLAYERS = {
  title: () => ({ steer: 0, hold: 0, flags: 0 }),
  // Follows the valley and jumps now and then: a sensible first-timer.
  casual: (h, r, t) => ({ steer: Math.max(-1, Math.min(1, -h.u * 0.06 - h.dir * 1.2 + Math.sin(t * 0.8) * 0.45)), hold: 1, flags: r() < 0.006 ? 1 : 0 }),
  // A decent player: sees the line a quarter of a second late, wobbles, and tries tricks.
  human: (h, r, t, g, m) => {
    m.q ??= []; m.q.push(g.guide()); m.wob = (m.wob ?? 0) * 0.985 + (r() - 0.5) * 0.09
    const seen = m.q.length > 15 ? m.q.shift() : 0
    const trick = h.air > 0.15 && h.air < 0.3 && r() < 0.05
    return { steer: Math.max(-1, Math.min(1, seen * 0.8 + m.wob)), hold: 1, flags: trick ? 2 : h.air === 0 && r() < 0.008 ? 1 | [0, 8, 16][Math.floor(r() * 3)] : 0 }
  },
  // Rides the park line: slides what is there, sideways as often as not, and spins off jumps.
  jibber: (h, r, t, g, m) => {
    if (h.grind > 0) { m.way ??= r() < 0.3 ? 0 : r() < 0.5 ? 1 : -1; return { steer: m.way, hold: 1, flags: 0 } }
    m.way = undefined
    if (h.air === 0) m.spin = r() < 0.6 && h.park > 0.5 ? (r() < 0.5 ? 8 : 16) : 0
    const flick = h.air > 0.12 ? m.spin : 0; if (flick) m.spin = 0
    return { steer: g.guide(), hold: 1, flags: flick || 0 }
  },
  // Links carves on pressed snow, laying each one down, and butters every ninth second.
  carver: (h, r, t, g) => {
    const press = h.groom > 0.9 && t % 9 > 7.4 && Math.abs(h.u) < 16
    if (press) return { steer: 0.9, hold: 2, flags: 0 }
    const go = h.groom > 0.9 && h.park < 0.1 && Math.abs(h.u) < 24
    return { steer: go ? (Math.sin(t * 2.1) > 0 ? 1 : -1) : g.guide(), hold: 1, flags: 0 }
  },
  // Hands off.
  idle: () => ({ steer: 0, hold: 0, flags: 0 }),
  // Full lock one way, then the other, with every button mashed.
  masher: (h, r, t) => ({ steer: Math.sin(t * 1.7) > 0 ? 1 : -1, hold: Math.floor(r() * 3), flags: Math.floor(r() * 32) }),
  // Rides well for a while, then leans into the edge of the valley and hops along it.
  hopper: (h, r, t, g) => t % 40 < 12 ? { steer: g.guide(), hold: 1, flags: 0 } : { steer: t % 80 < 40 ? 1 : -1, hold: 1, flags: r() < 0.05 ? 31 : 0 },
  // Holds one direction for ever.
  leaner: () => ({ steer: 1, hold: 1, flags: 0 }),
}

const one = process.argv[3]
if (!one) {
  const codes = await Promise.all(Object.keys(PLAYERS).map((who) => new Promise((done) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), String(minutes), who])
    let text = ''
    p.stdout.on('data', (d) => { text += d }); p.stderr.on('data', (d) => { text += d })
    p.on('close', (code) => { process.stdout.write(text); done(code ?? 1) })
  })))
  const bad = codes.filter(Boolean).length
  console.log(bad ? `${bad} players failed` : 'soak passed')
  process.exit(bad ? 1 : 0)
}
if (!PLAYERS[one]) { console.log(`No player called ${one}`); process.exit(1) }

for (const [who, play] of [[one, PLAYERS[one]]]) {
  const g = await load(wasm)
  const random = rng(who.length * 7919 + 1)
  const seen = {}, ms = [], memory = {}, lengths = [], scores = []
  let runs = 0, rides = 0, top = 0, metres = 0, maxPuffs = 0, maxInst = 0, maxAir = 0, buildMs = 0, maxTurn = 0, slides = 0, chain = 0, laid = 0, spun = 0, combo = 0
  const zones = {}, crashes = {}
  let mark = null
  const begin = (seed) => {
    g.start(seed, who === 'title' ? TITLE : REAL.has(who) ? RIDING : PRACTICE)
    const t = performance.now()
    for (let i = 0; i < 5000; i++) { const k = g.build(64); if (k === -2) break; check(i < 4999, 'build never finishes') }
    buildMs = performance.now() - t
    runs++
  }
  begin(1234)
  g.frame(1 / 60, 0, 0, 0, 0.5, 300, 1)
  let last = null
  for (let i = 0; i < minutes * 3600; i++) {
    const h = g.hud, dt = i % 97 === 0 ? 0.05 : i % 3 ? 1 / 60 : 1 / 120
    const { steer, hold, flags } = play(h, random, i / 60, g, memory)
    const t0 = performance.now()
    g.build(3)
    g.frame(dt, steer, hold, flags, 0.46, 300, 1)
    ms.push(performance.now() - t0)
    const now = g.hud
    let bad = false
    for (let j = 0; j < U.events; j++) if (!Number.isFinite(g.uni[j])) { bad = true; check(false, `${who} frame ${i}: uniform ${j} is ${g.uni[j]}`); break }
    if (bad) break
    const eye = g.uni.subarray(U.eye, U.eye + 3)
    check(Math.hypot(...eye) < 90, `${who} frame ${i}: camera is ${Math.hypot(...eye).toFixed(1)} m from the origin`)
    check(Math.abs(now.u) <= 38.6, `${who} frame ${i}: left the valley at u=${now.u}`)
    check(now.speed < 45, `${who} frame ${i}: speed ${now.speed}`)
    check(now.flock <= 12 && now.flock >= 0, `${who}: flock ${now.flock}`)
    check(now.following === now.flock, `${who} frame ${i}: the flock counts ${now.flock} but ${now.following} birds follow`)
    check(g.draws[0] > 10 || i < 5, `${who} frame ${i}: only ${g.draws[0]} strips drawn`)
    if (last && live(now) && live(last)) {
      check(now.score >= last.score, `${who} frame ${i}: score fell`)
      maxTurn = Math.max(maxTurn, Math.abs(now.dir - last.dir))
    }
    let inst = 0
    for (let j = 0; j < BINS + KINDS; j++) inst += g.draws[D.counts + j]
    check(inst > 0 && inst <= 3600, `${who} frame ${i}: ${inst} instances`)
    maxInst = Math.max(maxInst, inst); maxPuffs = Math.max(maxPuffs, g.draws[D.puffs]); maxAir = Math.max(maxAir, now.air)
    for (let j = 0; j < inst * 8; j += 8) if (!Number.isFinite(g.inst[j] + g.inst[j + 1] + g.inst[j + 2])) { check(false, `${who}: instance NaN`); break }
    for (const [code] of g.events) seen[NAMES[code] ?? code] = (seen[NAMES[code] ?? code] ?? 0) + 1
    for (const [code, a, b] of g.events) {
      if (code === 6) crashes[now.zone] = (crashes[now.zone] ?? 0) + 1
      if (code === 15 && a % 10 === 1) slides++
      if (code === 17) spun = Math.max(spun, Math.abs(a))
    }
    // Nobody may get stuck: every ten seconds of riding must cover ground, falls included.
    if (!live(now)) mark = null
    else if (!mark || now.clock < mark.clock) mark = { clock: now.clock, metres: now.metres }
    else if (now.clock - mark.clock > 10) {
      check(now.metres - mark.metres > 35, `${who} frame ${i}: only ${(now.metres - mark.metres).toFixed(0)} m in 10 s, at u=${now.u.toFixed(1)}, zone ${now.zone}`)
      mark = null
    }
    zones[now.zone] = (zones[now.zone] ?? 0) + now.speed * dt
    chain = Math.max(chain, now.chain); laid = Math.max(laid, now.laid); combo = Math.max(combo, now.combo)
    top = Math.max(top, now.speed); metres = Math.max(metres, now.metres); last = now
    if (now.mode === OVER && now.clock > 2) { rides++; lengths.push(Math.round((i - (memory.from ?? 0)) / 60 * 0.89)); scores.push(Math.round(now.score)); memory.from = i; begin(Math.floor(random() * 1e9)); last = null }
  }
  ms.sort((a, b) => a - b)
  const q = (p) => ms[Math.floor(ms.length * p)].toFixed(3)
  console.log(`${who.padEnd(7)} runs ${runs}  furthest ${metres.toFixed(0)} m  top ${(top * 3.6).toFixed(0)} km/h  air ${maxAir.toFixed(1)} s  frame ms p50 ${q(0.5)} p99 ${q(0.99)} max ${q(0.99999)}  start ${buildMs.toFixed(0)} ms  instances ${maxInst}  puffs ${maxPuffs}`)
  if (lengths.length) console.log(`         run lengths ${lengths.slice(0, 14).join(' ')} s   scores ${scores.slice(0, 10).join(' ')}`)
  if (who === 'jibber') { check(seen.slide > 5, 'the jibber never slid a rail'); check(slides > 2, 'no slide was ever sideways'); check(combo > 2, 'tricks never made a combo') }
  if (who === 'carver') { check(chain >= 4, `the longest carve chain was ${chain}`); check(laid > 0.9, `the deepest carve was ${laid.toFixed(2)}`); check(seen.butter > 2 && spun >= 2, `butters ${seen.butter}, most half turns ${spun}`) }
  console.log(`         crashes per km by zone ${Object.keys(zones).map((z) => `${z}:${((crashes[z] ?? 0) / zones[z] * 1000).toFixed(1)}`).join(' ')}   sideways slides ${slides}  chain ${chain}  laid ${laid.toFixed(2)}  butter ${spun * 180}  combo ${combo}`)
  console.log('        ', Object.entries(seen).map(([k, v]) => `${k} ${v}`).join(', '))
}
if (failures) console.log(`${one}: ${failures} failures`)
process.exit(failures ? 1 : 0)
