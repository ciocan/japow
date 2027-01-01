// The ride can decide a flip is lost while the board is still overhead.
// Check the rendered mesh, including the binding, curved tip and jacket.
import { expect, test } from 'bun:test'
import {
  BACK,
  CONTACT,
  D,
  E,
  FRONT,
  JUMP,
  PRACTICE,
  RIDING,
  RUN,
  SPIN_LEFT,
  TRAINING,
  TRAIL_N,
  U,
} from '../src/engine/module'
import { loadGame, start } from './ride'
import { snowAt } from './deck'
import { gapsToSnow, sampleSkin } from './skin'

const g = await loadGame()
const skin = sampleSkin(g, 0, true)

function cloud() {
  let n = 0,
    x = 0,
    z = 0,
    loose = 0,
    height = 0
  for (let j = 0; j < g.draws[D.puffs] * 12; j += 12) {
    const b = g.puffs
    if ((b[j + 6] === 4 || b[j + 6] === 1 || b[j + 6] === 0) && b[j + 4] < 0.069) {
      n++
      x += b[j]
      z += b[j + 2]
      if (b[j + 6] === 1) {
        height += Math.abs(b[j + 1] - snowAt(g, b[j], b[j + 2], false))
        loose++
      }
    }
  }
  return { n, x: x / (n || 1), z: z / (n || 1), height: loose ? height / loose : Infinity }
}

// The trail wraps every 32 metres.
function gap(i: number, at: number) {
  const d = ((i + 0.5) * 32) / TRAIL_N - at
  return d - Math.round(d / 32) * 32
}

// Only count newly cut snow.
function dent(x: number, z: number) {
  let closest = Infinity
  for (let k = 0; k < g.draws[D.rects]; k++) {
    const a = D.rects + 1 + 4 * k
    const [u, v, w, h] = g.draws.subarray(a, a + 4)
    for (let i = u; i < u + w; i++)
      for (let j = v; j < v + h; j++) {
        if (g.trail[(i + j * TRAIL_N) * 2] < -0.003) closest = Math.min(closest, Math.hypot(gap(i, x), gap(j, z)))
      }
  }
  return closest
}

for (const [part, hz, seed, takeoff, action, steer] of [
  ['nose', 60, 4242, 172, BACK, 0],
  ['nose', 120, 4242, 344, BACK, 0],
  ['tail', 240, 7892475, 573, FRONT, 0.7],
  ['tail graze', 240, 49641232, 617, FRONT, 0],
  ['shoulder', 240, 21788978, 630, BACK | SPIN_LEFT, 0],
  ['sleeve', 90, 22731211, 225, BACK | SPIN_LEFT, 0],
] as const) {
  test(`the first spray from a failed flip coincides with contact (${part}, ${hz} Hz)`, () => {
    start(g, seed, RUN + (seed === 4242 ? TRAINING + PRACTICE : RIDING + CONTACT))
    let struck = ''
    let open = 0,
      touch = -1,
      powder = -1,
      mark = -1,
      dust = -1,
      apart = Infinity,
      cut = Infinity,
      height = Infinity
    for (let i = 0; i < 5 * hz; i++) {
      g.prepare()
      g.frame(1 / hz, i > takeoff + 0.2 * hz ? steer : 0, 0, i === takeoff ? JUMP | action : 0, 1.6, 330, 1)
      if (!g.hud.tumble) continue
      const low = { x: 0, z: 0, gap: Infinity, part: '' }
      gapsToSnow(g, skin, low)
      if (!open) open = i
      if (touch < 0 && low.gap <= 0) {
        touch = i
        struck = low.part
      }
      const c = cloud()
      if (powder < 0 && c.n >= 50) {
        powder = i
        height = c.height
        apart = Math.hypot(c.x - low.x, c.z - low.z)
      }
      const d = dent(low.x, low.z)
      if (mark < 0 && d <= 2) {
        mark = i
        cut = d
      }
      if (dust < 0 && g.uni[U.misc] > 0.9) dust = i
      if (touch >= 0 && i >= touch + 2) break
    }
    expect(struck).toBe(part === 'nose' ? 'nose' : part.startsWith('tail') ? 'tail' : 'front arm')
    expect(open).toBeGreaterThan(takeoff)
    expect(powder).toBeGreaterThan(open)
    expect(touch - open).toBeGreaterThan(0.08 * hz)
    // The loose fit moves between joints. Allow one picture around first contact.
    expect(Math.abs(powder - touch)).toBeLessThanOrEqual(1)
    expect({ mark, dust }).toEqual({ mark: powder, dust: powder })
    expect(apart).toBeLessThan(0.2)
    expect(cut).toBeLessThan(0.1)
    // Loose grains start at the surface even if the boots are in the air.
    expect(height).toBeLessThan(0.02)
  })
}

test('rotating a paused phone holds a fall, and restarting clears the pending spray', () => {
  start(g, 4242, RUN + TRAINING + PRACTICE)
  for (let i = 0; i <= 207; i++) {
    g.prepare()
    g.frame(1 / 60, 0, 0, i === 172 ? JUMP | BACK : 0, 1.6, 330, 1)
  }
  expect(g.hud.tumble).toBeGreaterThan(0)
  for (const a of [390 / 844, 844 / 390, 1.6]) {
    g.frame(0, 0, 0, 0, a, 330, 1)
    expect(cloud().n).toBe(0)
    expect(g.uni[U.misc]).toBe(0)
  }
  start(g, 4242, RUN + TRAINING + PRACTICE)
  for (let i = 0; i < 20; i++) g.frame(1 / 60, 0, 0, 0, 1.6, 330, 1)
  expect(g.uni[U.misc]).toBe(0)
  expect(cloud().n).toBeLessThan(10)
})

test('a missed flip slows the picture at once but the phone pulses only when the tip lands', () => {
  const timing = g.reserve(g.e.jp_timing_size())
  start(g, 4242, RUN + CONTACT + RIDING)
  const pulses: number[] = [],
    falls: number[] = [],
    snow: number[] = []
  let slow = false
  for (let i = 0; i < 270; i++) {
    g.prepare()
    const dt = g.e.jp_elapsed(timing, 1000 / 60)
    if (i > 207 && dt < 1 / 80) slow = true
    g.frame(dt, 0, 0, i === 172 ? JUMP | BACK : 0, 1.6, 330, 1)
    if (g.events.some(([e]) => e === E.crash)) falls.push(i)
    if (g.uni[U.impact] > 0) {
      expect(cloud().n).toBeGreaterThanOrEqual(50)
      snow.push(i)
    }
    if (g.e.jp_feedback(timing, g.uni.byteOffset, g.uni.length, 1 / 60, 0) === -1) pulses.push(i)
  }
  expect(falls).toEqual([207])
  expect(slow).toBe(true)
  expect(snow).toHaveLength(1)
  expect(snow[0]).toBeGreaterThan(falls[0])
  expect(pulses).toEqual(snow)
})
