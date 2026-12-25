// Is the rider touching the snow? Skins the rider and samples the snow exactly as the shaders do, then
// measures the gap between them through hard carves on the piste, in centimetres: a tenth of the time, the
// median, nine tenths of the time. Fails when a part is not where it should be.
// Run: node tools/contact.mjs [mountains]
import { readFileSync } from 'node:fs'
import { load, PRACTICE, OVER, U } from '../web/module.js'

const g = await load(readFileSync(new URL('../web/japow.wasm', import.meta.url)))
const skin = g.body(0)
const PARTS = ['pelvis', 'chest', 'head', 'front arm', 'front hand', 'back arm', 'back hand', 'front thigh', 'front shin', 'back thigh', 'back shin', 'front boot', 'back boot', 'tail', 'tail', 'tail', 'board']

/** Height of the drawn snow at a point: the lattice under the board plus the cut track. */
function snow(x, z, tracks) {
  const [, , rz] = g.uni.subarray(U.patch, U.patch + 3), P = g.patch
  const gy = Math.min(Math.max((rz - z) * 2, 0), 30.99), j = Math.floor(gy), fy = gy - j
  const at = (r, c, k) => P[((r * 32) + c) * 4 + k]
  const x0 = at(32 + j, 0, 2) * (1 - fy) + at(33 + j, 0, 2) * fy
  const gx = Math.min(Math.max((x - x0) * 2, 0), 30.99), i = Math.floor(gx), fx = gx - i
  const row = (r) => at(r, i, 0) * (1 - fx) + at(r, i + 1, 0) * fx
  let h = row(j) * (1 - fy) + row(j + 1) * fy
  if (tracks) {
    const u = x * 16 - 0.5, v = z * 16 - 0.5, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b
    const t = (m, n) => g.trail[((n & 511) * 512 + (m & 511)) * 2]
    h += (t(a, b) * (1 - p) + t(a + 1, b) * p) * (1 - q) + (t(a, b + 1) * (1 - p) + t(a + 1, b + 1) * p) * q
  }
  return h
}

/** The lowest gap to the snow for each part, in metres. Negative is below the surface. */
export function gaps() {
  const B = g.uni.subarray(U.rider, U.rider + 204), out = {}
  for (let i = 0; i < skin.verts; i++) {
    const o = i * 13, [x, y, z] = skin.v.subarray(o, o + 3), a = skin.v[o + 10] * 12, b = skin.v[o + 11] * 12, w = skin.v[o + 12]
    const p = [0, 4, 8].map((r) => {
      const f = (k) => B[a + r + k] * w + B[b + r + k] * (1 - w)
      return f(0) * x + f(1) * y + f(2) * z + f(3)
    })
    const name = PARTS[skin.v[o + (w >= 0.5 ? 10 : 11)]]
    const d = p[1] - snow(p[0], p[2], false)
    if (!(d > out[name]?.d)) out[name] = { d, p }
  }
  return out
}

const at = (v, q) => [...v].sort((a, b) => a - b)[Math.min(Math.floor(v.length * q), v.length - 1)] * 100

