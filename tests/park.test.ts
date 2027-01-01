// Is the park solid? Steers at rails, boxes and jumps from the side, and up their ramps, and watches where
// the board goes.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { D, E, OVER, U } from '../src/engine/module'
import { boardAt, clamp, loadGame, seedOf, start } from './ride'

setDefaultTimeout(90_000)
const g = await loadGame()
const RAIL = 9,
  BOX = 10,
  LIP = 11,
  DT = 1 / 120
interface Thing {
  kind: number
  x: number
  y: number
  z: number
  scale: number
  yaw: number
  tilt: number
}

/** Everything of one kind that is drawn this frame, in the world. */
function drawn(kind: number) {
  let from = 0
  for (let b = 0; b < kind * 3; b++) from += g.draws[D.counts + b]
  const n = g.draws[D.counts + kind * 3] + g.draws[D.counts + kind * 3 + 1] + g.draws[D.counts + kind * 3 + 2],
    out: Thing[] = []
  for (let i = from; i < from + n; i++) {
    const [x, y, z, scale, yaw, , tilt] = g.inst.subarray(i * 8, i * 8 + 8)
    out.push({ kind, x: x + g.uni[U.org], y: y + g.uni[U.org + 1], z: z + g.uni[U.org + 2], scale, yaw, tilt })
  }
  return out
}

/** Where the board is beside a rail: metres along it, across it, and above its top. */
function beside(o: Thing, p: number[]) {
  const fx = -Math.sin(o.yaw),
    fz = -Math.cos(o.yaw),
    dx = p[0] - o.x,
    dz = p[2] - o.z
  const along = dx * fx + dz * fz
  return { along, across: dx * -fz + dz * fx, up: p[1] - (o.y + 0.5 - o.tilt * along) }
}

interface Seen {
  through: number
  inside: number
  tries: number
  crashes: number
  slides: number
  deepest: number
}
/** `how`: 'side' cuts across rails, 'ramp' rides up them, 'bank' rides into the side of jumps. */
function run(mountain: number, how: 'side' | 'bank' | 'ramp', seen: Seen) {
  start(g, seedOf(mountain))
  const past = new Map<string, number>()
  let aim: Thing | null = null,
    way = 1,
    hit = false
  for (let t = 0; t < 150 / DT; t++) {
    let h = g.hud,
      p = boardAt(g),
      steer = g.guide()
    const inPark = h.zone === 5 && t > 5
    if (inPark) {
      if (!aim) {
        const all = how === 'bank' ? drawn(LIP) : [...drawn(RAIL), ...drawn(BOX)]
        aim =
          all
            .filter((o) => p[2] - o.z > 24 && p[2] - o.z < 60)
            .sort((a, b) => b.z - a.z || Math.abs(a.x - p[0]) - Math.abs(b.x - p[0]))[0] ?? null
        if (aim) {
          way = -way
          hit = false
          seen.tries++
        }
      }
      if (aim) {
        const to = p[2] - aim.z // metres still to go
        let x = aim.x,
          ahead = Math.max(to, 4)
        if (how === 'side') {
          if (to > 8) {
            x = aim.x + way * 3.2
          } else {
            x = aim.x - way * 7
            ahead = 11
          }
        }
        if (how === 'bank') {
          if (to > 19) {
            x = aim.x + way * 7.5
            ahead = Math.max(to - 16, 5)
          } else {
            x = aim.x - way * 6
            ahead = 13
          }
        }
        if (how === 'ramp') ahead = Math.max(to, 6)
        steer = clamp((Math.atan2(x - p[0], ahead) - h.dir) * 3.5, -1, 1)
        if (to < (how === 'bank' ? -3 : -11)) aim = null
      }
    }
    g.build(2)
    const input = h.grind > 0 ? 0 : steer
    if (inPark) g.frame(DT, input, 1, 0, 0.46, 300, 1)
    else {
      g.observe(DT, input, 1, 0, 0.46, 'none')
      // The first moment in the park needs the rails in view.
      if (g.hud.zone === 5) g.frame(0, 0, 0, 0, 0.46, 300, 1)
    }
    h = g.hud
    p = boardAt(g)
    if (h.mode === OVER) break
    for (const [code] of g.events) {
      if (code === E.slide) seen.slides++
      if (code === E.crash && inPark && !hit) {
        hit = true
        seen.crashes++
      }
    }
    if (how === 'bank' && inPark && aim) seen.deepest = Math.max(seen.deepest, h.sink)
    if (!inPark || h.grind > 0) {
      past.clear()
      continue
    }
    for (const o of [...drawn(RAIL), ...drawn(BOX)]) {
      const key = o.z.toFixed(0) + o.x.toFixed(0),
        b = beside(o, p),
        under = b.along > 0.4 && b.along < 8.6 && b.up < -0.15 && b.up > -1.2,
        was = past.get(key)
      if (under && Math.abs(b.across) < (o.kind === BOX ? 0.24 : 0.04)) seen.inside++
      if (under && was !== undefined && was * b.across < 0 && Math.abs(was - b.across) < 0.6) seen.through++
      if (under) past.set(key, b.across)
      else past.delete(key)
    }
  }
}
function runs(mountains: number, how: 'side' | 'bank' | 'ramp') {
  const seen: Seen = { through: 0, inside: 0, tries: 0, crashes: 0, slides: 0, deepest: 0 }
  for (let m = 1; m <= mountains; m++) run(m, how, seen)
  return seen
}

test('nobody rides through a rail or a box from the side', () => {
  const s = runs(10, 'side')
  console.log(
    `rode at ${s.tries} rails and boxes from the side: ${s.through} times through, ${s.inside} frames inside one, ${s.crashes} crashes`,
  )
  expect(s.through).toBe(0)
  expect(s.inside).toBe(0)
  expect(s.crashes).toBeGreaterThan(8)
})

test('the sides of the jumps are solid', () => {
  const s = runs(6, 'bank')
  console.log(
    `rode at the side of ${s.tries} jumps: ${s.crashes} crashes, never deeper than ${(s.deepest * 100).toFixed(0)} cm into the snow`,
  )
  expect(s.crashes).toBeGreaterThan(6)
  expect(s.deepest).toBeLessThan(0.3)
})

test('riding up the ramps still slides', () => {
  const s = runs(6, 'ramp')
  console.log(`slid ${s.slides} rails and boxes from their ramps`)
  expect(s.slides).toBeGreaterThan(15)
})
