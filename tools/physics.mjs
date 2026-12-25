// Does the riding obey physics? Rides the compiled module and measures what the forces must be from how
// the rider moves. Run: node tools/physics.mjs [wasm]
import { readFileSync } from 'node:fs'
import { load, PRACTICE, OVER, U } from '../web/module.js'

const G = 9.81, DT = 1 / 120
const g = await load(readFileSync(process.argv[2] ?? new URL('../web/japow.wasm', import.meta.url)))
const mid = (v, q = 0.5) => v.length ? [...v].sort((a, b) => a - b)[Math.min(Math.floor(v.length * q), v.length - 1)] : NaN

/** Where the board is in the world, from the bones the page is given. */
const at = () => [3, 7, 11].map((i, k) => g.uni[U.rider + 192 + i] + g.uni[U.org + k])
const wrong = [], check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) wrong.push(text) }

function* ride(mountain, seconds, steer) {
  g.start(mountain * 7717, PRACTICE)
  for (let i = 0; i < 4000 && g.build(64) !== -2; i++);
  let was = null
  for (let t = 0; t < seconds / DT; t++) {
    const [s, hold, flags] = steer(g.hud, t * DT, was)
    g.build(2); g.frame(DT, s, hold, flags, 0.46, 300, 1)
    const h = { ...g.hud, p: at(), t: t * DT }
    if (h.mode === OVER) return
    if (was) yield [h, was]
    was = h
  }
}
const ok = (h) => h.tumble <= 0 && h.grind <= 0
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// A turn: the push sideways must hold up a body leaning at that angle, so v * turn rate = g * tan(lean).
{
  const share = { gentle: [], middling: [], hard: [] }, scrub = [], straight = []
  for (let m = 1; m <= 6; m++) {
    let settled = 0
    for (const [h, w] of ride(m, 60, (h, t) => [[0.25, 0.5, 1][m % 3] * (Math.sin(t * 2) > 0 ? 1 : -1), 1, 0])) {
      settled = h.air === 0 && ok(h) && Math.abs(h.lean - w.lean) < 0.004 && Math.abs(h.dir) < 1.2 && Math.abs(h.u) < 28 && h.speed > 9 ? settled + 1 : 0
      if (settled < 8 || Math.abs(h.lean) < 0.12) continue
      const real = h.speed * (h.dir - w.dir) / DT, need = G * Math.tan(h.lean)
      share[Math.abs(h.lean) < 0.45 ? 'gentle' : Math.abs(h.lean) < 0.85 ? 'middling' : 'hard'].push(real / need)
    }
  }
  for (const [k, v] of Object.entries(share)) if (v.length > 30) check(Math.abs(mid(v) - 1) < 0.15, `a ${k} turn pushes ${mid(v).toFixed(2)} times what its lean can balance (n ${v.length})`)
}

// In the air nothing pushes on the rider but gravity and a little wind.
{
  const fall = [], bend = [], from = []
  for (let m = 1; m <= 6; m++) {
    let prev = null
    for (const [h, w] of ride(m, 60, (h, t) => [h.air > 0 ? 0.8 : g.guide(), 1, h.air === 0 && t % 2 < DT ? 1 : 0])) {
      if (h.air > 0.1 && w.air > 0.1 && ok(h) && Math.abs(h.u) < 30) {
        const v = h.p.map((x, i) => (x - w.p[i]) / DT)
        if (prev) { fall.push((prev[1] - v[1]) / DT); bend.push(Math.abs(wrap(Math.atan2(v[0], -v[2]) - Math.atan2(prev[0], -prev[2]))) / DT) }
        prev = v
      } else prev = null
    }
  }
  check(Math.abs(mid(fall) - G) < 0.7, `in the air the rider falls at ${mid(fall).toFixed(2)} m/s2`)
  check(mid(bend) < 0.05, `holding the thumb over bends the flight by ${(mid(bend) * 57.3).toFixed(0)} degrees a second`)
}
// Height and speed are traded, never made. Skating off slowly, jumps and gates are the only motors.
{
  let made = 0, fell = 0
  for (let m = 1; m <= 6; m++) {
    let past = [], quiet = 0
    for (const [h, w] of ride(m, 90, () => [g.guide(), 1, 0])) {
      const v = h.p.map((x, i) => (x - w.p[i]) / DT)
      if (h.speed < 10.5 || h.grind > 0 || h.tumble > 0 || g.events.some(([c]) => c === 1 || c === 5)) quiet = 0.4
      fell += Math.max(w.p[1] - h.p[1], 0) * G
      quiet -= DT
      if (quiet > 0) { past = []; continue }
      past.push((v[0] ** 2 + v[1] ** 2 + v[2] ** 2) / 2 + G * h.p[1])
      if (past.length === 31) { made += Math.max(past[30] - past[0], 0); past = [] }
    }
  }
  check(made / fell < 0.03, `riding makes ${(made / fell * 100).toFixed(1)}% of its energy out of nothing`)
}

