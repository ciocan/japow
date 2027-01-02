import { expect, test } from 'bun:test'
import { dailyFox, dailyRolls, pathId } from '../src/engine/fox-book'
import { LINES } from '../src/engine/fox-index'
import { runs as hirafu } from '../src/engine/fox-hirafu'
import { runs as rusutsu } from '../src/engine/fox-rusutsu'
import { place, prepare, smooth } from '../src/engine/fox-line'
import { heightAt } from '../src/engine/resort'
import { mountain, rusutsu as west, turn } from './hill'
import { U } from '../src/engine/module'
import { picture } from './fox'
import { forest } from './fox-woods'

const runs = [...rusutsu, ...hirafu]
const paths = new Map(runs.map((r) => [r.id, r]))
test('every line has a unique name and every path has exactly one entry', () => {
  expect(new Set(LINES.map((l) => l.name)).size).toBe(LINES.length)
  expect(new Set(LINES.map((l) => l.id)).size).toBe(LINES.length)
  expect(paths.size).toBe(runs.length)
  expect(LINES.filter((l) => l.resort === 'rusutsu')).toHaveLength(17)
  expect(LINES.filter((l) => l.resort === 'hirafu')).toHaveLength(15)
  expect(LINES.flatMap((l) => Array.from({ length: l.paths }, (_, i) => pathId(l, i)))).toEqual(runs.map((r) => r.id))
  for (const name of ['rusutsu', 'hirafu']) {
    const lines = LINES.filter((l) => l.resort === name)
    expect(lines.some((l) => l.difficulty === 'Easy')).toBe(true)
    expect(new Set(lines.map((l) => l.style)).size).toBe(4)
  }
})

test('the calendar reaches every path and always chooses a set of five jumps', () => {
  const seen = new Set<string>()
  for (let n = 0; n < 366; n++) {
    const day = new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10)
    const { line, path } = dailyFox(LINES, day)
    const run = paths.get(pathId(line, path))!
    seen.add(run.id)
    expect(run.resort).toBe(line.resort)
    expect(run.rolls[dailyRolls(day, run.rolls.length)]).toHaveLength(5)
  }
  expect(seen.size).toBe(runs.length)
})

const east = await mountain('hirafu')
for (const [name, hill] of [
  ['rusutsu', west],
  ['hirafu', east],
] as const) {
  test.skipIf(!hill.made)(name + ' has tree sections on at least half the lines, on every path of each', () => {
    const measure = forest(hill.resort)
    const here = LINES.filter((l) => l.resort === name)
    const through = here.filter((line) => {
      const trees: number[] = []
      for (let path = 0; path < line.paths; path++) {
        const run = paths.get(pathId(line, path))!
        const { woods, close, longest, share } = measure(smooth(run.points))
        // Require a continuous stretch and some tighter turns between trunks, even on an easy line.
        if (share >= 0.2 && share <= 0.3 && longest >= 100 && close >= woods / 5) trees.push(Math.round(100 * share))
      }
      const all = trees.length === line.paths
      expect(line.trees).toEqual(all ? trees : undefined)
      return all
    })
    expect(through.length).toBeGreaterThanOrEqual(Math.ceil(here.length / 2))
    expect(through.some((l) => l.difficulty === 'Easy')).toBe(true)
    expect(here.filter((l) => l.style === 'Trees' && !through.includes(l)).map((l) => l.name)).toEqual([])
  })
}

