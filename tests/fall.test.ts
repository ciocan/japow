// Does a falling body stay a body? Crashes on purpose, at every speed and on both edges, then checks each frame of
// the fall: the rider has to stay on the mountain, next to the board, and lie still at the end. The camera has to turn
// to them without a cut.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { PRACTICE, RIDER_BONES, RIDING, RUN, U } from '../src/engine/module'
import { clamp, loadGame, quantile, start } from './ride'

setDefaultTimeout(60_000)
const g = await loadGame()

/** A point of the body in the picture's own coordinates, `y` metres up from the feet in the model. */
const at = (bone: number, y: number) => {
  const o = U.rider + bone * 12
  return [0, 4, 8].map((r) => g.uni[o + r + 1] * y + g.uni[o + r + 3])
}
const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** Ride the line for a while, then crash: hold an edge until it goes, or throw the board onto the other one. */
function crash(seed: number, metres: number, side: number, yank: boolean, mode: number) {
  start(g, seed, mode + RUN)
  const eye = g.uni.subarray(U.eye, U.eye + 3)
  let gone = false,
    fell = -1,
    far = 0,
    long = 0,
    drift = 0,
    cut = 0,
    faced: number[] | null = null,
    before: number[] | null = null
  for (let t = 0; t < 60 * 90; t++) {
    g.build(3)
    const h = g.hud
    gone ||= h.metres > metres && h.loose > 0.4
    const steer = h.metres < metres ? clamp(g.aim(13, true) * 3.2) : gone && yank ? -side : side
    g.observe(1 / 60, steer, 0, 0, 0.46, 'none')
    // How far the lens turns in this frame, in degrees. Practice then stands the rider up facing downhill, which is a cut.
    const facing = [...g.uni.subarray(U.basis + 8, U.basis + 11)]
    if (faced && g.hud.tumble > 0)
      cut = Math.max(cut, (2 * Math.asin(Math.min(apart(facing, faced) / 2, 1)) * 180) / Math.PI)
    faced = facing
    if (g.hud.tumble <= 0) {
      if (fell >= 0) break
      continue
    }
    if (fell < 0) fell = t
    const hips = at(0, 0.95)
    if (!g.uni.subarray(U.rider, U.rider + RIDER_BONES * 12).every(Number.isFinite)) far = Infinity
    far = Math.max(far, apart(hips, [...eye]))
    long = Math.max(long, apart(hips, at(16, 0)), apart(hips, at(2, 1.6)))
    // Two seconds after a crash that ends the run, nothing should still be moving.
    if (t - fell > 150) {
      if (before) drift = Math.max(drift, apart(hips, before) * 60)
      before = hips
    }
    if (t - fell > 200) break
  }
  return { fell: fell >= 0, far, long, drift, cut }
}

for (const [name, mode] of [
  ['a crash that ends the run', RIDING],
  ['a fall in practice', PRACTICE],
] as const)
  test(`the body stays whole and in the picture in ${name}`, () => {
    const all = []
    for (let i = 0; i < 48; i++)
      all.push(crash(4242 + (i % 6) * 7717, 40 + (i % 12) * 150, i % 2 ? 1 : -1, i % 4 < 2, mode))
    // The ride where a body once fell through the mountain.
    all.push(crash(4242, 1640, 1, true, mode))
    const falls = all.filter((c) => c.fell)
    const worst = (k: 'far' | 'long' | 'drift' | 'cut') => Math.max(...falls.map((c) => c[k]))
    console.log(
      `${name}: ${falls.length} falls, camera within ${worst('far').toFixed(1)} m, body within ${worst('long').toFixed(2)} m of the hips, ` +
        `moving ${quantile(falls.map((c) => c.drift)).toFixed(2)} m/s at rest, ${worst('drift').toFixed(2)} at most, camera turning ${worst('cut').toFixed(1)} degrees a frame`,
    )
    expect(falls.length).toBeGreaterThan(30)
    expect(worst('far')).toBeLessThan(11)
    expect(worst('long')).toBeLessThan(1.3)
    expect(worst('drift')).toBeLessThan(1)
    expect(worst('cut')).toBeLessThan(6)
  })
