import { smooth, type FoxRun } from '../../src/engine/fox-line'
import type { Point } from './site'

const square = (v: number) => Math.floor(v / 16)

type Segment = { x: number; z: number; dx: number; dz: number; room: number }

/** Run after planting so a glade cannot change the dice or spacing elsewhere on the mountain.
 * Trees on peaks of the measured canopy come first. Keep every one of them. */
export function glades<T extends Point>(trees: T[], measured: number, runs: Pick<FoxRun, 'points' | 'glade'>[]) {
  // Put each stretch in all the squares it touches, including room for the board.
  const grid = new Map<string, Segment[]>()
  for (const { points, glade } of runs) {
    if (!glade) continue
    const [from, to, room] = glade
    if (
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 0 ||
      from >= to ||
      to >= points.length ||
      !Number.isFinite(room) ||
      room <= 0
    )
      throw new Error('A glade needs two points in order and room for the board')
    const line = smooth(points)
    const stride = (line.length - 2) / (points.length - 1)
    for (let i = from * stride; i < to * stride; i += 2) {
      const x = line[i],
        z = line[i + 1],
        u = line[i + 2],
        v = line[i + 3]
      const strip = { x, z, dx: u - x, dz: v - z, room }
      for (let a = square(Math.min(x, u) - room); a <= square(Math.max(x, u) + room); a++)
        for (let b = square(Math.min(z, v) - room); b <= square(Math.max(z, v) + room); b++) {
          const key = a + ',' + b
          const list = grid.get(key)
          if (list) list.push(strip)
          else grid.set(key, [strip])
        }
    }
  }

  if (!grid.size) return trees
  return trees.filter((tree, i) => {
    if (i < measured) return true
    // The survey stores trees in quarters of a metre.
    const x = Math.round(tree.x * 4) / 4,
      z = Math.round(tree.z * 4) / 4
    const near = grid.get(square(x) + ',' + square(z))
    if (!near) return true
    for (const { x: a, z: b, dx, dz, room } of near) {
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)))
      if ((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 < room * room) return false
    }
    return true
  })
}