for (const item of LINES) {
  const { made, resort, ride: game } = item.resort === 'rusutsu' ? west : east
  const lines = Array.from({ length: item.paths }, (_, path) => paths.get(pathId(item, path))!)
  test(item.name + ' has different tracks and enough room between the jumps and between perches', () => {
    expect(item.paths).toBeGreaterThanOrEqual(2)
    expect(new Set(lines.map((r) => JSON.stringify(r.points))).size).toBe(lines.length)
    expect(new Set(lines.map((r) => JSON.stringify(r.spots))).size).toBe(lines.length)
    for (const run of lines) {
      const line = smooth(run.points)
      expect(line.length / 2).toBeLessThanOrEqual(512)
      let length = 0
      for (let j = 2; j < line.length; j += 2) length += Math.hypot(line[j] - line[j - 2], line[j + 1] - line[j - 1])
      expect(Math.abs(length - item.metres)).toBeLessThan(item.metres * 0.06)
      expect(run.spots).toHaveLength(10)
      expect(new Set(run.rolls.map((r) => r.join(','))).size).toBe(run.rolls.length)
      expect(run.rolls.length).toBeGreaterThanOrEqual(4)
      // Two or more jumps move far enough to change the approach on this path alone.
      const spans = run.rolls[0].map((_, i) => {
        const at = run.rolls.map((set) => set[i])
        return Math.max(...at) - Math.min(...at)
      })
      expect(spans.filter((n) => n >= 35).length).toBeGreaterThanOrEqual(2)
      if (run.glade) {
        expect(run.revision ?? 0).toBeGreaterThan(1)
        expect(run.rolls.length).toBeGreaterThanOrEqual(6)
        expect(spans.filter((n) => n >= 35).length).toBeGreaterThanOrEqual(3)
        // Drawing another layout must change at least one approach, even between the closest two.
        for (const [i, jumps] of run.rolls.entries()) {
          for (const other of run.rolls.slice(0, i)) {
            expect(jumps.some((s, j) => Math.abs(s - other[j]) >= 35)).toBe(true)
          }
        }
      }
      for (const set of run.rolls) {
        expect(set).toHaveLength(5)
        expect(set[0]).toBeGreaterThanOrEqual(55)
        expect(set[4]).toBeLessThanOrEqual(length - 65)
        expect(set.slice(1).every((s, i) => s - set[i] >= 80)).toBe(true)
      }
      let last = 0
      for (const [s, u] of run.spots) {
        expect(s - last).toBeGreaterThanOrEqual(45)
        expect(Math.abs(u)).toBeGreaterThanOrEqual(5.5)
        last = s
      }
      expect(length - last).toBeGreaterThan(45)
    }
  })
  for (const run of lines) {
    test.skipIf(!made)(run.id + ' shows the fox beside the helmet for the first second', () => {
      const { line, birds, finish, start, jumps, splits } = prepare(run, resort)
      for (const aspect of [390 / 844, 844 / 390, 1.6]) {
        game.startHill(start.x, start.z, start.dir)
        expect(game.foxRun(line, birds, finish, jumps, splits)).toBe(30)
        let hidden = 0
        for (let i = 0; i < 60; i++) {
          game.fillHill()
          game.observe(1 / 60, 0, 0, 0, aspect, 'none')
          const { fox } = game.way,
            u = game.uni,
            head = U.rider + 24
          const helmet = picture(
            game,
            [0, 4, 8].map((row) => u[head + row + 3] + 1.615 * u[head + row + 1]),
          )
          const face = picture(game, [fox.x - u[U.org], fox.y + 0.55 - u[U.org + 1], fox.z - u[U.org + 2]])
          // The same space for the ears as on Isola, in fractions of the picture height.
          const behind = Math.abs(helmet.x - face.x) * aspect < 0.074 && face.y < helmet.y + 0.065
          if (behind || face.depth <= 0 || Math.max(Math.abs(face.x), Math.abs(face.y)) > 0.8) hidden++
        }
        expect(hidden).toBe(0)
      }
    })
    test.skipIf(!made)(run.id + ' keeps the fox in view for four seconds before the rider steers', () => {
      const { line, birds, finish, start, jumps, splits } = prepare(run, resort)
      game.startHill(start.x, start.z, start.dir)
      expect(game.foxRun(line, birds, finish, jumps, splits)).toBe(30)
      let edge = 0,
        far = 0,
        angle = 0
      for (let j = 0; j < 240; j++) {
        game.fillHill()
        game.observe(1 / 60, 0, 0, 0, 390 / 844, 'none')
        const { fox } = game.way,
          u = game.uni
        const seen = picture(game, [fox.x - u[U.org], fox.y + 0.55 - u[U.org + 1], fox.z - u[U.org + 2]])
        edge = Math.max(edge, Math.abs(seen.x), Math.abs(seen.y))
        if (j >= 36) continue
        const dx = game.hud.x - fox.x,
          dz = game.hud.z - fox.z
        far = Math.max(far, Math.hypot(dx, dz))
        angle = Math.max(angle, Math.abs(turn(fox.dir - Math.atan2(dx, -dz))))
      }
      expect(game.hud.tumble).toBe(0)
      expect(far).toBeLessThan(6)
      expect(angle).toBeLessThan(0.35)
      expect(edge).toBeLessThan(0.8)
    })
    test.skipIf(!made)(run.id + ' goes downhill all the way and keeps its birds on the survey', () => {
      const { line, birds, finish, start } = prepare(run, resort)
      let length = 0
      for (let j = 2; j < line.length; j += 2) length += Math.hypot(line[j] - line[j - 2], line[j + 1] - line[j - 1])
      const y = heightAt(resort, start.x, start.z)
      const drop = y - heightAt(resort, ...finish)
      expect(Math.abs(drop - item.drop)).toBeLessThan(item.drop * 0.07)
      expect(birds).toHaveLength(90)
      expect(birds.every(Number.isFinite)).toBe(true)
      let rise = 0,
        previous = y
      for (let s = 0.5; s < length + 0.5; s += 0.5) {
        const h = heightAt(resort, ...place(line, s, 0))
        rise += Math.max(0, h - previous)
        previous = h
      }
      expect(rise).toBe(0)
    })
  }
}
