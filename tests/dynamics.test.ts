// Practice uses the same fixed input format on both sides of each edge change.
import { expect, test } from 'bun:test'
import { E, FALL, JUMP, LAB, M, SPIN_LEFT, OVER, PRACTICE, RIDING, RUN, TRAINING } from '../src/engine/module'
import { clamp, loadGame, quantile, seedOf, start } from './ride'

const game = await loadGame()

function tick(steer: number, dt = 1 / 60) {
  game.build(3)
  game.build(3)
  game.frame(dt, steer, 0, 0, 1.6, 330, 1)
  return game.motion()
}

for (const reaction of ['save', 'hold', 'yank']) {
  test('a practice skid with falls enabled gives time to ' + reaction, () => {
    start(game, 4242, LAB + TRAINING + RIDING)
    let skid = -1,
      warning = -1,
      signal = -1,
      side = 1,
      saved = -1,
      fallen = -1
    let feather = 0,
      grip = 0,
      drift = 0
    for (let i = 0; i < 800; i++) {
      const h = game.hud
      if (i < 600) side = h.u > 0 ? -1 : 1
      const sent = skid >= 0 && i >= skid + 12
      const steer =
        i < 600
          ? clamp((clamp(-h.u * 0.06, -0.8, 0.8) - h.dir) * 2, -0.5, 0.5)
          : !sent
            ? side
            : reaction === 'save'
              ? 0
              : reaction === 'hold'
                ? side
                : -side
      const p = tick(steer)
      if (i > 600 && p[M.wear] >= 0.65 && warning < 0) warning = i
      if (i > 600 && game.hud.skid > 0 && signal < 0) signal = i
      if (i > 600 && p[M.wear] > 0.3 && !h.skid && Math.abs(p[M.demand]) > p[M.grip]) {
        feather++
        grip = Math.max(grip, Math.abs(p[M.lateral]))
        drift = Math.max(drift, Math.abs(p[M.drift]))
      }
      for (const [code] of game.events) {
        if (code === E.skid && skid < 0) skid = i
        if (code === E.save) saved = i
        if (code === E.crash) fallen = i
      }
      if (game.hud.mode === OVER || saved >= 0) break
    }
    expect(warning).toBeGreaterThan(600)
    expect(skid - warning).toBeGreaterThan(6)
    expect(skid).toBe(signal)
    expect(feather).toBeGreaterThan(0)
    expect(drift).toBeGreaterThan(0)
    expect(grip).toBeGreaterThan(0)
    if (reaction === 'save') {
      expect(saved - skid).toBeGreaterThan(12)
      expect(game.hud.saves).toBe(1)
      expect(game.hud.mode).toBe(RIDING)
      expect(fallen).toBe(-1)
    } else {
      expect(saved).toBe(-1)
      expect(fallen - skid).toBeGreaterThanOrEqual(12)
      expect(game.hud.how).toBe(reaction === 'yank' ? FALL.edge : FALL.wash)
    }
  })
}

const account = (p: Float32Array) =>
  0.5 * (p[M.vx] ** 2 + p[M.vy] ** 2 + p[M.vz] ** 2) +
  9.81 * p[M.y] +
  p[M.stored] +
  p[M.wind] +
  p[M.snow] +
  p[M.damper] +
  p[M.brake] +
  p[M.impact] +
  p[M.brush] -
  p[M.work]

