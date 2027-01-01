// Enter a stop from a press, a turning press or a carve.
import { expect, test } from 'bun:test'
import { GRAB, M, U, PRACTICE, TRAINING, RUN, RIGHT_FOOT, FORWARD_STANCE, E } from '../src/engine/module'
import { POWDER_BOARD } from '../src/engine/mode'
import { loadGame, start } from './ride'
import { account } from './deck'
const g = await loadGame()
const base = PRACTICE + TRAINING + RUN
// Both ends of the board, the belt and helmet, then both knees
// and gloves. Measure changes relative to the rider's path.
const ends = [
  [17, 0.78, 0.05, 0],
  [18, -0.78, 0.05, 0],
  [16, 0, 0, 0],
]
const joints = [
  [0, 0, 0.893, 0],
  [2, 0, 1.55, -0.01],
  [8, 0.2419, 0.4842, 0.1571],
  [10, -0.2419, 0.4842, 0.1571],
  [4, 0.532, 0.974, 0.178],
  [6, -0.532, 0.974, 0.178],
]
function brake(hz: number, load: number, age: number, side: number, mode: number, turn = 0) {
  start(g, 4242, mode)
  let previous: number[][] = [],
    peak = 0,
    tips = 0,
    from = 0,
    sweep = 0,
    first = 0,
    rest = 0,
    bite = 0,
    fall = 0,
    score = 0,
    press = 0,
    loadGap = 0,
    work = 0,
    err = 0,
    spin = 0,
    roll = 0
  const startAt = Math.round(2.6 * hz)
  for (let i = 0; i < startAt + hz * 3.4; i++) {
    const t = (i - startAt) / hz
    const stop = t >= 0
    const set = t >= -age
    g.prepare()
    g.frame(
      1 / hz,
      stop ? (t < 0.14 ? side : 0) : set ? turn : 0,
      stop ? 2 : set ? load : 0,
      stop ? GRAB : 0,
      1.8,
      320,
      1,
    )
    if (i < startAt - 1) continue
    const m = g.motion(),
      u = g.uni,
      h = g.hud
    const now = [...ends, ...joints].map(([b, x, y, z]) =>
      [0, 1, 2].map((k) => {
        const a = U.rider + b * 12 + 4 * k
        return u[U.org + k] + u[a] * x + u[a + 1] * y + u[a + 2] * z + u[a + 3] - m[M.x + k]
      }),
    )
    if (!stop) {
      from = h.spin
      press = h.press
      work = account(m)
      roll = m[M.roll]
    } else {
      now.forEach((v, j) => {
        const d = Math.hypot(...v.map((q, k) => q - previous[j][k]))
        if (j < 3) tips = Math.max(tips, d)
        if (t === 0) first = Math.max(first, d)
        peak = Math.max(peak, d)
      })
      sweep = Math.max(sweep, Math.abs(h.spin - from))
      if (g.events.some(([e]) => e === E.butter || e === E.pop || e === E.trick)) score++
      err = Math.max(err, Math.abs(account(m) - work))
      fall = Math.max(fall, h.tumble, h.air)
      if (t >= 1 && t < 1.3) bite = Math.max(bite, Math.abs(m[M.roll]))
      if (t > 1) loadGap = Math.max(loadGap, Math.abs(m[M.boot_front] - m[M.boot_rear]))
      if (t >= 3) rest = Math.max(rest, h.speed)
      spin = h.spin
    }
    previous = now
  }
  return { from, sweep, tips, press, roll, first, peak, bite, loadGap, fall, score, rest, spin, err }
}

for (const first of [base, base + RIGHT_FOOT + FORWARD_STANCE]) {
  for (const load of [2, 3])
    test('settle both ends of a press into a stop ' + first + '/' + load, () => {
      for (const [age, turn] of [
        [0.1, 0],
        [0.45, 0],
        [0.55, 0.72],
      ])
        for (const side of [-0.32, 0.32]) {
          const r = brake(120, load, age, side, first, turn)
          expect(r.press).toBeGreaterThan(0.38)
          expect(r.first).toBeLessThan(0.035)
          expect(r.tips).toBeLessThan(0.08)
          expect(r.peak).toBeLessThan(0.12)
          expect(r.bite).toBeGreaterThan(0.34)
          expect(r.err).toBeLessThan(0.02)
          expect(r.loadGap).toBeLessThan(0.001)
          expect(r.fall + r.score + r.rest).toBeLessThan(0.01)
        }
    })
  test('a stop catches the edge already under a turning press ' + first, () => {
    for (const turn of [-0.72, 0.72])
      for (const side of [-0.32, 0.32]) {
        const r = brake(120, 2, 0.55, side, first, turn)
        expect(Math.abs(r.from)).toBeGreaterThan(1.3)
        expect(r.sweep).toBeLessThan(0.16)
        expect(r.spin * r.from).toBeGreaterThan(0)
      }
  })
  test('a stop after a turn releases the carve ' + first, () => {
    for (const turn of [-0.93, 0.91])
      for (const side of [-0.32, 0.32]) {
        const r = brake(120, 0, 0.32, side, first, turn)
        expect(Math.abs(r.roll)).toBeGreaterThan(0.88)
        expect(r.peak).toBeLessThan(0.106)
        expect(r.bite).toBeGreaterThan(0.34)
        expect(r.fall + r.score + r.rest).toBeLessThan(0.01)
        expect(r.err).toBeLessThan(0.02)
      }
  })
  test('centre the stop between bindings even with both set back ' + first, () => {
    for (const side of [-0.32, 0.32]) {
      const r = brake(60, 0, 0, side, first + POWDER_BOARD)
      expect(r.bite).toBeGreaterThan(0.34)
      expect(r.loadGap).toBeLessThan(0.001)
    }
  })
}
