import { expect, test } from 'bun:test'
import { checked, compareBoard, judgement } from '../tools/browser/rounds'

const items = [
  { a: 'base', b: 'change' },
  { a: 'repeat', b: 'repeat' },
]
const first = [
  { index: 1, swap: false },
  { index: 0, swap: true },
]
const second = [
  { index: 0, swap: false },
  { index: 1, swap: true },
]
const pick = (prefer: 'left' | 'right' | 'same' | 'neither', clip = '01') => ({
  clip,
  prefer,
  observed: 'The thumb is clear.',
  moments: { glove: 6 },
  concerns: [] as string[],
})
const one = [pick('same'), pick('left', '02')]
const two = [pick('right'), pick('same', '02')]

test('a change can win from either side after the order is shuffled', () => {
  const [change] = judgement(items, first, second, one, two)
  expect(change.first.choice).toBe('change')
  expect(change.second.choice).toBe('change')
  expect(change.first.left).toBe(change.second.right)
  expect(change.revisit).toBe(false)
  const [base] = judgement(items, first, second, [one[0], pick('right', '02')], [pick('left'), two[1]])
  expect(base.first.choice).toBe('base')
  expect(base.second.choice).toBe('base')
})
test('repeat the study after a false difference or a missing control', () => {
  expect(() => judgement(items, first, second, [pick('left'), one[1]], two)).toThrow('identical')
  expect(() => judgement(items, first, second, one, [two[0], pick('right', '02')])).toThrow('identical')
  expect(() => judgement(items, first, first, one, two)).toThrow('Missing swap')
  expect(() => judgement(items, first, second, one, [])).toThrow('Incomplete')
  expect(() => judgement([items[0], items[0]], first, second, one, two)).toThrow('Missing control')
})
test('a reversal, a concern and two rejected clips all need another look', () => {
  expect(judgement(items, first, second, one, [pick('left'), two[1]])[0].revisit).toBe(true)
  expect(
    judgement(items, first, second, one, [{ ...two[0], concerns: ['Lost the landing.'] }, two[1]])[0].revisit,
  ).toBe(true)
  expect(judgement(items, first, second, [one[0], pick('neither', '02')], [pick('neither'), two[1]])[0].revisit).toBe(
    true,
  )
  expect(judgement(items, first, second, [one[0], pick('same', '02')], [pick('same'), two[1]])[0].first.choice).toBe(
    'same',
  )
})
test('observations must point to a frame in this clip', () => {
  const note = pick('same')
  checked(note, '01', 7)
  expect(() => checked(note, '02', 7)).toThrow()
  expect(() => checked(note, '01', 6)).toThrow('frame numbers')
  expect(() => checked({ ...note, moments: {} }, '01', 7)).toThrow('frame numbers')
  expect(() => checked({ ...note, observed: ' ' }, '01', 7)).toThrow('observation')
})

function picture(tumble: number, x: number) {
  return {
    i: 469,
    tumble,
    world: { board: [x, 1, 0] },
    motion: { x: 2, y: 1, z: 0, vx: 4, vy: -2, vz: 0, deck_x: x, deck_y: 1, deck_z: 0 },
    events: [[2, 0.3, 0, 0]],
  }
}

test('the board follows the boots in a fall on the same recorded path', () => {
  const a = picture(1.5, 2)
  const b = picture(1.5, 2.057)
  expect(compareBoard(a, b, false)).toBeCloseTo(0.057, 6)
  expect(compareBoard(b, a, false)).toBeCloseTo(0.057, 6)
  expect(() => compareBoard(a, { ...b, world: a.world }, false)).toThrow('Drawn board')
  expect(() => compareBoard(a, { ...b, tumble: 0 }, false)).toThrow('Different fall')
})

test('the chase view rejects a change of position, velocity or events even in a fall', () => {
  const a = picture(1.5, 2)
  for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const) {
    const b = picture(1.5, 2)
    b.motion[key] += 0.00001
    expect(() => compareBoard(a, b, false)).toThrow('Different ' + key)
  }
  expect(() => compareBoard(a, { ...a, events: [] }, false)).toThrow('Different events')
  expect(() => compareBoard(a, { ...a, motion: undefined }, false)).toThrow('Missing motion')
  a.motion.vx = NaN
  expect(() => compareBoard(a, a, false)).toThrow('Invalid vx')
})

test('an upright rider or a locked view still needs the same board position', () => {
  expect(() => compareBoard(picture(0, 2), picture(0, 2.002), false)).toThrow('Different board')
  const old = { ...picture(1.5, 2), motion: undefined }
  expect(compareBoard(old, picture(1.5, 2), true)).toBe(0)
  expect(() => compareBoard(old, picture(1.5, 2.002), true)).toThrow('Different board')
  expect(() => compareBoard(old, picture(1.5, NaN), true)).toThrow('Invalid board')
})
