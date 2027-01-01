import { test, expect } from 'bun:test'
import { score, steering, type Frame } from '../tools/browser/phone/score'

const shot: Frame = {
  ms: 1000 / 60,
  level: 0,
  width: 780,
  height: 1688,
  detail: 100,
  speed: 15,
  sink: 0.4,
  lean: -0.46,
  ground: true,
  metres: 898,
  draws: 53,
  triangles: 360000,
}

test('isolate the fast turns that cost frames, including a late edge release', () => {
  const data = score([
    { ...shot, ms: 33.3 },
    { ...shot, ground: false },
    { ...shot, sink: Math.fround(0.18) },
    { ...shot, speed: 14.99 },
    { ...shot, lean: 0.45 },
    { ...shot, lean: 0.63, ms: 25 },
  ])
  expect(data.powder?.n).toBe(4)
  expect(data.turns).toMatchObject({ n: 2, slow: 1, max: '33.3', fps: '34.3' })
  expect(data.whole.slow).toBe(1)
  expect(data.worst30).toBeNull()
})

test('retain a stall and both detail levels even if the last second is smooth', () => {
  const shots = Array.from({ length: 60 }, (_, i) => ({ ...shot, metres: i, ms: i === 29 ? 2020 : 20 }))
  shots[29].lean = 0
  shots[30].level = 1
  const data = score(shots)
  expect(data.worst30?.max).toBe('2020.0')
  expect(data.changes).toBe(2)
  expect(data.marks.slice(0, 4)).toEqual([30, 0, 20, 10])
  expect(data.report).toContain('Slow stretch from 0 to 29 m')
  expect(data.report).toContain('Preset 1')
  expect(data.report).toContain('Fast turns in those 30 · 50.0 FPS · 0 of 29')
})

test('an unfinished recording never counts as a smooth turn', () => {
  expect(() => score([])).toThrow()
  expect(() => score([{ ...shot, ms: 0 }])).toThrow()
  expect(() => score([{ ...shot, ms: Infinity }])).toThrow()
  expect(score([{ ...shot, ground: false }]).turns).toBeNull()
})

test('the approach follows the slope before the four alternating edges', () => {
  expect(steering(1, null)).toBe(0.6)
  expect(steering(-1, null)).toBe(-0.6)
  expect(steering(0, 0.2)).toBe(0.97)
  expect(steering(0, 1.1)).toBe(-0.97)
  expect(steering(0, 1.6)).toBe(0.97)
  expect(steering(0, 2.7)).toBe(-0.97)
})
