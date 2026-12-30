// The deck has camber at rest and bends under a press. Measure the actual
// triangles by cross section against the bottom of each binding in both poses.
import { expect, test } from 'bun:test'
import { RIDER_FLOATS } from '../src/engine/module'
import { loadGame } from './ride'

const game = await loadGame()
const { v } = game.body(0)
const boot: number[] = []
const ribs = new Map<number, number>()
for (let i = 0; i < v.length; i += RIDER_FLOATS) {
  if (v[i + 6] === 4 && v[i + 1] < 0.025) boot.push(i)
  if (v[i + 6] === 5 && v[i + 9] === 1) ribs.set(v[i], i)
}

function at(i: number, angle: number) {
  // The hinges stay at the centres of the bindings. The plate can flex with the deck.
  const x = Math.abs(v[i]),
    y = v[i + 1]
  let weight = 0
  const a = v[i + 13],
    b = v[i + 14]
  for (let j = 0; j < 3; j++) if (v[i + 10 + j] === 17 || v[i + 10 + j] === 18) weight += [a, b, 1 - a - b][j]
  return [
    x + weight * ((Math.cos(angle) - 1) * (x - 0.26) - Math.sin(angle) * y),
    y + weight * (Math.sin(angle) * (x - 0.26) + (Math.cos(angle) - 1) * y),
  ]
}

for (const angle of [0, -0.062, 0.21, 0.51])
  test('the footbeds meet the deck at ' + angle + ' rad', () => {
    const deck = [...ribs]
      .filter(([x]) => x >= 0)
      .map(([, i]) => at(i, angle))
      .sort((a, b) => a[0] - b[0])
    expect(deck.length).toBeGreaterThan(20)
    const contact = [new Set<number>(), new Set<number>()]
    let through = 0
    for (const i of boot) {
      const [x, y] = at(i, angle)
      const j = deck.findIndex(([a]) => a >= x)
      const [a, u] = deck[j - 1],
        [b, w] = deck[j]
      const height = y - u - ((w - u) * (x - a)) / (b - a)
      through = Math.max(through, -height)
      // Each binding needs support across the width of the plate and from heel to toe.
      if (Math.abs(height) < 0.001 && Math.abs(x - 0.26) > 0.012 && Math.abs(v[i + 2]) > 0.033) {
        contact[v[i] < 0 ? 1 : 0].add((x > 0.26 ? 1 : 0) + (v[i + 2] > 0 ? 2 : 0))
      }
    }
    expect(through).toBeLessThan(0.001)
    expect(contact.map((q) => q.size)).toEqual([4, 4])
  })
