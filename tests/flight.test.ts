import { expect, test } from 'bun:test'
import { BACK, E, FALL, FRONT, JUMP, M, RIDING, RUN, SPIN_LEFT, SPIN_RIGHT, TRAINING } from '../src/engine/module'
import { loadGame, clamp, start } from './ride'

const game = await loadGame()
const step = 1 / 120
function jump(turn = 0, when = 0, steer = 0, hold = false) {
  start(game, 4242, TRAINING + RUN + RIDING)
  const flight: Float32Array[] = []
  const events: number[] = []
  let exit = -1
  for (let i = 0; i < 720; i++) {
    game.build(3)
    game.build(3)
    const flag = (i === 344 ? JUMP : 0) | (i === 344 + when ? turn : 0)
    const free = flight.length > 0
    game.frame(step, free ? steer : 0, hold && free ? 1 : 0, flag, 1.6, 330, 1)
    events.push(...game.events.map((e) => e[0]))
    const p = game.motion().slice()
    if (p[M.air] > 0) {
      if (exit < 0) exit = i - 344
      flight.push(p)
    } else if (free) break
    if (game.hud.tumble > 0) break
  }
  expect(events.filter((e) => e === E.pop)).toHaveLength(1)
  expect(flight.length).toBeGreaterThan(30)
  return { flight, events, exit, h: game.hud }
}

test('airborne input cannot start a turn or add lift after a neutral release', () => {
  const free = jump()
  for (const flags of [JUMP, SPIN_RIGHT, BACK]) {
    const late = jump(flags, free.exit + 2)
    expect(late.flight.length).toBe(free.flight.length)
    for (const [i, p] of late.flight.entries()) {
      for (const field of [M.x, M.y, M.z, M.vx, M.vy, M.vz, M.work, M.flip_rate, M.spin_rate])
        expect(p[field]).toBe(free.flight[i][field])
    }
  }
})

test('there is no midair steering of the path in either direction', () => {
  const a = jump(SPIN_LEFT, 0, -1).flight
  const b = jump(SPIN_RIGHT, 0, 1).flight
  expect(a.length).toBe(b.length)
  for (const [i, p] of a.entries()) {
    for (const field of [M.x, M.y, M.z, M.vx, M.vy, M.vz, M.work]) expect(p[field]).toBe(b[i][field])
  }
})

// Fixed takeoff on the first shared approach. One sample can separate a
// loaded turn from an attempt to start it once the board has gone.
test('a tap on the snow, a late tap and an early wind up have distinct outcomes', () => {
  const free = jump()
  for (const advance of [-8, 0, free.exit - 1]) {
    const { flight, h, events } = jump(SPIN_RIGHT, advance)
    expect(h.how).toBe(0)
    expect(Math.abs(h.spin - Math.PI)).toBeLessThan(0.1)
    expect(events).toContain(E.trick)
    expect(flight[0][M.yaw_l]).toBeGreaterThan(0)
    expect(flight[0][M.pitch_l]).toBe(0)
  }
  expect(jump(SPIN_RIGHT, free.exit).flight[0][M.yaw_l]).toBe(0)
  expect(jump(SPIN_RIGHT, -48).flight[0][M.yaw_l]).toBe(0)
  const grab = jump(0, 0, 0, true)
  expect(grab.events).toContain(E.skid)
  expect(grab.h.how).toBe(0)
  for (const flag of [BACK, FRONT, BACK | SPIN_RIGHT]) {
    const { h, events } = jump(flag)
    expect(h.how).toBe(FALL.landing)
    expect(events).toContain(E.crash)
    expect(events).not.toContain(E.trick)
  }
})

function lip(flag = 0, request = -1, dt = step, steer = 0, seed = 4242) {
  start(game, seed, TRAINING + RUN + RIDING)
  const flight: Float32Array[] = []
  const events: number[] = []
  let exit = -1,
    prior: Float32Array | undefined
  for (let i = 0; i < Math.floor(20 / dt); i++) {
    game.build(3)
    game.build(3)
    game.frame(dt, flight.length ? steer : clamp(game.aim(13, true) * 3.2), 0, i === request ? flag : 0, 1.6, 330, 1)
    events.push(...game.events.map((e) => e[0]))
    const p = game.motion().slice()
    if (p[M.air] > 0) {
      if (exit < 0) exit = i
      flight.push(p)
    } else if (exit >= 0) break
    else prior = p
    if (game.hud.tumble > 0) break
  }
  return { exit, prior, flight, events, h: game.hud }
}

for (const hz of [30, 60, 90, 120, 144]) {
  test('release off a lip conserves both angular momenta at ' + hz + ' Hz', () => {
    const dt = 1 / hz
    const free = lip(0, -1, dt)
    expect(free.flight.length).toBeGreaterThan(hz)
    expect(free.events).not.toContain(E.pop)
    expect(free.prior?.[M.normal]).toBe(0)
    const flag = hz === 90 || hz === 144 ? FRONT : BACK
    const attempt = lip(flag, free.exit - Math.round(0.1 * hz), dt)
    const row = attempt.flight,
      first = row[0]
    expect(attempt.events).toContain(E.trick)
    expect(attempt.h.how).toBe(0)
    expect(attempt.h.skid).toBe(0)
    expect(row.length).toBe(free.flight.length)
    expect(Math.abs(attempt.h.flip)).toBeLessThan(10.2 * dt)
    expect(first[M.pitch_l] * (flag === FRONT ? -1 : 1)).toBeGreaterThan(0)
    let residual = 0,
      fastest = 0,
      difference = 0
    for (const [i, p] of row.entries()) {
      residual = Math.max(
        residual,
        Math.abs(p[M.yaw_l] - first[M.yaw_l]),
        Math.abs(p[M.pitch_l] - first[M.pitch_l]),
        Math.abs(p[M.spin_i] * p[M.spin_rate] - first[M.yaw_l]),
        Math.abs(p[M.flip_i] * p[M.flip_rate] - first[M.pitch_l]),
      )
      fastest = Math.max(fastest, Math.hypot(p[M.spin_rate], p[M.flip_rate]))
      for (const field of [M.x, M.y, M.z, M.vx, M.vy, M.vz, M.work])
        difference = Math.max(difference, Math.abs(p[field] - free.flight[i][field]))
      expect(p[M.normal]).toBe(0)
    }
    expect(residual).toBeLessThan(0.00001)
    expect(difference).toBe(0)
    expect(fastest).toBeLessThanOrEqual(10.20001)
    expect(fastest).toBeGreaterThan(1.6 * Math.abs(first[M.flip_rate]))
    expect(fastest).toBeGreaterThan(1.6 * Math.abs(row[row.length - 1][M.flip_rate]))
    if (hz === 120) {
      // A late tap with the board still in the top layer cannot create an impulse.
      const late = lip(JUMP | BACK, free.exit - 1, dt)
      expect(late.events).not.toContain(E.pop)
      expect(late.flight[0][M.pitch_l]).toBe(0)
    }
  })
}
