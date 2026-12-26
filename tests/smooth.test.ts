// Does the rider move like a body, frame after frame? A picture cannot show a hand that turns right over between two
// frames, but a player sees it flicker. This rides wildly and measures how far each bone turns in one frame.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { PRACTICE, RIDER_BONES, RUN, U } from '../src/engine/module'
import { clamp, dice, loadGame, quantile, seedOf, start } from './ride'

setDefaultTimeout(60_000)
const g = await loadGame()

const turns = () =>
  Array.from({ length: RIDER_BONES }, (_, b) => {
    const o = U.rider + b * 12
    return [0, 1, 2, 4, 5, 6, 8, 9, 10].map((k) => g.uni[o + k])
  })
/** Degrees between two rotations. */
const between = (a: number[], b: number[]) =>
  (Math.acos(clamp((a.reduce((s, v, k) => s + v * b[k], 0) - 1) / 2)) * 180) / Math.PI

test('no joint jumps while riding or in the air', () => {
  const seen: Record<'snow' | 'air', number[]> = { snow: [], air: [] }
  for (let mountain = 1; mountain <= 8; mountain++) {
    start(g, seedOf(mountain), PRACTICE + RUN)
    const roll = dice(mountain * 99991)
    let push = 0,
      left = 0,
      hold = 0,
      calm = 0,
      before: number[][] | null = null
    for (let t = 0; t < 60 * 60; t++) {
      const was = g.hud
      if (left-- <= 0) {
        push = (roll() * 2 - 1) * 1.2
        left = 15 + roll() * 60
        hold = roll() < 0.5 ? 1 : 0
      }
      const flags = was.air > 0 && roll() < 0.04 ? [2, 4, 8, 16][Math.floor(roll() * 4)] : roll() < 0.012 ? 1 : 0
      g.build(3)
      g.frame(1 / 60, clamp(g.aim(12, true) * 3 + push * 0.5), hold, flags, 0.46, 300, 1)
      const h = g.hud
      // Hitting the snow or getting up is meant to be sudden. Leave a moment for each.
      if (h.tumble > 0) calm = -30
      else if (was.air > 0 !== h.air > 0) calm = Math.min(calm, -6)
      const now = turns()
      if (before && calm++ >= 0)
        seen[h.air > 0 ? 'air' : 'snow'].push(Math.max(...now.map((m, b) => between(m, before![b]))))
      before = now
    }
  }
  for (const [where, v] of Object.entries(seen))
    console.log(
      `${where}: ${v.length} frames, the fastest bone turns ${quantile(v).toFixed(1)} degrees a frame, ` +
        `${quantile(v, 0.99).toFixed(0)} in the fastest hundredth, ${Math.max(...v).toFixed(0)} at most`,
    )
  expect(seen.snow.length).toBeGreaterThan(8000)
  expect(seen.air.length).toBeGreaterThan(2000)
  // Speeds add up from the board to the hand, so a fast swing reaches about 50. A joint that flips reaches 180.
  expect(Math.max(...seen.snow)).toBeLessThan(60)
  expect(Math.max(...seen.air)).toBeLessThan(90)
})
