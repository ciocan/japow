import { expect, test } from 'bun:test'
import { BACK, FRONT, GRAB, JUMP, SPIN_LEFT, SPIN_RIGHT } from '../src/engine/module'
import { loadGame } from './ride'
import { controller, type Point } from './thumb'

const game = await loadGame()
const { at, reset, key, read, pointer } = controller(game)

test('steering and jumping are separate from tricks on both hands', () => {
  for (const [name, flag] of [
    [' ', 0],
    ['i', BACK],
    ['K', FRONT],
    ['j', SPIN_LEFT],
    ['L', SPIN_RIGHT],
  ] as const) {
    for (const direction of ['ArrowRight', 'ArrowLeft']) {
      reset()
      key(direction)
      key(name)
      const first = read(1 / 60)
      expect(first.flags).toBe(JUMP | flag)
      expect(Math.sign(first.steer)).toBe(direction === 'ArrowRight' ? 1 : -1)
      expect(first.hold).toBe(0)
      key(name, true, false, true)
      expect(read(1 / 60).flags).toBe(0)
      key(name, true, true)
      expect(read(1 / 60, false, false, true).flags).toBe(0)
      game.e.jp_clear(at)
      expect(read(1 / 60)).toEqual({ steer: 0, hold: 0, flags: 0 })
    }
  }
  reset()
  key('Shift', true, true)
  key('ArrowUp', true, true)
  expect(read(1 / 60, false, false, true)).toMatchObject({ hold: 1, flags: GRAB })
  key('Shift', false, true)
  expect(read(1 / 60)).toEqual({ steer: 0, hold: 0, flags: 0 })
})

test('practice left thumb can press, steer and ease back to centre without loading the other end', () => {
  for (const sign of [-1, 1])
    for (const hz of [30, 60, 90, 120, 240]) {
      const p: Point[] = [
        [0, 85, 500],
        [55, 85, 500 + 25 * sign],
        [160, 85, 500 + 55 * sign],
        [200, 100, 500 + 55 * sign],
        [450, 85, 500 + 55 * sign],
        [480, 85, 500 + 13 * sign],
        [501, 85, 500],
        [558, 85, 500],
      ]
      const { events, holds } = pointer(p, hz, 0.7, false)
      expect(events).toHaveLength(0)
      expect(holds).toEqual([0, sign === 1 ? 2 : 3, 0])
      expect(pointer(p, hz, 0.3, false, true).holds).toEqual([0])
    }
})

test('a tap and all four flicks survive changes of position, sampling and frame boundary', () => {
  for (const hz of [30, 60, 90, 120, 144, 240])
    for (const phase of [0.05, 0.51, 0.98]) {
      for (const rate of [30, 60, 120, 240]) {
        for (const [x, y, t] of [
          [255, 723, 53],
          [665, 284, 86],
          [320, 520, 132],
        ]) {
          for (const [dx, dy, flag] of [
            [2, -5, 0],
            [4, -42, BACK],
            [-3, 42, FRONT],
            [-43, -5, SPIN_LEFT],
            [44, 6, SPIN_RIGHT],
          ]) {
            const p: Point[] = []
            for (let m = 0; m < t; m += 1000 / rate) p.push([m, x + (dx * m) / t, y + (dy * m) / t])
            p.push([t, x + dx, y + dy])
            expect(pointer(p, hz, phase).events).toEqual([JUMP | flag])
          }
          for (const [dx, dy] of [
            [17, 8],
            [6, -19],
            [23, 4],
            [32, 33],
          ]) {
            const p: Point[] = [
              [0, x, y],
              [t / 2, x + dx * 0.6, y + dy * 0.6],
              [t, x + dx, y + dy],
            ]
            expect(pointer(p, hz, phase).events).toHaveLength(0)
          }
        }
      }
    }
})