// A drop on to a steep landing turns into speed; the same drop on to the flat does not.
{
  const steep = [], flat = []
  for (let m = 1; m <= 8; m++) {
    let mark = null
    for (const [h, w] of ride(m, 90, (h, t) => [h.air > 0 ? 0 : g.guide(), 1, h.air === 0 && t % 3 < DT ? 1 : 0])) {
      const hit = g.events.find(([c, , b]) => c === 2 && b > 0.6)
      if (hit && ok(h)) mark = { t: h.t, v: w.speed, p: h.p }
      if (mark && (h.air > 0 || !ok(h))) mark = null
      if (mark && h.t - mark.t > 0.2) {
        const slope = (mark.p[1] - h.p[1]) / Math.hypot(h.p[0] - mark.p[0], h.p[2] - mark.p[2])
        if (slope > 0.45) steep.push(h.speed - mark.v); else if (slope < 0.25) flat.push(h.speed - mark.v)
        mark = null
      }
    }
  }
  check(mid(steep) > mid(flat) + 0.8, `landing on a steep slope changes speed by ${mid(steep).toFixed(1)} m/s, on the flat ${mid(flat).toFixed(1)} (n ${steep.length}, ${flat.length})`)
}

// Skidding costs speed: the harder the turns, the slower the run.
{
  const pace = [0, 0.45, 1].map((how) => {
    const v = []
    for (let m = 1; m <= 4; m++) for (const [h] of ride(m, 14, (h, t) => [how * (Math.sin(t * 2.4) > 0 ? 1 : -1), 1, 0])) if (h.t > 5 && ok(h)) v.push(h.speed)
    return mid(v)
  })
  check(pace[0] > pace[1] && pace[1] > pace[2] + 1, `straight ${pace[0].toFixed(1)} m/s, easy turns ${pace[1].toFixed(1)}, hard turns ${pace[2].toFixed(1)}`)
}

// A flick throws a spin. Nothing can turn it round in the air, and it comes round in time to land.
{
  const kept = [], turned = []
  let spun = 0, fell = 0, back = 0
  for (let m = 1; m <= 8; m++) {
    let next = 3, way = 1, early = 0, cut = false, sent = false
    for (const [h, w] of ride(m, 60, (h, t) => {
      // Every second spin gets a flick the other way once it is turning.
      if (h.air > 0) { const late = cut && !sent && h.air > 0.44; if (late) sent = true; return [0, 1, late ? (way > 0 ? 8 : 16) : 0] }
      if (t > next && Math.abs(h.u) < 20) { next = t + 3.5; way = -way; cut = !cut; sent = false; return [0, 1, 1 | (way > 0 ? 16 : 8)] }
      return [g.guide(), 1, 0]
    })) {
      const rate = (h.spin - w.spin) / DT
      if (h.air > 0.40 && w.air <= 0.40) early = rate
      if (h.air > 0.62 && w.air <= 0.62 && Math.abs(early) > 3 && cut) kept.push(rate / early)
      for (const [c, a, b] of g.events) {
        if (c === 2 && b > 0.7 && Math.abs(early) > 3) spun++
        if (c === 6 && Math.abs(early) > 3 && w.air > 0.7) fell++
        if (c === 3) { if (Math.abs(early) > 3) { turned.push(Math.abs(a) * 180); if (a * early < 0) back++ } }
      }
      if (h.air === 0) early = 0
    }
  }
  check(kept.length > 10 && mid(kept) > 0.8 && back === 0, `a spin keeps ${(mid(kept) * 100).toFixed(0)}% of its speed when a second flick goes against it, and ${back} of ${turned.length} came down turned the other way`)
  check(spun > 20 && fell / spun < 0.15, `${spun} spins, ${fell} falls, half turns to ${Math.max(...turned)} degrees`)
}

