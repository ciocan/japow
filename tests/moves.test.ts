// The same action can arrive from a tap, a trick key or a replay.
import { expect, test } from 'bun:test'
import { RULES } from '../src/engine/mode'
import { BACK, E, FRONT, GRAB, JUMP, M, PRACTICE, RAIL_LINE, RIDING, SPIN_LEFT, SPIN_RIGHT } from '../src/engine/module'
import { rusutsu, mountain } from './hill'
import { loadGame, start } from './ride'

const game = await loadGame()

function tryMove(flag: number, steer: number, action: number, hz = 60) {
  start(game, 4242, RIDING + flag)
  const at = Math.round(1.25 * hz)
  let lean = 0,
    roll = 0,
    load = 0,
    popped = 0,
    yaw = 0,
    pitch = 0
  for (let i = 0; i < at + Math.round(0.52 * hz); i++) {
    if (i === at) {
      lean = game.hud.lean
      roll = game.motion()[M.roll]
      load = game.motion()[M.normal]
    }
    game.prepare()
    game.frame(1 / hz, i < at && i >= at - 0.4 * hz ? steer : 0, 0, i === at ? action : 0, 1.6, 330, 1)
    if (game.events.some(([e]) => e === E.pop)) popped++
    const m = game.motion()
    if (m[M.air] > 0) {
      yaw = Math.max(yaw, Math.abs(m[M.yaw_l]))
      pitch = Math.max(pitch, Math.abs(m[M.pitch_l]))
    }
  }
  return { lean, roll, load, popped, yaw, pitch, h: game.hud }
}

for (const mode of ['play', 'practice', 'old', 'edge', 'course'] as const) {
  for (const side of [-1, 1]) {
    test('a carve discards the jump and the flick on ' + mode + ' ' + side, () => {
      const flags = RULES[mode].flag
      const carve = tryMove(flags, 0.92 * side, 0)
      expect(carve.load).toBeGreaterThan(0.5)
      expect(carve.lean * side).toBeGreaterThan(0.6)
      expect(carve.roll * side).toBeGreaterThan(0.6)
      for (const request of [JUMP, JUMP | SPIN_LEFT, JUMP | BACK]) {
        const attempt = tryMove(flags, 0.92 * side, request)
        expect(attempt.popped).toBe(0)
        expect(attempt.h).toEqual(carve.h)
      }
    })
  }
}

for (const hz of [30, 60, 120]) {
  test('the board must still be free to pop at extension at ' + hz + ' Hz', () => {
    start(game, 4242, RIDING + RULES.practice.flag)
    const at = Math.round(hz * 1.25)
    let popped = 0,
      before = 0,
      after = 0,
      fresh = 0
    for (let i = 0; i < at + hz; i++) {
      if (i === at) before = game.motion()[M.roll]
      game.prepare()
      const elapsed = (i - at) / hz
      const lean = elapsed >= -0.065 && elapsed < 0.3 ? 1 : 0
      game.frame(
        1 / hz,
        lean,
        0,
        i === at ? JUMP | SPIN_LEFT : i === at + Math.round(0.76 * hz) ? JUMP : 0,
        1.6,
        330,
        1,
      )
      if (elapsed < 0.15) after = Math.max(after, game.motion()[M.roll])
      if (game.events.some(([e]) => e === E.pop)) {
        if (elapsed < 0.76 - 1 / hz) popped++
        else fresh++
      }
    }
    expect(before).toBeLessThan(0.6)
    expect(after).toBeGreaterThan(0.6)
    expect(popped).toBe(0)
    expect(fresh).toBe(1)
  })
}

test('opposite directions in the same frame cancel on each axis', () => {
  const jump = tryMove(RULES.practice.flag, 0, JUMP)
  expect(jump.popped).toBe(1)
  for (const flags of [SPIN_LEFT | SPIN_RIGHT, BACK | FRONT, BACK | FRONT | SPIN_RIGHT | SPIN_LEFT]) {
    expect(tryMove(RULES.practice.flag, 0, JUMP | flags)).toEqual(jump)
  }
})

test('holding the brake cancels both the takeoff and its stored turn', () => {
  start(game, 4242, RIDING + RULES.practice.flag)
  let fired = 0,
    angle = 0
  for (let i = 0; i < 195; i++) {
    const stopping = i >= 77 && i <= 118
    const action = i === 75 || i === 96 || i === 119 ? JUMP | SPIN_LEFT : 0
    game.prepare()
    game.frame(1 / 60, 0, stopping ? 2 : 0, action | (stopping ? GRAB : 0), 1.6, 330, 1)
    if (i === 118) angle = Math.abs(game.hud.spin)
    if (game.events.some(([e]) => e === E.pop)) fired++
  }
  expect(angle).toBeGreaterThan(1.0)
  expect(fired).toBe(0)
})

function land(extra: boolean) {
  start(game, 4242, RIDING + RULES.practice.flag)
  let fired = 0,
    airborne = 0
  for (let i = 0; i < 150; i++) {
    const flying = game.hud.air > 0
    if (flying) airborne++
    game.prepare()
    game.frame(1 / 60, 0, 0, i === 60 ? JUMP : flying && extra ? JUMP | SPIN_RIGHT : 0, 1.6, 330, 1)
    if (game.events.some(([e]) => e === E.pop)) fired++
  }
  return { fired, airborne }
}