test('a long hold commits once and a cancelled tap never becomes a jump', () => {
  const p: Point[] = [
    [0, 300, 610],
    [30, 301, 608],
    [520, 300, 610],
  ]
  for (const hz of [30, 60, 120, 240]) {
    expect(pointer(p, hz, 0).events).toEqual([JUMP])
    expect(pointer(p, hz, 0, true, true).events).toHaveLength(0)
    expect(
      pointer(
        [
          [0, 331, 448],
          [20, 332, 449],
        ],
        hz,
        0.35,
        true,
        false,
        true,
      ).events,
    ).toHaveLength(0)
  }
})

test('B and a long pull set the board across the slope. A short pull loads only the tail', () => {
  reset()
  key('b')
  expect(read(1 / 60)).toEqual({ steer: 0, hold: 2, flags: GRAB })
  key('Shift')
  key('Shift', false)
  expect(read(1 / 60)).toEqual({ steer: 0, hold: 2, flags: GRAB })
  expect(read(1 / 60, false, false, true)).toEqual({ steer: 0, hold: 0, flags: 0 })
  key('B', false)
  expect(read(1 / 60)).toEqual({ steer: 0, hold: 0, flags: 0 })
  for (const hz of [30, 60, 90, 120, 240]) {
    const p: Point[] = [
      [0, 85, 110],
      [60, 85, 162],
      [150, 85, 201],
      [260, 85, 199],
      [340, 85, 130],
      [460, 85, 110],
    ]
    const { events, holds } = pointer(p, hz, 0.7, false)
    expect(holds).toEqual([0, 2, 0])
    expect(events.length).toBeGreaterThan(1)
    expect(events.every((x) => x === GRAB)).toBe(true)
    expect(pointer(p, hz, 0.7, false, true).events).toEqual([])
    expect(
      pointer(
        p.map(([t, x, y]) => [t, x, 220 - y]),
        hz,
        0.7,
        false,
      ).events,
    ).toEqual([])
  }
})

test('the original brake, jump and aerial arrow survive a fresh control layout', () => {
  reset(false)
  key('ArrowDown', true, false, false, false)
  expect(read(1 / 60)).toMatchObject({ hold: 2, flags: 0 })
  key('ArrowDown', false, false, false, false)
  key(' ', true, false, false, false)
  expect(read(1 / 60)).toMatchObject({ hold: 1, flags: JUMP })
  key('ArrowLeft', true, true, false, false)
  expect(read(1 / 60, false, false, true).flags).toBe(SPIN_LEFT)
})

test('a low sample rate can put the last sample and release in the same frame', () => {
  const tap: Point[] = [
    [0, 300, 350],
    [83, 302, 354],
    [116, 309, 351],
    [133, 309.3, 357.6],
    [137, 305, 353],
  ]
  expect(pointer(tap, 30, 0.61).events).toEqual([JUMP])
  expect(
    pointer(
      [
        [0, 300, 350],
        [105, 320, 350],
        [137, 305, 353],
      ],
      30,
      0.61,
    ).events,
  ).toHaveLength(0)
  const tail: Point[] = [
    [0, 85, 350],
    [33, 84, 364],
    [67, 85, 386.6],
    [100, 85, 392],
    [127, 85, 393],
  ]
  expect(pointer(tail, 30, 0.86, false).holds).toEqual([0, 2, 0])
})

test('a slow diagonal drift between sparse points does not take off as a hold', () => {
  const path: Point[] = [
    [0, 300, 400],
    [33, 301.1, 404.2],
    [67, 297.2, 400.2],
    [100, 298.4, 405.8],
    [133, 297.2, 407.1],
    [167, 295.6, 406.7],
    [200, 294.4, 408.1],
    [210, 290.8, 410.8],
  ]
  for (const hz of [30, 60, 120, 144, 240]) {
    expect(pointer(path, hz, 0.159).events).toEqual([])
    expect(pointer([...path.slice(0, 5), [415, 294, 402]], hz, 0.159).events).toEqual([JUMP])
  }
})
