// The left clip can be the new build on either pass. Keep the notes
// in the order they were written until both passes are complete.
import assert from 'node:assert/strict'
type Side = { index: number; swap: boolean }
type Pair = { a: string; b: string }
type Note = {
  clip: string
  prefer: 'left' | 'right' | 'same' | 'neither'
  observed: string
  moments: Record<string, number>
  concerns: string[]
}

type BoardFrame = {
  i: number
  tumble: number
  world: { board: number[] }
  motion?: Record<string, number>
  events: number[][]
}

function motion(frame: BoardFrame) {
  const { motion, world, i } = frame
  assert(motion, 'Missing motion on ' + i)
  const [x, y, z] = world.board
  const gap = Math.hypot(motion.deck_x - x, motion.deck_y - y, motion.deck_z - z)
  assert(gap < 0.001, 'Drawn board off the deck on ' + i)
  return motion
}

// In a fall the board rolls with the boots. Measure that change separately
// from the path the judge replays. First season clips only have the picture.
export function compareBoard(a: BoardFrame, b: BoardFrame, locked: boolean) {
  const x = a.world.board
  const y = b.world.board
  assert(x.length === 3 && y.length === 3 && x.every(Number.isFinite) && y.every(Number.isFinite), 'Invalid board')
  const distance = Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
  assert.equal(a.tumble, b.tumble, 'Different fall on ' + a.i)
  if (!locked) {
    const before = motion(a)
    const after = motion(b)
    for (const key of ['x', 'y', 'z', 'vx', 'vy', 'vz']) {
      assert(Number.isFinite(before[key]), 'Invalid ' + key + ' on ' + a.i)
      assert.equal(before[key], after[key], 'Different ' + key + ' on ' + a.i)
    }
    assert.deepEqual(a.events, b.events, 'Different events on ' + a.i)
  }
  if (locked || !(a.tumble > 0)) assert(distance < 0.001, 'Different board path on ' + a.i)
  return distance
}

export function checked(note: Note, clip: string, frames: number) {
  const { prefer, observed, moments, concerns } = note
  assert.equal(note.clip, clip)
  assert(['left', 'right', 'same', 'neither'].includes(prefer), clip + ' needs a choice')
  assert(typeof observed === 'string' && observed.trim().length > 0, clip + ' needs an observation')
  assert(
    moments &&
      typeof moments === 'object' &&
      !Array.isArray(moments) &&
      Object.entries(moments).length > 0 &&
      Object.entries(moments).every(([name, n]) => name.trim() && Number.isInteger(n) && n >= 0 && n < frames),
    clip + ' needs frame numbers',
  )
  assert(Array.isArray(concerns) && concerns.every((x) => typeof x === 'string' && x.trim()))
}

function reveal(pair: Pair, note: Note, swap: boolean) {
  const left = swap ? pair.b : pair.a
  const right = swap ? pair.a : pair.b
  const { prefer } = note
  const choice = prefer === 'left' ? left : prefer === 'right' ? right : prefer
  return { ...note, left, right, choice }
}

export function judgement<T extends Pair>(
  items: T[],
  first: Side[],
  second: Side[],
  answers1: Note[],
  answers2: Note[],
) {
  for (const side of [first, second, answers1, answers2]) assert.equal(side.length, items.length, 'Incomplete review')
  assert(
    items.some((item) => item.a === item.b),
    'Missing control',
  )
  return items.map((item, k) => {
    const i = first.findIndex((v) => v.index === k),
      j = second.findIndex((v) => v.index === k)
    assert(i >= 0 && j >= 0 && first[i].swap !== second[j].swap, 'Missing swap')
    const a = reveal(item, answers1[i], first[i].swap)
    const b = reveal(item, answers2[j], second[j].swap)
    if (item.a === item.b)
      assert(
        a.prefer === 'same' && b.prefer === 'same',
        'Discard both rounds. Reported a change between identical clips.',
      )
    const revisit = a.choice !== b.choice || a.choice === 'neither' || a.concerns.length > 0 || b.concerns.length > 0
    return { ...item, first: a, second: b, revisit }
  })
}
