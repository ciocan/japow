// Compare one change to the board at a time. Use the same input on
// the same soft shoulder, with the fall rules on and no score to send.
import assert from 'node:assert/strict'
import { JUMP, M, SPIN_LEFT, OVER, RIGHT_FOOT, RIDING, RUN, TRAINING, RIDER_FLOATS, U } from '../src/engine/module'
import { loadGame, seedOf, start } from './ride'
import { Recorder } from '../src/engine/recording'
import { snowAt, account } from './deck'
export const game = await loadGame()
const tape = new Recorder(game)

export const stock = game.body(0).v

// The lower skin at the end of each shovel includes pitch, camber
// and the bend of the board. Sample it in the local patch frame.
export function fitted(flag: number) {
  const v = stock.slice(),
    kit = game.fit(stock, RUN + TRAINING + RIDING + flag)
  v.set(kit, v.length - kit.length)
  return v
}
function tip(v: Float32Array, first: number, end: number) {
  const u = game.uni,
    a = U.rider + (first * end > 0 ? 17 : 18) * 12
  const p = [0, 4, 8].map((row) => {
    const j = a + row
    return u[j] * v[0] + u[j + 1] * v[1] + u[j + 2] * v[2] + u[j + 3]
  })
  return p[1] - snowAt(game, p[0], p[2], false)
}
function tips(flag: number) {
  const v = fitted(flag),
    first = flag & RIGHT_FOOT ? -1 : 1
  let nose = -1,
    tail = -1
  for (let i = 0; i < v.length; i += RIDER_FLOATS) {
    if (v[i + 6] !== 5 || v[i + 9] % 4 !== 0 || v[i + 2] !== 0) continue
    if (v[i] * first > 0.784) nose = i
    if (v[i] * first < -0.784) tail = i
  }
  if (nose < 0 || tail < 0) throw Error('Missing end')
  const a = v.subarray(nose, nose + 3),
    b = v.subarray(tail, tail + 3)
  return () => ({ noseGap: tip(a, first, 1), tailGap: tip(b, first, -1) })
}
export function cross(flag = 0, switched = false, seed = 1, hz = 60, out = 476) {
  start(game, seedOf(seed), TRAINING + RUN + flag + RIDING)
  tape.reset()
  const a = []
  const gaps = tips(flag)
  for (let i = 0; i < hz * 10; i++) {
    const j = (i * 60) / hz,
      flags = switched && i === Math.round((hz * 72) / 60) ? JUMP | SPIN_LEFT : 0,
      steer = j < 154 || j > out ? 0 : Math.floor((j - 154) / 63) % 2 === 0 ? 0.92 : -0.92
    game.build(6)
    game.frame(1 / hz, steer, 0, flags, 0.46, 300, 1, tape.at)
    const p = game.motion(),
      h = game.hud
    if (h.mode === OVER || h.tumble || h.grind) break
    const front = Math.cos(h.spin)
    a.push({
      i,
      roll: p[M.roll],
      x: p[M.x],
      firm: p[M.firm],
      air: h.air,
      depth: p[M.compression],
      spin: front,
      balance: p[M.centre],
      tipBend: p[M.flex_nose],
      tailBend: p[M.flex_tail],
      speed: p[M.speed],
      energy: account(p),
      normal: p[M.normal],
      ...gaps(),
    })
  }
  assert(tape.moves === null)
  return a
}
