// A short line on the opening piste. All times are in seconds. Use the
// normal gates, obstacles and falls, even for the negative examples.
import { JUMP, SPIN_LEFT } from '../src/engine/module'
import type { Move } from './ride'

export const pops = ['hop', 'nollie', 'ollie', 'early', 'nudge', 'late'] as const
export const turns = ['link', 'reverse', 'shortfall', 'overturn', 'rush'] as const
export type Turn = (typeof turns)[number]

// Nollie, then a tail press on the flat, a half turn and two new edges.
// Move the release or start carving again before the board can settle.
export function turnMove(name: Turn, i: number, hz: number, phase = 0, force = 0.85): Move {
  const sign = name === 'reverse' ? -1 : 1
  const t = (i + phase) / hz
  const exit = 2.46 + (name === 'shortfall' || name === 'rush' ? 0.35 : name === 'overturn' ? 0.87 : 0.635)
  const turn = t >= 2.46 && t < exit
  const hold = t >= 0.48 && t < 1.46 ? 3 : t >= 2.04 && t < exit ? 2 : 0
  const steer = turn
    ? force
    : name === 'rush' && t >= exit
      ? 0.86
      : t >= 3.65 && t < 4.46
        ? -0.84
        : t >= 4.46 && t < 5.53
          ? 0.82
          : 0
  return [steer * sign, hold, i === Math.round(1.25 * hz) ? JUMP : 0]
}
export const flat = ['nose', 'tail', 'transfer', 'glance', ...pops, ...turns] as const
export type Flat = (typeof flat)[number]

export function flatMove(name: Flat, i: number, hz: number): Move {
  const t = i / hz
  const jump = i === 2 * hz ? JUMP : 0
  const on = t >= 2 && t < 3.35
  switch (name) {
    case 'hop':
      return [0, 0, jump]
    case 'nollie':
    case 'ollie':
      return [0, t >= 1 && t < 2.2 ? (name === 'nollie' ? 3 : 2) : 0, jump]
    case 'early':
      return [0, t >= 1 && t < 1.6 ? 3 : 0, jump]
    case 'nudge':
      return [0, t >= 1.9 && t < 2.2 ? 3 : 0, jump]
    case 'late':
      return [0, t >= 2.12 && t < 2.4 ? 3 : 0, jump || (i === Math.round(2.2 * hz) ? JUMP : 0)]
    case 'link':
    case 'reverse':
    case 'shortfall':
    case 'overturn':
    case 'rush':
      return turnMove(name, i, hz)
    case 'nose':
      return [0, on ? 3 : 0, 0]
    case 'tail':
      return [0, on ? 2 : 0, i === hz ? JUMP | SPIN_LEFT : 0]
    case 'transfer':
      return [0, t < 1 || t >= 3.7 ? 0 : t < 2.1 ? 3 : 2, 0]
    case 'glance':
      return [0, t >= 1 && t < 1.15 ? 3 : 0, 0]
  }
  throw Error('Unknown practice line')
}
