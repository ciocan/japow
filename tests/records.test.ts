import { expect, test } from 'bun:test'
import { SEASON } from '../src/engine/board'
import { Coach, LESSONS } from '../src/engine/coach'
import { equipment, OPENINGS, POWDER_BOARD, readMode, RULES } from '../src/engine/mode'
import { CONTACT, FALL, FORWARD_STANCE, RIGHT_FOOT, RUN, TRAINING, type Readout } from '../src/engine/module'
import {
  boast,
  dailySeed,
  dayName,
  NOTHING,
  reach,
  readRecords,
  settle,
  today,
  writeRecords,
  type Run,
} from '../src/engine/records'
import { loadGame } from './ride'
const page = await loadGame()

const ride = (over: Partial<Run> = {}): Run => ({
  score: 1000,
  metres: 500,
  how: FALL.wash,
  kmh: 80,
  flock: 2,
  day: null,
  ...over,
})

test('a change of board, foot or stance leaves the opening and rules alone', () => {
  const starts = new Set<number>()
  for (const { flag } of OPENINGS) {
    for (let i = 0; i < 8; i++) {
      const flags = equipment({ right: !!(i & 1), forward: !!(i & 2), powder: !!(i & 4) })
      expect(flags & RIGHT_FOOT).toBe(i & 1 ? RIGHT_FOOT : 0)
      expect(flags & FORWARD_STANCE).toBe(i & 2 ? FORWARD_STANCE : 0)
      expect(flags & POWDER_BOARD).toBe(i & 4 ? POWDER_BOARD : 0)
      const mode = RULES.practice.flag + flag
      expect(flags & mode).toBe(0)
      starts.add(flags + mode)
    }
  }
  expect(starts.size).toBe(8 * OPENINGS.length)
})

test('the address picks the game', () => {
  expect(readMode('')).toBe('play')
  expect(readMode('?utm_source=x')).toBe('play')
  expect(readMode('?practice')).toBe('practice')
  expect(readMode('?practice&edge=run')).toBe('practice')
  expect(readMode('?resort&practice')).toBe('resort')
  expect(RULES.practice.flag).toBe(RUN + TRAINING)
  expect(RULES.play.flag).toBe(RUN + CONTACT)
  expect(readMode('?old')).toBe('old')
  expect(readMode('?edge')).toBe('edge')
  expect(readMode('?edge=ask')).toBe('ask')
  expect(readMode('?edge=run')).toBe('run')
  expect(readMode('?edge=nonsense')).toBe('edge')
})

test('a run is measured against the best before it', () => {
  const one = settle(page, NOTHING, ride())
  expect(one.ending).toMatchObject({ first: true, best: 0, far: 0 })
  expect(one.records).toMatchObject({ best: 1000, far: 500, runs: 1 })
  const two = settle(page, one.records, ride({ score: 700, metres: 900 }))
  expect(two.ending).toMatchObject({ first: false, best: 1000, far: 500 })
  expect(two.records).toMatchObject({ best: 1000, far: 900, runs: 2 })
})

test('a daily mountain keeps its own best, for that day only', () => {
  const free = settle(page, NOTHING, ride({ score: 9000 })).records
  const first = settle(page, free, ride({ score: 300, day: '2026-12-26' }))
  expect(first.ending).toMatchObject({ first: true, best: 0 })
  expect(first.records).toMatchObject({ best: 9000, dayBest: 300, day: '2026-12-26' })
  const again = settle(page, first.records, ride({ score: 200, day: '2026-12-26' }))
  expect(again.ending).toMatchObject({ first: false, best: 300 })
  expect(again.records.dayBest).toBe(300)
  const tomorrow = settle(page, again.records, ride({ score: 100, day: '2026-12-27' }))
  expect(tomorrow.ending.first).toBe(true)
  expect(tomorrow.records).toMatchObject({ best: 9000, dayBest: 100, day: '2026-12-27' })
})