test('a command in the last frame of a jump cannot start a second one', () => {
  const clean = land(false)
  expect(clean.fired).toBe(1)
  expect(clean.airborne).toBeGreaterThan(10)
  expect(land(true)).toEqual(clean)
})

for (const [hill, name] of [
  [rusutsu, 'Rusutsu'],
  [await mountain('hirafu'), 'Hirafu'],
] as const) {
  for (const side of [-1, 1]) {
    test.skipIf(!hill.made)('a loaded edge on ' + name + ' ' + side, () => {
      const g = hill.ride
      g.startHill()
      let deep = 0,
        fired = 0
      for (let i = 0; i < 60 * 20; i++) {
        const turn = g.hud.speed > 8 || deep > 0
        if (turn && g.hud.lean * side > 0.68 && g.motion()[M.normal] > 0.5 && g.hud.air === 0) deep++
        g.fillHill()
        g.frame(1 / 60, turn ? 0.93 * side : 0, 0, deep === 1 ? JUMP | SPIN_LEFT : 0, 1.6, 330, 1)
        if (g.events.some(([e]) => e === E.pop)) fired++
        if (deep > 15 || fired > 0) break
      }
      expect(fired).toBe(0)
      expect(deep).toBeGreaterThan(15)
    })
  }
  test.skipIf(!hill.made)('no jump waits behind the chair on ' + name, () => {
    const g = hill.ride
    const ramp = hill.resort.names.find((n) => n.lift)!
    g.startHill(ramp.from.x, ramp.from.z, ramp.from.dir)
    g.setLifts(0, true)
    let seated = 0,
      off = 0,
      fired = 0
    for (let i = 0; i < 2700 && off < 42; i++) {
      const chair = g.hud.chair >= 0
      if (chair && ++seated === 137) g.skipLift()
      g.fillHill()
      g.frame(1 / 60, 0, 0, chair ? JUMP | SPIN_RIGHT : 0, 1.6, 330, 1)
      if (g.events.some(([e]) => e === E.pop)) fired++
      if (seated && g.hud.chair < 0) off++
    }
    expect(off).toBe(42)
    expect(fired).toBe(0)
  })
}

for (const hold of [2, 3]) {
  test('release the carve before rolling onto one boot ' + hold, () => {
    start(game, 4242, RIDING + RULES.practice.flag)
    let flat = 0
    for (let i = 0; i < 140; i++) {
      game.prepare()
      game.frame(1 / 60, i < 40 || i >= 85 ? 0 : 0.93, i >= 68 ? hold : 0, 0, 1.6, 330, 1)
      if (i >= 68 && i < 85) {
        expect(game.hud.press).toBe(0)
        expect(game.hud.lean).toBeGreaterThan(0.6)
      }
      if (i > 85) flat = Math.max(flat, game.hud.press)
    }
    expect(flat).toBeGreaterThan(0.95)
  })
}

for (const state of ['skid', 'tumble'] as const) {
  test('a tap while recovering from a ' + state + ' cannot wait for the next contact', () => {
    start(game, 4242, PRACTICE + RULES.practice.flag)
    let attempts = 0,
      pops = 0,
      recovered = 0
    for (let i = 0; i < 830; i++) {
      const h = game.hud
      const first = state === 'skid' ? JUMP : JUMP | BACK
      const trying = h[state] > 0
      if (trying) attempts++
      else if (attempts) recovered++
      const hold = state === 'skid' && !attempts && h.air > 0 ? 1 : 0
      game.prepare()
      game.frame(1 / 120, 0, hold, i === 344 ? first : trying ? JUMP | SPIN_LEFT : 0, 1.6, 330, 1)
      if (game.events.some(([e]) => e === E.pop)) pops++
      if (recovered > 45) break
    }
    expect(attempts).toBeGreaterThan(0)
    expect(recovered).toBeGreaterThan(45)
    expect(pops).toBe(1)
  })
}

test('the brake cannot drive a rail pop, a fresh tap can', () => {
  start(game, 4242, RIDING + RULES.practice.flag + RAIL_LINE)
  let early = 0,
    fired = 0,
    rail = 0
  for (let i = 0; i < 720; i++) {
    const on = game.hud.grind > 0
    if (on) rail++
    const clash = on && rail < 8
    game.prepare()
    game.frame(1 / 60, 0, clash ? 2 : 0, clash ? JUMP | GRAB : on && rail === 14 ? JUMP : 0, 1.6, 330, 1)
    if (game.events.some(([e]) => e === E.pop)) {
      if (rail === 14) fired++
      else early++
    }
    if (fired || early) break
  }
  expect(early).toBe(0)
  expect(fired).toBe(1)
})

for (const side of [-1, 1]) {
  test('the same rule in switch on edge ' + side, () => {
    start(game, 4242, RIDING + RULES.practice.flag)
    let popped = 0
    for (let i = 0; i < 184; i++) {
      if (i === 159) {
        expect(Math.cos(game.hud.spin)).toBeLessThan(-0.9)
        expect(game.hud.lean * side).toBeGreaterThan(0.6)
        expect(game.hud.air).toBe(0)
        expect(game.hud.skid).toBe(0)
      }
      game.prepare()
      game.frame(
        1 / 60,
        i >= 135 && i < 159 ? 0.95 * side : 0,
        0,
        i === 72 ? JUMP | SPIN_LEFT : i === 159 ? JUMP | FRONT : 0,
        1.6,
        330,
        1,
      )
      if (game.events.some(([e]) => e === E.pop)) popped++
    }
    expect(popped).toBe(1)
  })
}
