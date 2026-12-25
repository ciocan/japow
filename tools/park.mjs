// Is the park solid? Steers at rails, boxes and jumps from the side, and up their ramps, and watches where
// the board goes. Run: node tools/park.mjs [wasm]
import { readFileSync } from 'node:fs'
import { load, PRACTICE, OVER, U, D } from '../web/module.js'

const g = await load(readFileSync(process.argv[2] ?? new URL('../web/japow.wasm', import.meta.url)))
const RAIL = 9, BOX = 10, LIP = 11, DT = 1 / 120
const clamp = (x, a, b) => Math.min(Math.max(x, a), b)

/** Everything of one kind that is drawn this frame, in the world. */
function drawn(kind) {
  let from = 0
  for (let b = 0; b < kind * 3; b++) from += g.draws[D.counts + b]
  const n = g.draws[D.counts + kind * 3] + g.draws[D.counts + kind * 3 + 1] + g.draws[D.counts + kind * 3 + 2], out = []
  for (let i = from; i < from + n; i++) {
    const [x, y, z, scale, yaw, , tilt] = g.inst.subarray(i * 8, i * 8 + 8)
    out.push({ kind, x: x + g.uni[U.org], y: y + g.uni[U.org + 1], z: z + g.uni[U.org + 2], scale, yaw, tilt })
  }
  return out
}
const board = () => [3, 7, 11].map((i, k) => g.uni[U.rider + 192 + i] + g.uni[U.org + k])

/** Where the board is beside a rail: metres along it, across it, and above its top. */
function beside(o, p) {
  const fx = -Math.sin(o.yaw), fz = -Math.cos(o.yaw), dx = p[0] - o.x, dz = p[2] - o.z
  const along = dx * fx + dz * fz
  return { along, across: dx * -fz + dz * fx, up: p[1] - (o.y + 0.5 - o.tilt * along) }
}

const seen = { through: 0, inside: 0, tries: 0, crashes: 0, slides: 0, jumps: 0, jumpTries: 0, jumpCrashes: 0, deepest: 0 }
/** `how`: 'side' cuts across rails, 'ramp' rides up them, 'bank' rides into the side of jumps. */
function run(mountain, how) {
  g.start(mountain * 7717, PRACTICE)
  for (let i = 0; i < 4000 && g.build(64) !== -2; i++);
  let aim = null, past = new Map(), way = 1, hit = false
  for (let t = 0; t < 150 / DT; t++) {
    let h = g.hud, p = board(), steer = g.guide()
    const inPark = h.zone === 5 && t > 5
    if (inPark) {
      if (!aim) {
        const all = how === 'bank' ? drawn(LIP) : [...drawn(RAIL), ...drawn(BOX)]
        aim = all.filter((o) => p[2] - o.z > 24 && p[2] - o.z < 60).sort((a, b) => b.z - a.z || Math.abs(a.x - p[0]) - Math.abs(b.x - p[0]))[0] ?? null
        if (aim) { way = -way; hit = false; if (how === 'bank') seen.jumpTries++; else if (how === 'side') seen.tries++ }
      }
      if (aim) {
        const to = p[2] - aim.z        // metres still to go
        let x = aim.x, ahead = Math.max(to, 4)
        if (how === 'side') { if (to > 8) { x = aim.x + way * 3.2 } else { x = aim.x - way * 7; ahead = 11 } }
        if (how === 'bank') { if (to > 19) { x = aim.x + way * 7.5; ahead = Math.max(to - 16, 5) } else { x = aim.x - way * 6; ahead = 13 } }
        if (how === 'ramp') ahead = Math.max(to, 6)
        steer = clamp((Math.atan2(x - p[0], ahead) - h.dir) * 3.5, -1, 1)
        if (to < (how === 'bank' ? -3 : -11)) aim = null
      }
    }
    g.build(2); g.frame(DT, h.grind > 0 ? 0 : steer, 1, 0, 0.46, 300, 1)
    h = g.hud; p = board()
    if (h.mode === OVER) break
    for (const [c] of g.events) { if (c === 15) seen.slides++; if (c === 6 && inPark && !hit) { hit = true; if (how === 'side') seen.crashes++; if (how === 'bank') seen.jumpCrashes++ } }
    if (how === 'bank' && inPark && aim) seen.deepest = Math.max(seen.deepest, h.sink)
    if (!inPark || h.grind > 0) { past.clear(); continue }
    for (const o of [...drawn(RAIL), ...drawn(BOX)]) {
      const key = o.z.toFixed(0) + o.x.toFixed(0), b = beside(o, p), under = b.along > 0.4 && b.along < 8.6 && b.up < -0.15 && b.up > -1.2, was = past.get(key)
      if (under && Math.abs(b.across) < (o.kind === BOX ? 0.24 : 0.04)) seen.inside++
      if (under && was !== undefined && was * b.across < 0 && Math.abs(was - b.across) < 0.6) seen.through++
      if (under) past.set(key, b.across); else past.delete(key)
    }
  }
}
for (let m = 1; m <= 10; m++) run(m, 'side')
for (let m = 1; m <= 6; m++) run(m, 'bank')
const before = seen.slides
for (let m = 1; m <= 6; m++) run(m, 'ramp')
const wrong = [], check = (ok, text) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) wrong.push(text) }
check(seen.through === 0 && seen.inside === 0, `rode at ${seen.tries} rails and boxes from the side: ${seen.through} times through, ${seen.inside} frames inside one`)
check(seen.crashes > 8, `${seen.crashes} of those ended in a crash`)
check(seen.jumpCrashes > 6 && seen.deepest < 0.3, `rode at the side of ${seen.jumpTries} jumps: ${seen.jumpCrashes} crashes, never deeper than ${(seen.deepest * 100).toFixed(0)} cm into the snow`)
check(seen.slides - before > 15, `riding up the ramps still slides: ${seen.slides - before} rails and boxes`)
if (wrong.length) { console.error(`FAILED ${wrong.length}`); process.exit(1) }
