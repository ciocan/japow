// The deck has camber at rest and bends under a press. Measure the actual
// triangles by cross section against the bottom of each binding in both poses.
import { expect, test } from 'bun:test'
import {
  FORWARD_STANCE,
  RIGHT_FOOT,
  SET_BACK,
  POWDER_NOSE,
  TAPERED_TAIL,
  PRACTICE,
  U,
  RIDER_FLOATS,
  RUN,
  TRAINING,
} from '../src/engine/module'
import { simplify } from '../src/engine/simple'
import { loadGame, start } from './ride'

const game = await loadGame()
const skin = game.body(0)
const { v: stock } = skin
const boot: number[] = []
const ribs = new Map<number, number>()
for (let i = 0; i < stock.length; i += RIDER_FLOATS) {
  if (stock[i + 6] === 4 && stock[i + 1] < 0.025) boot.push(i)
  if (stock[i + 6] === 5 && stock[i + 9] === 1) ribs.set(stock[i], i)
}

function at(v: Float32Array, i: number, angle: number, mid: number) {
  // The hinges stay at the centres of the bindings. The plate can flex with the deck.
  const x = Math.abs(v[i]),
    y = v[i + 1]
  const hinge = 0.26 + mid * (v[i] < 0 ? -1 : 1)
  let weight = 0
  const a = v[i + 13],
    b = v[i + 14]
  for (let j = 0; j < 3; j++) if (v[i + 10 + j] === 17 || v[i + 10 + j] === 18) weight += [a, b, 1 - a - b][j]
  return [
    x + weight * ((Math.cos(angle) - 1) * (x - hinge) - Math.sin(angle) * y),
    y + weight * (Math.sin(angle) * (x - hinge) + (Math.cos(angle) - 1) * y),
    hinge,
  ]
}

const setups = [0, FORWARD_STANCE, RIGHT_FOOT, RIGHT_FOOT + FORWARD_STANCE]
for (const flags of [...setups, ...setups.map((s) => s + SET_BACK)])
  for (const angle of [0, -0.062, 0.21, 0.51])
    test('the footbeds meet the deck at ' + angle + ' rad with setup ' + flags, () => {
      const v = stock.slice(),
        kit = game.fit(stock, RUN + TRAINING + flags)
      v.set(kit, v.length - kit.length)
      const mid = flags & SET_BACK ? (flags & RIGHT_FOOT ? 0.018 : -0.018) : 0
      const ends = [1, -1].map((side) =>
        [...ribs.values()]
          .filter((i) => v[i] * side >= 0)
          .map((i) => at(v, i, angle, mid))
          .sort((a, b) => a[0] - b[0]),
      )
      expect(Math.min(...ends.map((d) => d.length))).toBeGreaterThan(20)
      const contact = [new Set<number>(), new Set<number>()]
      let through = 0
      for (const i of boot) {
        const [x, y, hinge] = at(v, i, angle, mid)
        const deck = ends[v[i] < 0 ? 1 : 0]
        const j = deck.findIndex(([a]) => a >= x)
        const [a, u] = deck[j - 1],
          [b, w] = deck[j]
        const height = y - u - ((w - u) * (x - a)) / (b - a)
        through = Math.max(through, -height)
        // Each binding needs support across the width of the plate and from heel to toe.
        if (Math.abs(height) < 0.001 && Math.abs(x - hinge) > 0.012 && Math.abs(v[i + 2]) > 0.033) {
          contact[v[i] < 0 ? 1 : 0].add((x > hinge ? 1 : 0) + (v[i + 2] > 0 ? 2 : 0))
        }
      }
      expect(through).toBeLessThan(0.001)
      expect(contact.map((q) => q.size)).toEqual([4, 4])
    })

// The strips between the top sheet and the base need both their lips even
// when the simplifier's cells are six times deeper than the board.
test('the sidewall reaches both edges on every model', () => {
  let original = 0
  for (const size of [0, 0.02, 0.04, 0.06]) {
    const model = size ? simplify(skin.v, skin.ix, size) : skin
    const { v, ix } = model
    const faces = [new Set<string>(), new Set<string>()]
    // The positions must agree after bending too. Include all three bones and the two stored weights.
    const key = (i: number) => [v[i], v[i + 1], v[i + 2], ...v.subarray(i + 10, i + 15)].join(',')
    for (let i = 0; i < v.length; i += RIDER_FLOATS) {
      if (v[i + 6] === 5 && v[i + 9] < 2) faces[v[i + 9]].add(key(i))
    }
    let ends = 0,
      area = 0,
      detached = 0
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i] * RIDER_FLOATS,
        b = ix[i + 1] * RIDER_FLOATS,
        c = ix[i + 2] * RIDER_FLOATS
      if (v[a + 6] !== 5 || v[a + 9] < 2) continue
      if (v[a] === v[b] && v[b] === v[c]) ends++
      for (const h of [a, b, c]) if (!faces[3 - v[h + 9]]?.has(key(h))) detached++
      const [x, y, z] = [0, 1, 2].map((k) => v[b + k] - v[a + k])
      const [u, t, w] = [0, 1, 2].map((k) => v[c + k] - v[a + k])
      area += Math.hypot(y * w - z * t, z * u - x * w, x * t - y * u) / 2
    }
    if (!size) original = area
    // At least the two straight runs and the thinnest 5 mm of wall.
    expect(original).toBeGreaterThan(2 * 1.11 * 0.005)
    // Allow at most a cell at each end of the effective edge.
    expect(Math.abs(original - area) / original).toBeLessThanOrEqual((2 * size) / 1.11)
    expect(ends).toBe(4)
    expect(detached).toBe(0)
  }
})

// Each pad has the same outline in its own frame, even when it turns,
// shifts back or the board is painted the other way round.
test('the shade on the top sheet follows both footbeds', () => {
  for (const board of [0, SET_BACK, SET_BACK + POWDER_NOSE + TAPERED_TAIL]) {
    for (const stance of setups) {
      const flags = RUN + TRAINING + PRACTICE + board + stance
      const front = flags & RIGHT_FOOT ? -1 : 1
      const v = stock.slice(),
        kit = game.fit(stock, flags)
      v.set(kit, v.length - kit.length)
      start(game, 4242, flags)
      game.frame(1 / 60, 0, 0, 0, 1, 330, 1)
      let error = 0
      const seen = new Set<number>()
      for (const i of boot) {
        const side = Math.sign(stock[i]),
          yaw = side * 0.26
        const x = stock[i] - side * 0.26,
          z = stock[i + 2]
        const across = x * Math.cos(yaw) - z * Math.sin(yaw)
        const along = z * Math.cos(yaw) + x * Math.sin(yaw) + 0.002
        const at = U.plates + (side === front ? 0 : 4)
        const [cx, cz, a, b] = game.uni.subarray(at, at + 4)
        const dx = v[i] - front * cx,
          dz = v[i + 2] - front * cz
        error = Math.max(error, Math.abs(a * dx + b * dz - across), Math.abs(a * dz - b * dx - along))
        seen.add(side)
      }
      expect(seen.size).toBe(2)
      expect(error).toBeLessThan(0.00001)
    }
  }
})