// A flip turns steadily through the whole jump, and one thrown in good time comes round.
{
  const share = [], rate = []
  let thrown = 0, fell = 0, done = 0
  for (let m = 1; m <= 8; m++) {
    let next = 3, sent = false, up = false
    for (const [h, w] of ride(m, 60, (h, t) => {
      if (h.air === 0) { sent = false; if (t > next && Math.abs(h.u) < 20) { next = t + 3.5; return [0, 1, 1] } return [g.guide(), 1, 0] }
      if (!sent && h.air > 0.2 && h.air < 0.3) { sent = true; return [0, 1, m % 2 ? 2 : 4] }
      return [0, 1, 0]
    })) {
      if (h.air > 0 && Math.abs(h.flip) > 0.3) rate.push(Math.abs(h.flip - w.flip) / DT)
      if (w.air > 0.2 && w.air < 0.4 && Math.abs(w.flip) > 0.4 && ok(h)) up = true
      if (up && (h.air === 0 || h.tumble > 0)) { up = false; thrown++; share.push(w.air); if (h.tumble > 0) fell++ }
      for (const [c, , b] of g.events) if (c === 3 && Math.abs(b) >= 9) done++
    }
  }
  check(thrown > 20 && done / thrown > 0.85, `${thrown} flips thrown, ${done} landed, ${fell} falls, turning at ${mid(rate).toFixed(1)} rad/s in jumps of ${mid(share).toFixed(1)} s`)
}

// A flick from the snow is answered. The thumb comes down, and the flick follows up to a tenth of a second later.
{
  let asked = 0, got = 0, fell = 0
  for (let m = 1; m <= 10; m++) {
    let next = 3, at = -9, code = 2, most = 0, open = false
    const close = () => { if (open) { asked++; if (most > (code < 8 ? 5.5 : 2.8)) got++; open = false } }
    for (const [h] of ride(m, 80, (h, t) => {
      if (h.air === 0 && t > next && Math.abs(h.u) < 25 && ok(h) && h.speed > 6) { close(); next = t + 2.6; at = t + ((asked * 7) % 12 + 1) * DT; code = [2, 4, 8, 16][asked % 4]; most = 0; open = true; return [0, 1, 1] }
      if (at > 0 && t >= at) { at = -9; return [0, 1, code] }
      return [h.air > 0 ? 0 : g.guide(), 1, 0]
    })) {
      if (open && h.t < next - 0.9) most = Math.max(most, Math.abs(code < 8 ? h.flip : h.spin))
      if (open && h.tumble > 0) { fell++; open = false }
    }
  }
  check(asked > 100 && got / asked > 0.96, `${asked} flicks from the snow: ${(got / asked * 100).toFixed(1)}% answered, ${fell} falls`)
}

// Legs: a landing folds the knees at once and lets them up slowly.
{
  const down = [], up = [], deep = []
  for (let m = 1; m <= 12; m++) {
    let next = 3, landed = -1, tall = []
    for (const [h] of ride(m, 60, (h, t) => { if (h.air === 0 && t > next) { next = t + 4; return [0, 1, 1] } return [g.guide() * (h.air > 0 ? 0 : 1), 1, 0] })) {
      // Hips over the board, in metres.
      const B = g.uni.subarray(U.rider, U.rider + 204), hips = Math.hypot(B[3] + B[1] * 0.95 - B[195], B[7] + B[5] * 0.95 - B[199], B[11] + B[9] * 0.95 - B[203])
      const hit = g.events.find(([c, , b]) => c === 2 && b > 0.5)
      if (hit && h.tumble <= 0 && h.groom < 0.5) { if (hit[1] > 0.4) { landed = h.t; tall = [] } }
      if (landed >= 0) {
        tall.push(hips)
        if (h.air > 0 || h.tumble > 0) landed = -1
        else if (h.t - landed > 0.9) {
          const low = Math.min(...tall.slice(0, 60)), i = tall.indexOf(low), end = mid(tall.slice(-20))
          deep.push(tall[0] - low)
          if (end - low > 0.08) { down.push(i * DT); up.push(tall.findIndex((x, j) => j > i && x > low + 0.8 * (end - low)) * DT - i * DT) }
          landed = -1
        }
      }
    }
  }
  check(down.length > 5 && mid(deep) > 0.15 && mid(down) < 0.35 && mid(up) > mid(down), `after a landing the hips drop ${(mid(deep) * 100).toFixed(0)} cm in ${mid(down).toFixed(2)} s and rise in ${mid(up).toFixed(2)} s (n ${down.length})`)
}
if (wrong.length) { console.error(`FAILED ${wrong.length}`); process.exit(1) }
