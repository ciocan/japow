// A short line on the opening piste. All times are in seconds. Use the
// normal gates, obstacles and falls, even for the negative examples.
import { JUMP, SPIN_LEFT } from '../src/engine/module'
import type { Move } from './ride'

export const flat = ['nose', 'tail', 'transfer', 'glance'] as const
export type Flat = (typeof flat)[number]

export function flatMove(name: Flat, i: number, hz: number): Move {
  const t = i / hz
  const on = t >= 2 && t < 3.35
  switch (name) {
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
