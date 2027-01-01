// Do two builds of the module ride exactly alike? Feeds both the same thumbs, frame by frame, and compares what the
// ride reports. Use it when a change should only touch how things look.
//
//   bun tools/parity.ts old.wasm new.wasm [seconds a ride] [--current]
//
// The default still works on builds from the first season. Use --current
// for two builds with today's controls and measurements.

import { RANKED, RULES, equipment } from '../src/engine/mode'
import { COURSE, LAB, load, OVER, PRACTICE, RIDING, RUN, GRAB, type Readout } from '../src/engine/module'
import { difference } from './compare'
import { dice, start } from '../tests/ride'

const args = Bun.argv.slice(2)
const current = args.includes('--current')
const [old, fresh, secs = '40', extra] = args.filter((a) => a !== '--current')
if (
  !old ||
  !fresh ||
  !Number.isFinite(+secs) ||
  +secs <= 0 ||
  extra !== undefined ||
  args.some((a) => a.startsWith('--') && a !== '--current')
)
  throw Error('Use two builds, optional seconds per ride and optional --current')
const [a, b] = await Promise.all([old, fresh].map(async (f) => load(await Bun.file(f).arrayBuffer())))
const SAME = current
  ? (Object.keys(a.hud) as (keyof Readout)[])
  : ('mode score flock metres speed zone air lean tumble u dir spin flip press grind chain laid groom wear loose how fell skids saves skid chunk sink gates following'.split(
      ' ',
    ) as (keyof Readout)[])
const MODES: Record<string, number> = current
  ? {
      run: RANKED,
      'forward, right foot': RIDING + RULES.practice.flag + equipment({ powder: true, forward: true, right: true }),
      practice: RIDING + RULES.practice.flag,
      'practice, long': PRACTICE + RULES.practice.flag,
      course: RIDING + RULES.course.flag,
      edge: RIDING + RULES.edge.flag,
      old: RIDING + RULES.old.flag,
    }
  : {
      run: RIDING + RUN,
      'run, practice': PRACTICE + RUN,
      course: RIDING + COURSE,
      edge: PRACTICE + LAB,
      old: PRACTICE,
    }

let bad = 0
for (const [name, mode] of Object.entries(MODES)) {
  let frames = 0,
    airs = 0,
    falls = 0
  for (let ride = 1; ride <= 12; ride++) {
    const roll = dice(ride * 977 + mode),
      seed = ride * 7717
    for (const g of [a, b]) start(g, seed, mode)
    let push = 0,
      left = 0,
      hold = 0
    for (let t = 0; t < Number(secs) * 60; t++) {
      const h = a.hud
      if (left-- <= 0) {
        push = roll() < 0.4 ? 0 : (roll() * 2 - 1) * 1.3
        left = 10 + roll() * 60
        hold = roll() < 0.5 ? 1 : 0
      }
      const flags = roll() < 0.02 ? 1 : h.air > 0 && roll() < 0.05 ? [2, 4, 8, 16][Math.floor(roll() * 4)] : 0
      // Mostly down the line, so the rides are long, with wild moments of their own.
      const line = (mode & (COURSE | RUN)) !== 0 ? a.aim(12, true) * 3 : a.guide()
      const steer = Math.max(-1, Math.min(1, ride % 3 ? line + push * 0.5 : push))
      // In a recording GRAB with hold 2 means brake. Use a fixed rhythm
      // so this leaves the random sequence alone.
      const stop = current && t % 312 >= 164 && t % 312 < 202
      const grab = current && !stop && h.air > 0 && ride % 2 === 1
      const pressure = stop ? 2 : grab ? 1 : hold
      const buttons = stop ? GRAB : grab ? flags | GRAB : flags
      for (const g of [a, b]) {
        if (current) g.prepare()
        else g.build(3)
        g.frame(1 / 60, steer, pressure, buttons, 0.46, 300, 1)
      }
      const [p, q] = [a.hud, b.hud]
      const off = SAME.filter((k) => p[k] !== q[k])
      const reason = off.length
        ? off.map((k) => `${k} ${p[k]} against ${q[k]}`).join(', ')
        : current
          ? difference(a, b)
          : ''
      if (reason) {
        bad++
        console.log(`${name}, ride ${ride}, ${(t / 60).toFixed(2)} s: ${reason}`)
        break
      }
      frames++
      if (p.air > 0 && h.air === 0) airs++
      if (p.tumble > 0 && h.tumble <= 0) falls++
      if (p.mode === OVER && p.clock > 2) break
    }
  }
  console.log(`${name}: ${frames} frames alike, with ${airs} jumps and ${falls} falls`)
}
process.exit(bad ? 1 : 0)
