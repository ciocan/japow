// A ride that measures the board must see the same inputs, bones
// and events even when the page does not need a picture.
import { expect, test } from 'bun:test'
import { RANKED } from '../src/engine/mode'
import {
  CONTACT,
  COURSE,
  D,
  LAB,
  MOVE,
  OVER,
  PRACTICE,
  RIDING,
  RUN,
  TRAINING,
  RIDER_BONES,
  U,
  type Game,
} from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { liftData } from '../src/engine/resort'
import { rusutsu } from './hill'
import { loadGame, seedOf, start } from './ride'
import { safeTurn } from './waves'

const screen = await loadGame(),
  ride = await loadGame(),
  bare = await loadGame()

function bits(g: Game) {
  return new Uint32Array(g.uni.buffer, g.uni.byteOffset, g.uni.length)
}

function bytes(a: Float32Array | Int32Array) {
  return Buffer.from(a.buffer, a.byteOffset, a.byteLength)
}

function compare(mode?: number) {
  if (!Bun.env.JAPOW_WASM) expect(typeof ride.e.jp_observe).toBe('function')
  for (const g of [screen, ride, bare]) {
    if (mode === undefined) {
      g.loadHill(rusutsu.resort, liftData)
      g.startHill()
    } else start(g, seedOf(3), mode)
    g.uni.fill(0)
  }
  const a = bits(screen),
    b = bits(ride),
    c = bits(bare)
  // No track should be written on a ride that asks for none.
  bare.trail.fill(3)
  const match = (i: number, end: number, frame: number) => {
    for (; i < end; i++)
      if (a[i] !== b[i] || a[i] !== c[i]) throw new Error('frame ' + frame + ' differs at uniform ' + i)
  }
  for (let i = 0; i < 1220; i++) {
    const dt = i % 127 === 126 ? 0 : i % 3 === 0 ? 1 / 120 : 1 / 60
    const steer = 0.48 * Math.sin(i * 0.019)
    const flags = i % 191 === 131 ? 3 : 0
    const aspect = i < 580 ? 0.46 : 2.16
    const build = (g: Game) => (mode === undefined ? g.fillHill() : g.build(i % 2 === 0 ? 3 : 2))
    const done = build(screen)
    if (done !== build(ride) || done !== build(bare)) throw new Error('the mountains grew apart')
    // Only part of each list is active. Start the comparison
    // with the same empty space after the last entry.
    const draw = i % 113 === 112
    if (draw)
      for (const g of [screen, ride, bare]) {
        g.uni.fill(0)
        g.draws.fill(0)
        g.inst.fill(0)
        g.puffs.fill(0)
        g.patch.fill(0)
      }
    screen.frame(dt, steer, 1, flags, aspect, 300, 1)
    if (draw) ride.frame(dt, steer, 1, flags, aspect, 300, 1)
    else ride.observe(dt, steer, 1, flags, aspect, 'tracks')
    bare.observe(dt, steer, 1, flags, aspect, 'none')
    match(U.impact, U.impact + 3, i)
    match(U.hud, U.shade, i)
    match(U.eye, U.eye + 4, i)
    match(U.basis, U.basis + 12, i)
    match(U.org, U.org + 4, i)
    match(U.misc, U.misc + 4, i)
    match(U.rider, U.rider + RIDER_BONES * 12, i)
    if (draw) {
      for (const key of ['uni', 'draws', 'inst', 'patch', 'puffs'] as const) {
        expect(bytes(ride[key]).equals(bytes(screen[key]))).toBe(true)
      }
    }
  }
  expect(bytes(ride.trail).equals(bytes(screen.trail))).toBe(true)
  expect(ride.hud).toEqual(screen.hud)
  expect(bare.hud).toEqual(screen.hud)
  if (bare.e.jp_observe) {
    expect(bare.trail.every((v) => v === 3)).toBe(true)
    bare.frame(1 / 60, 0, 0, 0, 0.46, 300, 1)
    expect(bare.trail.includes(3)).toBe(false)
  }
}

test('the judge scores the recording without painting a snow texture', () => {
  const moves = new Uint8Array(120 * 4)
  for (let i = 0; i < 120; i++) moves[4 * i] = 167
  bare.trail.fill(3)
  const score = bare.replay(seedOf(3), RIDING + RUN + CONTACT, moves)
  expect(score.frames).toBe(120)
  if (bare.e.jp_observe) expect(bare.trail.every((v) => v === 3)).toBe(true)
})

test('the same spray, gates and fall score alike at both detail levels and without a picture', () => {
  const seed = 46
  for (const g of [screen, ride, bare]) start(g, seed, RANKED)
  const tape = new Recorder(screen)
  tape.reset()
  let wake = false
  for (let frame = 0; frame < 2400; frame++) {
    // Take the safe line into the powder. Hold one turn until a fall.
    const turn = screen.hud.metres > 330 ? 1 : frame ? safeTurn(screen) : 0
    const { dt, steer } = tape.take(1 / 60, turn, 0, 0)
    for (const g of [screen, ride, bare]) g.prepare()
    screen.frame(dt, steer, 0, 0, 0.46, 330, 1)
    ride.frame(dt, steer, 0, 0, 0.46, 90, 0.3)
    bare.observe(dt, steer, 0, 0, 0.46, 'none')
    for (let i = 0; i < screen.draws[D.puffs] * 12; i += 12) if (screen.puffs[i + 6] === 5) wake = true
    expect(ride.events).toEqual(screen.events)
    expect(bare.events).toEqual(screen.events)
    if (screen.hud.mode === OVER) break
  }
  const h = screen.hud
  expect(wake).toBe(true)
  expect(h.gates).toBeGreaterThan(0)
  expect(h.mode).toBe(OVER)
  expect(ride.hud).toEqual(h)
  expect(bare.hud).toEqual(h)
  const moves = tape.moves!
  expect(bare.replay(seed, RANKED, moves)).toEqual({
    ended: false,
    frames: moves.length / MOVE,
    metres: h.metres,
    score: h.score,
    how: h.how,
    flock: h.best,
  })
  // The judge needs no airborne snow. A first picture of the fall should find an empty pool.
  bare.frame(0, 0, 0, 0, 0.46, 330, 1)
  expect(bare.draws[D.puffs]).toBe(0)
})

for (const [name, mode] of [
  ['the gates', RIDING],
  ['the edge course', RIDING + LAB],
  ['the course', RIDING + COURSE],
  ['the first season', RIDING + RUN],
  ['practice', PRACTICE + TRAINING + RUN],
  ['a ranked run', RIDING + RUN + CONTACT],
] as const)
  test('read the same ride with and without a picture for ' + name, () => compare(mode))

test.skipIf(!rusutsu.made)('read the same ride with and without a picture at Rusutsu', () => compare())
