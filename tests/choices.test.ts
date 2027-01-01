import { expect, test } from 'bun:test'
import { RANKED } from '../src/engine/mode'
import { FALL, MOVE } from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { choose, openings, safeTurn, tryTurn } from './choices'
import { loadGame, start } from './ride'

test('both gates have to clear the snow and the foreground before a turn', () => {
  const narrow = { x: 8, scale: 1, clear: true, pixels: 6, open: 12 }
  const wide = { ...narrow, scale: 2, x: -5 }
  expect(choose([narrow, wide])).toBe(narrow.x)
  expect(choose([wide, narrow])).toBe(narrow.x)
  expect(choose([wide])).toBeUndefined()
  expect(choose([wide, { ...narrow, open: 0 }])).toBeUndefined()
  expect(choose([narrow, { ...wide, clear: false }])).toBeUndefined()
  expect(choose([wide, { ...narrow, pixels: 5, open: 5 }])).toBeUndefined()
  expect(choose([wide, { ...narrow, open: 13 }])).toBeUndefined()
})

test('a late turn out of a long bend hits the fence, an earlier or stronger turn clears it', async () => {
  const g = await loadGame()
  const tape = new Recorder(g)
  // The twin gates in chunk 16 are 945 m down the run.
  const seed = 123472,
    s = 60 + 945
  start(g, seed, RANKED)
  tape.reset()
  const sights = []
  let frame = 0
  for (const distance of [48, 42]) {
    while (!frame || g.hud.metres < 945 - distance - 0.01) {
      if (frame > 4000) throw Error('Did not reach the twin gates')
      const steer = frame ? safeTurn(g) : 0
      g.prepare()
      g.frame(1 / 60, steer, 0, 0, 390 / 844, 330, 1, tape.at)
      frame++
    }
    const gates = openings(g, s).sort((a, b) => a.scale - b.scale)
    expect(gates).toHaveLength(2)
    sights.push({ x: gates[0].x, s, frame })
  }
  const [early, late] = sights
  expect(late.frame - early.frame).toBe(19)
  const hit = tryTurn(g, tape, seed, late, 0)
  const sooner = tryTurn(g, tape, seed, early, 0)
  const harder = tryTurn(g, tape, seed, late, 0, 3.25)
  expect(hit.how).toBe(FALL.hit)
  expect(sooner.result).toBe('narrow')
  expect(harder.result).toBe('narrow')
  expect(hit.moves.slice(0, late.frame * MOVE)).toEqual(harder.moves.slice(0, late.frame * MOVE))
  expect(tryTurn(g, tape, seed, early, late.frame - early.frame).moves).toEqual(hit.moves)
})