// Flat approach to the first feature. Use actual velocities, including their
// vertical components, and the acceleration after the grip and radius limits.
for (const seed of [4242, 125, 1337, 987, 256]) {
  test('a linked practice line balances gravity, snow and the four loads on ' + seed, () => {
    start(game, seed, TRAINING + RUN + PRACTICE)
    const turns: number[][] = [[], []]
    let last: Float32Array | undefined
    let largest = 0,
      closure = 0,
      shift = 0,
      sawLead = false,
      inAir = 0
    for (let i = 0; i < 400; i++) {
      const steer = (Math.floor((i + 20) / 52) % 2 ? -1 : 1) * 0.54
      const p = tick(steer)
      if (!p.every(Number.isFinite)) throw Error('Non-finite practice sample at ' + i)
      const n = p[M.normal]
      const boots = p[M.boot_front] + p[M.boot_rear]
      const total = p[M.load_nose] + p[M.load_front] + p[M.load_rear] + p[M.load_tail]
      largest = Math.max(largest, Math.abs(n - boots), Math.abs(total - n))
      shift = Math.max(shift, Math.abs(p[M.centre]))
      const lean = p[M.lean]
      if (p[M.roll] * lean < 0 && Math.abs(lean) > 0.1) sawLead = true
      if (p[M.air] > 0) inAir++
      if (n > 0 && Math.abs(lean) > 0.37 && Math.abs(p[M.roll]) > 0.22 && p[M.roll] * lean > 0) {
        turns[lean < 0 ? 0 : 1].push(p[M.lateral] / (n * Math.tan(lean)))
      }
      if (last) closure = Math.max(closure, Math.abs(account(last) - account(p)))
      last = p.slice()
    }
    expect(game.hud.how).toBe(0)
    expect(largest).toBeLessThan(0.001)
    expect(closure).toBeLessThan(0.02)
    expect(shift).toBeGreaterThan(0.03)
    expect(sawLead).toBe(true)
    expect(inAir).toBeLessThan(8)
    for (const group of turns) {
      expect(group.length).toBeGreaterThan(30)
      expect(Math.abs(quantile(group) - 1)).toBeLessThan(0.15)
    }
  })
}

// Cross the soft shoulder of the piste and return on a deep edge.
// The original board stayed at powder depth long after the change.
for (const hz of [30, 60, 90, 120, 144, 240]) {
  test('the board climbs back to the firm surface at ' + hz + ' Hz', () => {
    for (const switched of [false, true]) {
      start(game, seedOf(5), TRAINING + RUN + PRACTICE)
      let last: number | undefined,
        closure = 0,
        from = 0,
        laid = 0,
        off = 0,
        longest = 0,
        current = 0,
        marked = 0
      const depths: number[] = []
      for (let i = 0; i < 10 * hz; i++) {
        const j = (i * 60) / hz,
          flags = switched && i === Math.round((hz * 72) / 60) ? JUMP | SPIN_LEFT : 0,
          steer = j < 154 ? 0 : Math.floor((j - 154) / 63) % 2 === 0 ? 0.92 : -0.92
        game.build(6)
        game.frame(1 / hz, steer, 0, flags, 0.46, 300, 1)
        const h = game.hud,
          p = game.motion()
        const e = account(p)
        if (last !== undefined && j > 165) closure = Math.max(closure, Math.abs(e - last))
        last = e
        if (j < 320) continue
        if (h.tumble || h.grind) throw Error('interrupted approach')
        if (h.groom < 0.65) {
          if (p[M.compression] > 0.12) from = h.metres
          marked = 0
        }
        if (!from || h.groom < 0.96) continue
        if (!marked) marked = h.metres
        if (h.air) off++
        const deep = p[M.compression]
        if (h.metres - marked >= 2.2) {
          depths.push(deep)
          if (h.laid > 0.85) laid++
        }
        current = deep > 0.048 ? current + 1 / hz : 0
        longest = Math.max(longest, current)
      }
      expect(closure).toBeLessThan(0.02)
      expect(laid).toBeGreaterThan(hz * 0.2)
      expect(off).toBe(0)
      // The firm spring yields 18 mm at rest. Allow the extra pressure
      // in the turn for another two metres after the surface change.
      expect(longest).toBeLessThan(0.12)
      expect(Math.max(...depths)).toBeLessThan(0.035)
      expect(quantile(depths)).toBeGreaterThan(0.011)
      expect(quantile(depths)).toBeLessThan(0.023)
    }
  })
}