/** Carve down the piste after an opening move: none, a flip landed on the piste, or a butter round to switch. */
function carve(mountain, opening) {
  g.start(mountain * 7717, PRACTICE)
  for (let i = 0; i < 4000 && g.build(64) !== -2; i++);
  const seen = { toe: {}, heel: {}, tall: {}, press: {} }, count = { on: 0, off: 0, hops: 0 }
  let from = 0, last = -1, air = false, ready = opening === 'plain', sent = false, clock = 0
  for (let t = 0; t < 60 * 170; t++) {
    let h = g.hud
    if (h.zone !== last) { last = h.zone; from = h.metres }
    if (h.zone !== 6 && h.metres > 4500) break
    const into = h.metres - from, run = h.zone === 6 && into > 90 && into < 760
    let steer = g.guide(), hold = 1, flags = 0
    if (run && !ready) {
      steer = 0
      if (opening === 'flip') {
        if (h.air === 0) { if (sent) ready = true; else flags = 1 } else if (!sent && h.air > 0.06) { flags = 2; sent = true }
      } else {
        hold = 2; steer = 1
        if (Math.abs(h.twirl) > 2.9) { ready = true; hold = 1 }
      }
      clock = -0.8
    } else if (run) {
      clock += 1 / 60
      steer = clock < 0 ? 0 : Math.sin(clock * 2.1) > 0 ? 1 : -1
    }
    g.build(3); g.frame(1 / 60, steer, hold, flags, 0.46, 300, 1)
    h = g.hud
    if (h.mode === OVER) break
    if (run && h.press > 0.95 && h.air === 0 && h.groom > 0.9) for (const [part, { d }] of Object.entries(gaps())) (seen.press[part] ??= []).push(d)
    if (h.tumble > 0) { ready = opening === 'plain'; sent = false; continue }
    if (!run || !ready || clock < 0) continue
    if (h.groom < 0.5) { air = h.air > 0; continue }     // off the side of the piste, in the powder
    if (h.air > 0) { count.off++; if (!air) count.hops++ } else count.on++
    air = h.air > 0
    if (t % 5 || air) continue
    const switched = Math.cos(h.spin) < 0
    if ((opening === 'switch') !== switched) continue
    const kind = h.laid > 0.9 && Math.abs(h.lean) > 1 ? ((h.lean > 0) !== switched ? 'toe' : 'heel') : Math.abs(h.lean) < 0.25 ? 'tall' : null
    if (!kind) continue
    for (const [part, { d }] of Object.entries(gaps())) (seen[kind][part] ??= []).push(d)
  }
  return { seen, count }
}

const mountains = process.argv[2] ? Number(process.argv[2]) : 3, wrong = []
for (const opening of ['plain', 'flip', 'switch']) {
  const seen = { toe: {}, heel: {}, tall: {}, press: {} }, count = { on: 0, off: 0, hops: 0 }
  for (let m = 1; m <= mountains; m++) {
    const r = carve(m, opening)
    for (const k in count) count[k] += r.count[k]
    for (const kind in seen) for (const part in r.seen[kind]) (seen[kind][part] ??= []).push(...r.seen[kind][part])
  }
  const off = count.off / (count.on + count.off)
  console.log(`${opening}: ${((count.on + count.off) / 60).toFixed(0)} s of carving, ${(off * 100).toFixed(1)}% off the snow, ${count.hops} hops`)
  if (off > 0.02) wrong.push(`${opening}: off the snow ${(off * 100).toFixed(1)}% of the time`)
  // The hand on the snow is the trailing one on the toe edge and the leading one on the heel edge.
  const [lead, trail] = opening === 'switch' ? ['back hand', 'front hand'] : ['front hand', 'back hand']
  const rules = {
    toe: { board: [-12, 0], [trail]: [-6, 5], pelvis: [6, 24], chest: [8, 28], head: [18, 50] },
    heel: { board: [-12, 0], [lead]: [-6, 8], pelvis: [3, 16], chest: [18, 42], head: [50, 90] },
    tall: { board: [-16, 1], pelvis: [35, 80] },
    ...(opening === 'switch' && { press: { board: [-12, 0], pelvis: [35, 90] } }),
  }
  for (const [kind, parts] of Object.entries(rules)) {
    if (!(seen[kind].board?.length > 20)) { wrong.push(`${opening} ${kind}: only ${seen[kind].board?.length ?? 0} samples`); continue }
    const line = Object.entries(parts).map(([part, [lo, hi]]) => {
      const v = seen[kind][part], mid = at(v, 0.5)
      if (mid < lo || mid > hi) wrong.push(`${opening} ${kind}: ${part} is ${mid.toFixed(0)} cm from the snow, wanted ${lo} to ${hi}`)
      return `${part} ${at(v, 0.1).toFixed(0)}/${mid.toFixed(0)}/${at(v, 0.9).toFixed(0)}`
    })
    console.log(`   ${kind.padEnd(6)}${line.join('  ')}  cm`)
  }
}
if (wrong.length) { console.error('FAILED\n  ' + wrong.join('\n  ')); process.exit(1) }
console.log('the rider is on the snow')
