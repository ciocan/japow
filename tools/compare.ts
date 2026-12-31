// The scoreboard alone misses changes in pressure, board position and
// which events reach the player. Compare them on the same recorded frame.
import { M, type Game } from '../src/engine/module'

type Step = Pick<Game, 'events' | 'motion'>
const names = Object.fromEntries(Object.entries(M).map(([field, i]) => [i, field]))

export function difference(a: Step, b: Step) {
  const x = a.motion()
  const y = b.motion()
  if (x.length !== y.length) return 'different number of measurements'
  for (let i = 0; i < x.length; i++) {
    if (x[i] !== y[i] || !Number.isFinite(x[i])) return `${names[i]} ${x[i]} against ${y[i]}`
  }
  const p = a.events,
    q = b.events
  if (p.length !== q.length) return `${p.length} events against ${q.length}`
  for (let i = 0; i < p.length; i++) {
    if (p[i].length !== q[i].length || p[i].some((v, j) => v !== q[i][j] || !Number.isFinite(v)))
      return `event ${i} [${p[i].join(', ')}] against [${q[i].join(', ')}]`
  }
  return ''
}
