import { expect, test } from 'bun:test'
import { cabin } from '../src/engine/cabin'
import { CABIN } from '../src/engine/resort'
import { chairs, mountain, rusutsu } from './hill'
import { Workspace } from '../src/engine/resort-module'
import { Shape } from '../src/engine/shape'

const work = new Workspace()

for (const colour of ['red', 'white', 'black'] as const) {
  test(colour + ' gondola has four separate leaves and a level step', () => {
    const wide: number[] = []
    for (const fine of [true, false]) {
      const { v, ix } = cabin(colour, fine, false).build(work)
      expect(ix.length / 3).toBeLessThan(fine ? 6800 : 200)
      expect(v.every(Number.isFinite)).toBe(true)
      const doors = new Set<number>()
      let floor = -Infinity,
        upper = -Infinity,
        lower = Infinity,
        seal = Infinity,
        edge = 0,
        width = 0
      for (let j = 0; j < v.length; j += 10) {
        const x = v[j],
          y = v[j + 1],
          z = v[j + 2],
          kind = v[j + 9]
        const norm = Math.hypot(v[j + 3], v[j + 4], v[j + 5])
        if (Math.abs(norm - 1) > 0.0001) throw Error('short normal')
        if (kind === 54) floor = Math.max(floor, y)
        if (kind === 48 || kind === 57) width = Math.max(width, Math.abs(x))
        if (kind < 58) continue
        doors.add(2 * Math.sign(x) + Math.sign(z))
        upper = Math.max(upper, y)
        lower = Math.min(lower, y)
        seal = Math.min(seal, Math.abs(z))
        edge = Math.max(edge, Math.abs(z))
      }
      for (let j = 0; j < ix.length; j += 3) {
        const a = 10 * ix[j],
          b = 10 * ix[j + 1],
          d = 10 * ix[j + 2]
        const x = v[b] - v[a],
          y = v[b + 1] - v[a + 1],
          z = v[b + 2] - v[a + 2]
        const u = v[d] - v[a],
          w = v[d + 1] - v[a + 1],
          t = v[d + 2] - v[a + 2]
        const dot = (k: number) => (y * t - z * w) * v[k + 3] + (z * u - x * t) * v[k + 4] + (x * w - y * u) * v[k + 5]
        if (dot(a) + dot(b) + dot(d) <= 0) throw Error('flat or inverted face')
      }
      wide.push(width)
      if (!fine) {
        expect(doors.size).toBe(0)
        continue
      }
      const panels = new Shape()
      const shell = cabin(colour, true, false, panels).build(work)
      const pane = panels.build(work)
      expect(shell.ix.length + pane.ix.length).toBe(ix.length)
      const finishes = new Set<number>()
      for (let i = 9; i < pane.v.length; i += 10) finishes.add(pane.v[i] - 32)
      expect(finishes.has(48)).toBe(true)
      expect(finishes.has(58)).toBe(true)
      expect(Math.min(...finishes)).toBe(48)
      expect(Math.max(...finishes)).toBe(62)
      expect(doors.size).toBe(4)
      expect(Math.abs(floor + 3.02)).toBeLessThan(0.02)
      expect(Math.abs(lower - floor)).toBeLessThan(0.02)
      expect(upper - floor).toBeGreaterThan(1.86)
      expect(seal).toBeGreaterThan(0)
      expect(seal).toBeLessThan(0.002)
      expect(edge).toBeLessThan(0.55)
      expect(edge).toBeGreaterThan(0.53)
    }
    expect(Math.abs(wide[0] - wide[1])).toBeLessThan(0.036)
  })
}

for (const { made, ride: g, resort } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  for (const [id, l] of resort.lifts.entries()) {
    if (l.seat !== CABIN) continue
    test(l.name + ' opens only at the two platforms and on the correct side', () => {
      const { line, gauge } = l
      const dir = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
      const c = Math.cos(dir),
        s = Math.sin(dir)
      let enter = 0,
        exit = 0,
        sliding = 0,
        travel = 0
      // Sampling one interval between cars gives every position on
      // the line, including cabins without a passenger.
      for (let clock = 0; clock < l.every; clock += 1 / 30) {
        for (const a of chairs(g, id, clock, -1)) {
          if (Math.cos(a.dir - dir) < 0) {
            if (a.angle !== 0) throw Error('open return cabin')
            continue
          }
          if (a.angle === 0) {
            travel++
            continue
          }
          const from = (a.x - line[0]) * s - (a.z - line[2]) * c
          const to = (line.at(-3)! - a.x) * s - (line.at(-1)! - a.z) * c
          const full = Math.abs(a.angle) === 1
          if (from < 18) {
            if (Math.sign(a.angle) !== Math.sign(gauge)) throw Error('wrong side at the queue')
            if (full) enter++
          } else if (to < 14) {
            if (Math.sign(a.angle) !== (l.door || Math.sign(gauge))) throw Error('wrong side at the exit')
            if (full) exit++
          } else throw Error('open door between stations')
          if (!full) sliding++
        }
      }
      expect(enter).toBeGreaterThan(30)
      expect(exit).toBeGreaterThan(30)
      expect(sliding).toBeGreaterThan(90)
      expect(travel).toBeGreaterThan(300)
    })
  }
}
