import { describe, expect, test } from 'bun:test'
import type { Archive } from '../src/engine/fox-archive'
import { FoxBest } from '../src/engine/fox-best'
import { Ghost, FoxRecording, encodeRide, decodeRide } from '../src/engine/fox-ghost'
import { FOX_RUNS } from '../src/engine/isola'
import { U } from '../src/engine/module'
import { made } from './hill'
import { foxRider } from './fox'

const rider = made ? await foxRider(FOX_RUNS[0]) : null
function memory() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem(k: string, v: string) {
      data.set(k, v)
    },
  }
}

describe.skipIf(!made)('a ghost of the best fox run', () => {
  test('the board and body follow the recorded clock across a moving origin', () => {
    const { game, begin, step } = rider!
    const record = new FoxRecording()
    begin()
    for (let i = 0; i < 240; i++) step()
    const { uni, hud } = game
    record.sample({ ...hud, clock: 0 }, uni)
    record.sample({ ...hud, clock: 1, x: hud.x + 4, y: hud.y - 2, z: hud.z - 2 }, uni)
    const clip = record.finish()!
    const back = decodeRide(encodeRide(clip))
    expect(back).toEqual(clip)
    const ghost = new Ghost()
    ghost.load(back, true)
    const view = uni.slice()
    // Move the origin while leaving the eye fixed in world coordinates.
    for (const i of [0, 1, 2]) {
      view[U.org + i] += 10
      view[U.eye + i] -= 10
    }
    for (const t of [0, 0.5, 0.5, 0.9, 1, 0]) {
      ghost.frame({ ...hud, clock: t, x: hud.x - 4 }, view)
      expect(ghost.opacity).toBeGreaterThan(0)
      for (const [j, delta] of [4, -2, -2].entries()) {
        const k = 192 + j * 4 + 3
        expect(ghost.body[k]).toBeCloseTo(uni[U.rider + k] + delta * t - 10, 2)
      }
      expect(ghost.body.every(Number.isFinite)).toBe(true)
      // The torso keeps its pose. The ghost is more than a board moving down the slope.
      for (let j = 0; j < 12; j++)
        if (j % 4 !== 3) expect(Math.abs(ghost.body[j] - uni[U.rider + j])).toBeLessThan(0.06)
    }
    for (const [clock, away] of [
      [0, 0],
      [0.5, 130],
      [2, 4],
    ]) {
      ghost.frame({ ...hud, clock, x: hud.x + away }, view)
      expect(ghost.opacity).toBe(0)
    }
    ghost.load(back)
    ghost.frame({ ...hud, clock: 0.5, x: hud.x - 4 }, view)
    expect(ghost.opacity).toBe(0)
  })

  test('a replay tracks the turns without changing the score or taking a bird', () => {
    const { game, begin, follow } = rider!
    const storage = memory()
    function ride(record: boolean) {
      const best = new FoxBest(storage)
      best.begin(FOX_RUNS[0].id, !record)
      begin()
      let frames = 0,
        worst = 0
      const result = follow(12.5, () => {
        const h = game.hud,
          u = game.uni
        best.step(h, u)
        if (!record) {
          // Look from a board three metres to the side. Two identical
          // rides would otherwise hide the ghost for the whole run.
          const { ghost } = best
          ghost.frame({ ...h, x: h.x - 3 }, u)
          if (ghost.opacity) {
            const d = [3, 7, 11].map((j) => u[U.rider + 192 + j] - ghost.body[192 + j])
            worst = Math.max(worst, Math.hypot(...d))
            frames++
          }
        }
        const { fox } = game.way
        return [fox.x, fox.z]
      })
      expect(result.reached).toBe(true)
      if (!record) {
        expect(frames).toBeGreaterThan(8000)
        expect(worst).toBeLessThan(0.025)
      }
      const { score } = best.finish(game.hud.score)
      return { ...result, score }
    }
    const first = ride(true)
    expect(ride(false)).toEqual(first)
  })

  test('a very long pause on the slope still leaves room for the last turn', () => {
    const { game, begin } = rider!
    begin()
    const { hud, uni } = game
    const record = new FoxRecording()
    for (let i = 0; i <= 7200; i++) record.sample({ ...hud, clock: i / 10 }, uni)
    const text = encodeRide(record.finish()!)
    expect(text.length).toBeLessThan(400000)
    const ghost = new Ghost()
    ghost.load(decodeRide(text), true)
    for (const clock of [0, 360, 719]) {
      ghost.frame({ ...hud, clock, x: hud.x - 4 }, uni)
      expect(ghost.opacity).toBeGreaterThan(0)
    }
    record.reset()
    expect(record.finish()).toBeNull()
  })

  test('a lower score or tie keeps the old best, even on another visit', () => {
    const { game, begin, step } = rider!
    const store = memory()
    const id = FOX_RUNS[0].id
    const ride = (score: number, lean: number) => {
      const best = new FoxBest(store)
      best.begin(id, true)
      begin()
      for (let i = 0; i < 300; i++) {
        step(lean)
        best.step(game.hud, game.uni)
      }
      return best.finish(score)
    }
    expect(ride(550, 0.2)).toMatchObject({ best: 550, record: true })
    const first = new Map(store.data)
    expect(first.size).toBe(2)
    expect(ride(390, 0.3)).toMatchObject({ best: 550, record: false })
    expect(ride(550, -0.2)).toMatchObject({ best: 550, record: false })
    expect(store.data).toEqual(first)
    expect(ride(600, -0.1)).toMatchObject({ best: 600, record: true })
    expect(store.data).not.toEqual(first)
    const best = new FoxBest(store)
    best.begin(id, true)
    expect(best.ghost.on).toBe(true)
    best.leave()
    expect(best.ghost.ready).toBe(false)
    best.begin(FOX_RUNS[1].id, true)
    expect(best.ghost.ready).toBe(false)
    best.begin(id, false)
    expect(best.ghost.ready).toBe(true)
    expect(best.ghost.on).toBe(false)
  })

  test('storage failure leaves this page with a playable best', () => {
    const { game, begin, step } = rider!
    const best = new FoxBest({
      getItem() {
        throw Error('private')
      },
      setItem() {
        throw Error('private')
      },
    })
    const id = FOX_RUNS[0].id
    for (const score of [400, 100]) {
      best.begin(id, true)
      begin()
      for (let i = 0; i < 90; i++) {
        step()
        best.step(game.hud, game.uni)
      }
      expect(best.finish(score).best).toBe(400)
      expect(best.ghost.ready).toBe(true)
    }
    best.begin(id, true)
    expect(best.ghost.on).toBe(true)
  })

  test('a full mountain of ghosts leaves the small scorecards in local storage', () => {
    const { game, begin, step } = rider!
    const store = memory()
    const rows = new Map<string, { score: number; bytes: Uint8Array<ArrayBuffer> }>()
    const archive: Archive = {
      read: (id, score) => (rows.get(id)?.score === score ? rows.get(id)?.bytes : null),
      keep(id, score, bytes) {
        rows.set(id, { score, bytes })
        return Promise.resolve()
      },
      close() {},
    }
    const best = new FoxBest(store, archive)
    begin()
    for (let i = 0; i < 80; i++) {
      const id = 'test-' + i
      best.begin(id, false)
      for (let j = 0; j < 20; j++) {
        step()
        best.step(game.hud, game.uni)
      }
      best.finish(i + 1, { points: [i + 1, 0, 0, 0], sections: [i + 1, 0, 0, 0], rolls: i % 3 })
    }
    expect(rows.size).toBe(80)
    expect([...store.data.values()].join('').length).toBeLessThan(20000)
    const next = new FoxBest(store, archive)
    for (let i = 0; i < 80; i++) {
      expect(next.begin('test-' + i, true)).toBe(i % 3)
      expect(next.ghost.on).toBe(true)
    }
    rows.get('test-1')!.bytes.fill(255)
    rows.get('test-2')!.score = 999
    const broken = new FoxBest(store, archive)
    expect(broken.info('test-1')).toEqual({ score: 2, ghost: false })
    expect(broken.info('test-2')).toEqual({ score: 3, ghost: false })
    expect(broken.info('test-3')).toEqual({ score: 4, ghost: true })
  })

  test('a new date replaces the daily ghost without replacing the line best', () => {
    const { game, begin, step } = rider!
    const store = memory()
    const best = new FoxBest(store)
    for (const id of ['one', 'daily-2027-01-01', 'daily-2027-01-02']) {
      best.begin(id, true)
      expect(best.ghost.on).toBe(false)
      begin()
      for (let j = 0; j < 20; j++) {
        step()
        best.step(game.hud, game.uni)
      }
      expect(best.finish(50).record).toBe(true)
    }
    const reload = new FoxBest(store)
    expect(reload.info('daily-2027-01-01')).toEqual({ score: 0, ghost: false })
    expect(reload.info('daily-2027-01-02')).toEqual({ score: 50, ghost: true })
    expect(reload.info('one')).toEqual({ score: 50, ghost: true })
  })

  test('a missing or damaged recording cannot pass for the best ride', () => {
    const { game, begin } = rider!
    begin()
    const rec = new FoxRecording()
    for (const clock of [0, 1]) rec.sample({ ...game.hud, clock }, game.uni)
    const bytes = rec.finish()!
    const head = new Float32Array(bytes.buffer)
    for (const raw of [null, {}, '!', encodeRide(bytes.subarray(0, bytes.length - 1)), 'A'.repeat(500000)])
      expect(decodeRide(raw)).toBeNull()
    head[head.length / 2] = 0
    expect(decodeRide(encodeRide(bytes))).toBeNull()
    head[head.length / 2] = 1
    head[1] = NaN
    expect(decodeRide(encodeRide(bytes))).toBeNull()
    const store = memory()
    store.setItem('japow-fox-score', '{"isola":520}')
    const best = new FoxBest(store)
    best.begin('isola', true)
    expect(best.ghost.ready).toBe(false)
    expect(best.finish(30)).toMatchObject({ best: 520, record: false })
    expect(best.ghost.ready).toBe(false)
  })
})
