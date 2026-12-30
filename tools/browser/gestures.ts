// A deliberately separate set of synthetic thumbs. These rates are about the
// recogniser. They say nothing about whether a person can find a move.
import { mkdirSync, writeFileSync } from 'node:fs'
import { BACK, FRONT, JUMP, SPIN_LEFT, SPIN_RIGHT } from '../../src/engine/module'
import { loadGame } from '../../tests/ride'
import { controller, type Point } from '../../tests/thumb'
const game = await loadGame(),
  { pointer } = controller(game)
const seed = Number(Bun.argv[2] ?? 773421)
let state = seed
const draw = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
const range = (lo: number, hi: number) => lo + (hi - lo) * draw()
const choose = <T>(a: T[]) => a[Math.floor(draw() * a.length)]
const cases = {
  tap: { dx: 4, dy: 3, flags: JUMP },
  left: { dx: -44, dy: 0, flags: JUMP | SPIN_LEFT },
  right: { dx: 44, dy: 0, flags: JUMP | SPIN_RIGHT },
  up: { dx: 0, dy: -44, flags: JUMP | BACK },
  down: { dx: 0, dy: 44, flags: JUMP | FRONT },
  hold: { dx: 1, dy: 2, flags: JUMP },
  nose: { dx: 0, dy: -53, flags: 0 },
  tail: { dx: 0, dy: 53, flags: 0 },
  turn: { dx: 53, dy: 0, flags: 0 },
  drag: { dx: 18, dy: 0, flags: 0 },
  diagonal: { dx: 36, dy: 36, flags: 0 },
}
const out = Bun.argv[3] ?? 'tools/shots/thumbs'
mkdirSync(out, { recursive: true })
const saves: unknown[] = []
const counts: Record<string, { attempted: number; matched: number; other: number; blank: number }> = {}
for (const [name, { dx, dy, flags }] of Object.entries(cases)) {
  const score = (counts[name] = { attempted: 0, matched: 0, other: 0, blank: 0 })
  const positive = !!flags || name === 'nose' || name === 'tail'
  const right = !['turn', 'nose', 'tail'].includes(name)
  for (let i = 0; i < 24000; i++) {
    const hz = choose([30, 60, 90, 120, 144]),
      rate = choose([30, 60, 120, 240]),
      phase = draw()
    const short = choose([320, 375, 390, 430])
    const x = short * range(right ? 0.56 : 0.13, right ? 0.89 : 0.44),
      y = range(140, 650)
    const duration =
      name === 'hold' ? range(350, 620) : name === 'turn' || name === 'drag' || !right ? range(75, 215) : range(41, 143)
    const tail = right ? 0 : range(38, 121)
    const k = name === 'tap' ? range(0.3, 1.3) : range(0.78, 1.36)
    const angle = name === 'drag' ? range(-Math.PI, Math.PI) : range(-0.16, 0.16),
      c = Math.cos(angle),
      s = Math.sin(angle)
    const aimX = (dx * c - dy * s) * k,
      aimY = (dy * c + dx * s) * k
    const points: Point[] = [[0, x, y]]
    const jitter = range(0.8, 4.2)
    for (let ms = 1000 / rate; ms < duration + tail; ms += 1000 / rate) {
      const f = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, ms / duration))
      points.push([ms, x + f * aimX + range(-jitter, jitter), y + f * aimY + range(-jitter, jitter)])
    }
    points.push([duration + tail, x + aimX, y + aimY])
    const { events, holds, frames } = pointer(points, hz, phase, right, false, false, short)
    const presses = holds.filter((h) => h > 1)
    const match = flags
      ? events.length === 1 && events[0] === flags
      : !events.length &&
        (positive ? presses.length === 1 && presses[0] === (name === 'nose' ? 3 : 2) : !presses.length)
    const bucket = match ? 'matched' : events.length || presses.length ? 'other' : 'blank'
    score[bucket]++
    score.attempted++
    if (i === 0 || (!match && score[bucket] <= 4)) saves.push({ name, bucket, hz, rate, phase, short, points, frames })
  }
  console.log(name, score.attempted, score.matched, score.other, score.blank)
}
const totals = { intentions: 0, recognised: 0, controls: 0, accidental: 0 }
for (const [name, score] of Object.entries(counts)) {
  if (['turn', 'drag', 'diagonal'].includes(name)) {
    totals.controls += score.attempted
    totals.accidental += score.other
  } else {
    totals.intentions += score.attempted
    totals.recognised += score.matched
  }
}
console.log(totals)
writeFileSync(out + '/gestures.json', JSON.stringify({ seed, counts, totals, saves }) + '\n')