test('records survive another tab, blocked storage and bad data', () => {
  const kept = new Map<string, string>(),
    storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) }
  Object.assign(globalThis, { localStorage: storage })
  kept.set('japow-records', JSON.stringify({ best: 8000, runs: 18 }))
  expect(readRecords()).toEqual(NOTHING)
  expect(readRecords(NOTHING, 1)).toMatchObject({ best: 8000, runs: 18 })
  const mine = { ...NOTHING, best: 50, runs: 3 }
  expect(readRecords(mine)).toEqual(mine)
  writeRecords({ ...NOTHING, best: 9000, runs: 4 }) // from another tab
  expect(readRecords(mine)).toMatchObject({ best: 9000, runs: 4 })
  expect(readRecords(NOTHING, 1)).toMatchObject({ best: 8000, runs: 18 })
  expect(readRecords(NOTHING, SEASON + 1)).toEqual(NOTHING)
  for (const bad of ['null', '5', '"x"', '{', '[]']) {
    kept.set(`japow-records-${SEASON}`, bad)
    expect(readRecords(mine).best).toBe(bad === '[]' ? 0 : 50)
  }
  storage.getItem = () => {
    throw new Error('blocked')
  }
  expect(readRecords(mine)).toEqual(mine)
  Reflect.deleteProperty(globalThis, 'localStorage')
})

test('everyone who shares a date shares a mountain, and none comes back for years', () => {
  expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  expect(dayName('2026-01-05')).toBe('5 Jan')
  const from = Date.UTC(2026, 11, 26),
    seeds = Array.from({ length: 997 }, (_, i) => dailySeed(page, today(new Date(from + (i + 0.5) * 86_400_000))))
  expect(new Set(seeds).size).toBe(997)
  for (const s of seeds) expect(s >= 0 && s < 997 && Number.isInteger(s)).toBe(true)
})

test('the end screen says how close the great gate was', () => {
  expect(reach(840.7)).toBe('360 m short of the great gate')
  expect(reach(1199.9)).toBe('1 m short of the great gate')
  expect(reach(1200)).toBe('At the great gate')
  expect(reach(2400)).toBe('1,200 m past the great gate')
  const { ending } = settle(page, NOTHING, ride({ score: 12345, metres: 1300, day: '2026-12-26' }))
  expect(boast(ending)).toBe('Japow daily, 26 Dec: 12,345 points, 100 m past the great gate. https://japow.run')
})

/** A rider going gently down the middle. */
const calm = (over: Partial<Readout> = {}) =>
  ({ metres: 200, wear: 0, flock: 0, chain: 0, chunk: 0, saves: 0, ...over }) as Readout

test('the coach says one thing at a time, and stops once it has been learnt', () => {
  const counts: Record<string, number> = {},
    coach = new Coach(page, counts, () => true)
  const lean = LESSONS.find((l) => l.id === 'lean')!
  for (let run = 0; run < 6; run++) {
    coach.reset()
    const said = [coach.frame(calm({ metres: 10 }), 0.016), coach.frame(calm({ metres: 11, flock: 1 }), 0.016)]
    // The second lesson waits for the first to clear.
    expect(said).toEqual([run < 3 ? lean.touch : null, run < 3 || run > 5 ? null : 'Birds multiply your score'])
  }
  // The edge warning never waits.
  coach.reset()
  counts.birds = 0
  expect(coach.frame(calm({ flock: 1 }), 0.016)).toBe('Birds multiply your score')
  expect(coach.frame(calm({ flock: 1, wear: 0.8 }), 0.016)).toBe('Edge chattering? Ease off')
})

test('lessons are short, and name keys to players who have them', () => {
  for (const l of LESSONS) {
    expect(l.touch.length).toBeLessThan(48)
    if (/thumb/.test(l.touch)) expect(l.keys).toBeDefined()
  }
})

test('the coach gives the right lesson at the lip and near the gate', () => {
  const coach = new Coach(page, {}, () => false)
  for (const [chunk, metres, words] of [
    [4, 120, 'Press I or K at the lip to flip'],
    [7, 121, 'Hold Shift to grab, let go to land'],
    [1, 1130, 'The great gate is close'],
  ] as const) {
    coach.reset()
    expect(coach.frame(calm({ metres, chunk, saves: 4, flock: 1 }), 0.016)).toBe('Birds multiply your score')
    expect(coach.frame(calm({ metres, chunk, saves: 4, flock: 1 }), 3.41)).toBe(words)
  }
})
