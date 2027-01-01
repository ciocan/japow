// The server decides scores by riding a recording again. This plays runs the way src/engine/game.ts does, at several
// frame rates and with thumbs and keys, and checks that the replay of each one, packed and unpacked, ends the same.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { RANKED } from '../src/engine/mode'
import { FRONT, OVER } from '../src/engine/module'
import { MAX_FRAMES, pack, Recorder, unpack } from '../src/engine/recording'
import { clamp, dice, loadGame, start } from './ride'

setDefaultTimeout(30_000)
const page = await loadGame(),
  server = await loadGame()

/** Play one run as the page would, on a screen of `hz`, and return what it recorded and how it ended. */
function played(n: number, hz: number, keys: boolean) {
  const r = dice(n * 7919 + hz),
    seed = Math.floor(r() * 1e9),
    recorder = new Recorder(page)
  start(page, seed, RANKED)
  let steer = 0,
    slow = 0
  for (let t = 0; t < hz * 240; t++) {
    const h = page.hud,
      // Displays are never quite even, and now and then a frame is dropped. A fall plays in slow motion.
      real = Math.min((1 + (r() - 0.5) * 0.04 + (r() < 0.01 ? 1 : 0)) / hz, 0.05),
      dt = real * (1 - 0.7 * Math.min(slow / 0.25, 1))
    slow = Math.max(slow - real, 0)
    let want = clamp(page.aim(h.speed * 0.7, n % 2 === 0) * 3 + (r() - 0.5) * 0.1)
    if (h.skid > 0) want = 0
    else if (h.wear > 0.85) want = clamp(want, -0.6, 0.6)
    // Nobody rides for ever.
    if (t > hz * (20 + (n % 5) * 14)) want = 1
    if (keys) want = Math.abs(want) < 0.25 ? 0 : Math.sign(want)
    steer += (want - steer) * (1 - Math.exp(-(keys ? 11 : 40) * dt))
    const flags = h.air > 0 && r() < 0.02 ? FRONT : r() < 0.004 ? 1 : 0,
      hold = r() < 0.01 ? 1 : 0
    page.prepare()
    // The size of the window and the level of detail must not matter to the ride.
    page.frame(dt, steer, hold, flags, 0.4 + (n % 4) * 0.5, 60 + (n % 3) * 150, 0.3 + (n % 2), recorder.at)
    if (page.hud.mode === OVER && slow === 0 && h.mode !== OVER) slow = 0.42
    if (page.hud.mode === OVER && page.hud.clock > 0.75) break
  }
  return { seed, moves: recorder.moves!, end: page.hud }
}

const SCREENS = [60, 120, 90, 50] as const
for (const keys of [false, true])
  test(`a replay ends like the run it came from, with ${keys ? 'keys' : 'a thumb'}`, async () => {
    let falls = 0,
      frames = 0
    const runs = Array.from({ length: 16 }, (_, i) => played(i + 1, SCREENS[i % 4], keys)),
      packed = await Promise.all(runs.map((run) => pack(page, run.moves))),
      moves = await Promise.all(packed.map((bytes) => unpack(server, bytes)))
    for (const [i, run] of runs.entries()) {
      expect(moves[i]).toEqual(run.moves)
      const again = server.replay(run.seed, RANKED, moves[i])
      expect([again.score, again.metres, again.how, again.flock]).toEqual([
        run.end.score,
        run.end.metres,
        run.end.how,
        run.end.best,
      ])
      expect(again.frames).toBe(run.moves.length / 4)
      if (again.ended) falls++
      frames += again.frames
      expect(packed[i].length).toBeLessThan(run.moves.length / 2)
    }
    console.log(`${keys ? 'keys' : 'thumb'}: 16 runs, ${frames} frames, ${falls} falls`)
    expect(falls).toBe(16)
  })

test('the ride is given the same numbers on both sides', () => {
  // Recording divides in 64 bits and hands over 32. Replay divides in 32.
  for (let k = 5; k <= 500; k++) expect(Math.fround(k / 1e4)).toBe(Math.fround(Math.fround(k) / Math.fround(1e4)))
  for (let k = -127; k <= 127; k++) expect(Math.fround(k / 127)).toBe(Math.fround(Math.fround(k) / Math.fround(127)))
})

