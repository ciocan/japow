import { expect, test } from 'bun:test'
import { loadGame } from './ride'

const g = await loadGame()
const pulse = 1000 / 60

// Replay only the browser clock. Zero is the full picture. Negative
// levels told the page to stop adapting for the rest of the session.
function display() {
  const address = g.reserve(g.e.jp_timing_size())
  g.e.jp_settle(address)
  let level = 0,
    frames = 0
  const changes: number[] = []
  return {
    changes,
    get level() {
      return level
    },
    get frames() {
      return frames
    },
    play(n: number, interval: (frame: number, level: number) => number) {
      for (let i = 0; i < n; i++) {
        const ms = interval(frames++, level)
        const next = g.e.jp_level(address, ms, level)
        if (next !== level) {
          changes.push(next)
          level = next
          if (next < 0) break
        }
      }
    },
    restart() {
      g.e.jp_settle(address)
    },
  }
}

test('repeated missed frames can need more than two changes of detail', () => {
  const d = display()
  d.play(360, (i, l) => (l >= 3 ? pulse : (i % 3 === 0 ? 2 : 1) * pulse))
  expect(d.changes).toEqual([1, 2, 3])
})

test('a spell below 30 frames a second changes size before the end of a carve', () => {
  const d = display()
  d.play(98, () => pulse)
  d.play(8, (i) => (i % 2 === 0 ? 2 * pulse : 2.5 * pulse))
  expect(d.level).toBe(1)
  d.play(74, () => pulse)
  expect(d.changes).toEqual([1])
})

test('a steady cap can begin after dropping in at a smaller size', () => {
  const d = display()
  d.play(110, (_, l) => (l >= 2 ? pulse : 20))
  expect(d.level).toBe(2)
  d.restart()
  d.play(900, () => 2 * pulse)
  expect(d.changes).toEqual([1, 2, 3, 4, 0])
})

test('two slow spells in a row never lock a phone to the most expensive size', () => {
  const d = display()
  d.play(120, (_, l) => (l === 0 ? 1000 / 42.6 : pulse))
  expect(d.level).toBe(1)
  d.restart()
  d.play(350, (i, l) => (l >= 3 ? pulse : (i % 4 === 0 ? 2 : 1) * pulse))
  expect(d.level).toBe(3)
})
test('steady half rate can recover at the fourth picture size', () => {
  const d = display()
  d.play(300, (_, l) => (l >= 3 ? pulse : pulse * 2))
  expect(d.changes).toEqual([1, 2, 3])
})

test('a single long draw or uneven clock rounding leaves the picture alone', () => {
  const d = display()
  d.play(1200, (i) => (i === 70 ? 179 : Math.round((i + 1) * pulse) - Math.round(i * pulse)))
  d.play(480, (i) => pulse / 2 + (i % 2 === 0 ? 1 : -1) * 1.6)
  expect(d.changes).toEqual([])
})

test('staying at 30 Hz through every size is different from a heavy scene', () => {
  const d = display()
  d.play(1800, (i) => Math.round((i + 1) * pulse * 2) - Math.round(i * pulse * 2))
  expect(d.changes).toEqual([1, 2, 3, 4, 0])
  d.play(180, () => pulse)
  d.play(300, (i, l) => (l >= 2 ? pulse : (i % 2 === 0 ? 2 : 1) * pulse))
  expect(d.level).toBe(2)
})

test('a prolonged easy view can win detail back after a difficult one', () => {
  const d = display()
  d.play(240, (_, l) => (l >= 2 ? pulse : 21))
  expect(d.level).toBe(2)
  d.play(2000, () => pulse)
  expect(d.changes).toEqual([1, 2, 1, 0])
})

test('do not hunt between two sizes on the edge of the budget', () => {
  const d = display()
  d.play(2400, (i, l) => (l >= 1 ? pulse : (i % 4 === 0 ? 2 : 1) * pulse))
  expect(d.level).toBe(1)
  expect(d.changes.length).toBeLessThanOrEqual(5)
})

test('a new run keeps the current detail while the first pictures arrive', () => {
  const d = display()
  d.play(220, (_, l) => (l >= 2 ? pulse : 21))
  expect(d.level).toBe(2)
  d.restart()
  d.play(12, () => 60)
  d.play(90, () => pulse)
  expect(d.changes).toEqual([1, 2])
})

test('a clock cap survives one interrupted draw without cycling the picture sizes', () => {
  const d = display()
  d.play(920, (i) => (i === 111 || i === 477 ? 132 : pulse * 2))
  expect(d.changes).toEqual([1, 2, 3, 4, 0])
  d.play(140, (i) => (i % 2 ? 48 : 30))
  expect(d.level).toBeGreaterThanOrEqual(2)
})

test('intermittent 33 ms frames can outlast the first three reductions', () => {
  const d = display()
  d.play(460, (i, l) => (l >= 4 ? pulse : (i % 4 === 0 ? 2 : 1) * pulse))
  expect(d.changes).toEqual([1, 2, 3, 4])
  d.play(180, () => pulse)
  expect(d.level).toBe(4)
})

test('very slow frames still count even above the limit for one ride step', () => {
  const d = display()
  d.play(230, () => 250)
  expect(d.level).toBe(4)
})

test('a clock below ten frames a second gets a smaller picture within two seconds', () => {
  const d = display()
  d.play(14, () => 140)
  expect(d.level).toBe(1)
})
