import { expect, test } from 'bun:test'
import { M, MOTION, type GameEvent } from '../src/engine/module'
import { difference } from '../tools/compare'

function frame(grip = 0, events: GameEvent[] = []) {
  const values = new Float32Array(MOTION)
  values[M.grip] = grip
  return { motion: () => values, events }
}

test('replays can agree on the score but differ at the edge', () => {
  expect(difference(frame(0.5), frame(0.5))).toBe('')
  expect(difference(frame(0.5), frame(0.75))).toContain('grip')
  expect(difference(frame(NaN), frame(NaN))).toContain('grip')
  expect(difference(frame(), { events: [], motion: () => new Float32Array(MOTION - 1) })).toContain('measurements')
})

test('compare every event on a frame, including its order and strength', () => {
  const a: GameEvent = [2, 1, 1, 20],
    b: GameEvent = [4, 2, 1, 25]
  const f = frame(1, [a, b])
  expect(difference(f, frame(1, [[...a], [...b]]))).toBe('')
  expect(difference(f, frame(1, [a]))).toContain('events')
  expect(difference(f, frame(1, [b, a]))).toContain('event 0')
  expect(difference(f, frame(1, [[2, 1, 1, NaN], b]))).toContain('event 0')
  expect(difference(f, frame(1, [a, [4, 1, 1, 25]]))).toContain('event 1')
})