test('rounding a time step does not slow the clock', () => {
  const recorder = new Recorder(page)
  let real = 0,
    given = 0
  for (let i = 0; i < 6000; i++) {
    const dt = 1 / 144 + (i % 7) * 1e-5
    real += dt
    given += recorder.take(dt, 0, 0, 0).dt
  }
  expect(Math.abs(real - given)).toBeLessThan(2e-4)
})

test('a changed recording earns what its own moves earn', () => {
  const run = played(2, 60, false),
    moves = run.moves.slice()
  const middle = Math.floor(moves.length / 8)
  for (let i = middle; i < middle + 60; i++) moves[i * 4 + 2] = 90
  const again = server.replay(run.seed, RANKED, moves)
  expect(again.score).not.toBe(run.end.score)
  // Cut short, it never falls. With more on the end, the rest is ignored.
  expect(server.replay(run.seed, RANKED, run.moves.slice(0, middle * 4)).ended).toBe(false)
  const longer = new Uint8Array(run.moves.length * 2)
  longer.set(run.moves)
  longer.set(run.moves, run.moves.length)
  expect(server.replay(run.seed, RANKED, longer).score).toBe(run.end.score)
})

test('the previous plain recording format still works in both directions', async () => {
  const moves = new Uint8Array([255, 255, 255, 5, 0, 0, 1, 7, 0, 0, 128, 0, 254, 255, 0, 3])
  const plain = new Uint8Array([0, 255, 1, 0, 254, 255, 0, 0, 255, 255, 2, 127, 128, 5, 7, 0, 3])
  expect(page.columns(moves, false)).toEqual(plain.slice(1))
  expect(await unpack(server, plain)).toEqual(moves)
  expect(await unpack(server, await pack(page, moves))).toEqual(moves)
  await expect(pack(page, moves.subarray(1))).rejects.toThrow('not a recording')
})

test('what is not a recording is turned away', async () => {
  const bad = [[], [7, 1, 2], [0], [0, 1, 2, 3], [1], [1, 255, 255, 255, 255]]
  await Promise.all(bad.map((bytes) => expect(unpack(server, new Uint8Array(bytes))).rejects.toThrow()))
  // A small file that grows into a huge one stops at the limit.
  const bomb = await pack(page, new Uint8Array(MAX_FRAMES * 4 + 4))
  expect(bomb.length).toBeLessThan(5000)
  await expect(unpack(server, bomb)).rejects.toThrow('too long')
  expect((await unpack(server, await pack(page, new Uint8Array(MAX_FRAMES * 4)))).length).toBe(MAX_FRAMES * 4)
})

test('a recording says how long it is and how jumpy the steering was', () => {
  const calm = new Recorder(page),
    wild = new Recorder(page)
  for (let i = 0; i < 600; i++) {
    calm.take(1 / 60, Math.sin(i / 30), 0, 0)
    wild.take(1 / 60, i % 4 < 2 ? 0.5 : 0.2, 0, 0)
  }
  expect(server.measure(calm.moves!).secs).toBeCloseTo(10, 2)
  expect(server.measure(calm.moves!).turns).toBeLessThan(1)
  expect(server.measure(wild.moves!).turns).toBeGreaterThan(25)
})

test('the recording stops at the limit and the next run starts with an empty clock', () => {
  const recorder = new Recorder(page)
  for (let i = 0; i < MAX_FRAMES; i++) recorder.take(1 / 60, 0, 0, 0)
  expect(recorder.moves?.length).toBe(MAX_FRAMES * 4)
  expect(recorder.take(0.01, -1, 1, 1).steer).toBe(-1)
  expect(recorder.moves).toBeNull()
  recorder.reset()
  expect(recorder.moves?.length).toBe(0)
  recorder.take(0.01, -1, 1, 1)
  expect(recorder.moves).toEqual(Uint8Array.of(100, 0, 129, 5))
})
