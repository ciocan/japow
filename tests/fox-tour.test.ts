import { closestLine, FoxMap } from '../src/engine/fox-map'
import { aim, project } from '../src/engine/overview'
import { heightAt } from '../src/engine/resort'
import { choice as sharedChoice } from '../src/engine/friends'
import { solo } from '../src/engine/fox-run'
import { expect, test } from 'bun:test'
import { anywhere, dailyFox, pathId } from '../src/engine/fox-book'
import { LINES } from '../src/engine/fox-index'
import { runs as hirafu } from '../src/engine/fox-hirafu'
import { runs as rusutsu } from '../src/engine/fox-rusutsu'
import { prepare, smooth } from '../src/engine/fox-line'
import { mountain, rusutsu as west } from './hill'

const east = await mountain('hirafu')

function memory() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (id: string) => data.get(id) ?? null,
    setItem: (id: string, value: string) => {
      data.set(id, value)
    },
  }
}

test.skipIf(!west.made)('the map previews the actual path and only spending a ride changes the book', () => {
  const storage = memory()
  const fox = solo('rusutsu', west.resort, { runs: rusutsu, storage, random: () => 0 })
  expect(fox.arrival('?fox', '')).toBeUndefined()
  const menu = fox.menu()
  expect(menu.entries[menu.index].choice.line.difficulty).toBe('Easy')
  expect(storage.data.size).toBe(0)
  const { choice } = menu.entries.find((e) => e.choice.line.id === 'divide')!
  const start = fox.start(false, false, choice)
  expect(start.line).toEqual(smooth(fox.route(choice).points))
  expect(fox.start(true)).toEqual(start)
  expect(fox.menu().entries.find((e) => e.choice.line.id === 'divide')!.progress.tried).toBe(1)
  fox.fell()
  fox.linked()
  const home = fox.finish(500, 3, 73, {
    points: [200, 150, 100, 50],
    sections: [50, 100, 150, 200],
    rolls: fox.rolls,
  })!.home!
  expect(home).toMatchObject({ first: true, clean: false, chain: true, birds: 3, accuracy: 73 })
  expect(home.next.id).not.toBe('divide')
  expect(fox.start(true)).toEqual(start)
  const repeat = fox.finish(600, 4, 91, {
    points: [200, 150, 100, 150],
    sections: [50, 100, 150, 300],
    rolls: fox.rolls,
  })!.home!
  expect(repeat.first).toBe(false)
  const after = fox.menu('divide')
  expect(after.finished).toBe(1)
  expect(after.entries[after.index]).toMatchObject({
    best: 600,
    progress: { clean: true, chain: true, accuracy: 91, done: true },
  })
  expect(after.entries[after.index].choice.path).not.toBe(choice.path)
  fox.start()
  expect(fox.current!.line.id).toBe(repeat.next.id)
  expect(fox.current!.line.resort).toBe('rusutsu')
})

test.skipIf(!west.made || !east.made)(
  'both resorts honour a chosen line and the title can recommend a different resort',
  () => {
    const storage = memory()
    const a = solo('rusutsu', west.resort, { runs: rusutsu, storage, random: () => 0 })
    const choice = a.arrival('?fox=any', '#line=bambi')!
    expect(choice.line.id).toBe('bambi')
    a.start(false, false, choice)
    const b = a.finish(50, 1, 55, { points: [50, 0, 0, 0], sections: [5, 5, 20, 20] })!.home!.next
    expect(b.resort).toBe('hirafu')
    const url = new URL(anywhere(b), 'https://localhost')
    expect(url.search).toBe('?fox=any')
    const other = solo('hirafu', east.resort, { runs: hirafu, storage })
    const arrival = other.arrival(url.search, url.hash)!
    expect(arrival.line.id).toBe(b.id)
    expect(other.start(false, false, arrival)).toEqual(prepare(other.route(arrival), east.resort, other.jumps))
    expect(other.menu().finished).toBe(1)
    expect(other.menu().entries.every((e) => !e.progress.done)).toBe(true)
  },
)

test.skipIf(!west.made || !east.made)(
  'the daily fox sees the same birds and jumps with no ordinary score or ghost',
  () => {
    for (const day of ['2027-01-02', '2027-01-03']) {
      const choice = dailyFox(LINES, day)
      const { line } = choice
      const map = line.resort === 'rusutsu' ? west.resort : east.resort
      const storage = memory(),
        runs = map === west.resort ? rusutsu : hirafu
      const one = solo(line.resort, map, { runs, storage, random: () => 0 })
      const first = one.start(false, false, choice)
      one.finish(90, 1, 70, { points: [90, 0, 0, 0], sections: [20, 20, 20, 30], rolls: one.rolls })
      expect(one.start(true)).toEqual(first)
      const two = solo(line.resort, map, { runs, storage, random: () => 0.99 })
      expect(two.start(false, false, choice)).toEqual(first)
      expect(two.best.info('daily-' + day).score).toBe(90)
      expect(two.best.info(pathId(line, choice.path)).score).toBe(0)
      two.start(false, false, { line, path: choice.path })
      expect(two.current!.day).toBeUndefined()
      expect(two.jumps).not.toEqual(first.jumps)
    }
  },
)

test.skipIf(!west.made)('a slower first finish on another path keeps the higher line best', () => {
  const fox = solo('rusutsu', west.resort, { runs: rusutsu, storage: memory(), random: () => 0 })
  const line = LINES.find((line) => line.id === 'tiger')!
  const run = (path: number, score: number) => {
    fox.start(false, false, { line, path })
    return fox.finish(score, 3, 83, { points: [score, 0, 0, 0], sections: [score, 0, 0, 0], rolls: fox.rolls })!.home!
  }
  expect(run(0, 800)).toMatchObject({ best: 800, record: true, first: true })
  expect(run(1, 370)).toMatchObject({ best: 800, record: false, first: false, previous: 0 })
  expect(run(1, 470)).toMatchObject({ best: 800, record: false, previous: 370 })
  expect(run(1, 890)).toMatchObject({ best: 890, record: true, previous: 470 })
})

test('tap anywhere along the drawn line, even after zooming in between bends', () => {
  const paths = [
    { start: 0, end: 6, index: 2, done: false },
    { start: 6, end: 12, index: 4, done: true },
    { start: 12, end: 18, index: 5, done: true },
  ]
  const points = new Float64Array([0, 5, 1, 200, 5, 1, 100, 20, 1, 100, 130, 1, 100, 5, -1, 100, 5, -1])
  expect(closestLine(paths, points, 100, 6)).toBe(2)
  expect(closestLine(paths, points, 99, 77)).toBe(4)
  expect(closestLine(paths, points, 100, 250)).toBe(-1)
  expect(closestLine(paths, points, 0, 180)).toBe(-1)
})

for (const [resort, there, runs] of [
  ['rusutsu', west, rusutsu],
  ['hirafu', east, hirafu],
] as const) {
  test.skipIf(!there.made)('each fox line at ' + resort + ' fits between the controls and the list', () => {
    const hill = there.resort
    const fox = solo(resort, hill, { runs, storage: memory(), random: () => 0 })
    const menu = fox.menu()
    for (let path = 0; path < Math.max(...menu.entries.map((e) => e.choice.line.paths)); path++) {
      for (const { choice } of menu.entries) choice.path = path % choice.line.paths
      const chart = new FoxMap(hill, menu, fox.route, () => {})
      for (const [index, { choice }] of menu.entries.entries()) {
        if (path >= choice.line.paths) continue
        menu.index = index
        const trace = smooth(fox.route(choice).points)
        for (const [w, h] of [
          [390, 844],
          [844, 390],
          [667, 375],
          [1440, 900],
        ]) {
          const tall = w < h
          const panel = {
            offsetWidth: tall ? w : Math.min(378, Math.max(302, Math.round(w * 0.37))),
            offsetHeight: tall ? Math.round(h * 0.48) : h - 75,
          }
          const orbit = chart.focus(w, h, w / h, panel)!
          const { view } = aim(orbit, w / h)
          let left = w,
            right = 0,
            top = h,
            bottom = 0
          for (let j = 0; j < trace.length; j += 2) {
            const x = trace[j],
              z = trace[j + 1]
            const at = project(view, x, heightAt(hill, x, z) + 1, z)
            const u = ((at.x + 1) * w) / 2,
              v = ((1 - at.y) * h) / 2
            left = Math.min(u, left)
            right = Math.max(u, right)
            top = Math.min(v, top)
            bottom = Math.max(v, bottom)
          }
          expect(left).toBeGreaterThan(32)
          expect(right).toBeLessThan(w - 32 - (tall ? 0 : panel.offsetWidth))
          expect(top).toBeGreaterThan(81)
          expect(bottom).toBeLessThan(h - 37 - (tall ? panel.offsetHeight : 0))
        }
      }
    }
  })
}

test.skipIf(!west.made)('choosing a line by hand after a title ride stays on the chosen mountain', () => {
  const fox = solo('rusutsu', west.resort, { runs: rusutsu, storage: memory(), random: () => 0.9 })
  fox.start(false, false, fox.arrival('?fox=any', '#line=bambi'))
  const card = { points: [15, 5, 0, 0], sections: [5, 5, 5, 5] }
  expect(fox.finish(20, 1, 25, card)!.home!.next.resort).toBe('hirafu')
  const map = fox.menu('white')
  fox.start(false, false, map.entries[map.index].choice)
  expect(fox.finish(20, 1, 25, card)!.home!.next.resort).toBe('rusutsu')
})

test.skipIf(!west.made)('the jump layout remembered for a ghost is the one the rider saw', () => {
  const storage = memory()
  const fox = solo('rusutsu', west.resort, { runs: rusutsu, storage, random: () => 0 })
  const choice = fox.arrival('?fox=any', '#line=bambi')!
  const original = fox.start(false, false, choice)
  const { ride } = west
  const { start, line, birds, finish, jumps } = original
  ride.startHill(start.x, start.z, start.dir)
  ride.foxRun(line, birds, finish, jumps)
  for (let i = 0; i < 30; i++) {
    ride.fillHill()
    ride.observe(1 / 60, 0, 0, 0, 390 / 844, 'none')
    fox.best.step(ride.hud, ride.uni)
  }
  const card = { points: [15, 5, 0, 0], sections: [5, 5, 5, 5], rolls: fox.rolls }
  fox.finish(20, 1, 25, card)
  const saved = fox.menu().entries.find((e) => e.choice.line === choice.line)!.ghost
  expect(saved).toEqual(choice)
  expect(fox.start(false, true, saved)).toEqual(original)
  expect(fox.best.ghost.on).toBe(true)
  const other = solo('rusutsu', west.resort, { runs: rusutsu, storage, random: () => 0 })
  const fresh = other.start(false, false, choice)
  expect(fresh.jumps).not.toEqual(original.jumps)
  // The switch on pause must not show a rider jumping where the new snow has no arrows.
  expect(other.status()?.ghost).toBeUndefined()
  expect(other.best.ghost.ready).toBe(false)
  expect(other.start(true)).toEqual(fresh)
  expect(other.status()?.ghost).toBeUndefined()
  other.finish(10, 1, 25, { points: [10, 0, 0, 0], sections: [2, 2, 3, 3], rolls: other.rolls })
  expect(other.best.ghost.ready).toBe(true)
  expect(other.start(true, true)).toEqual(original)
  expect(other.status()?.ghost).toBe(true)
  expect(other.start(true)).toEqual(original)
  expect(other.status()?.ghost).toBe(true)

  // A new route can keep its name and jump numbers. The old rider would cut through the trees.
  const changed = rusutsu.map((r) => (r.id === pathId(choice.line, choice.path) ? { ...r, revision: 99 } : r))
  const moved = solo('rusutsu', west.resort, { runs: changed, storage, random: () => 0 })
  const menu = moved.menu(choice.line.id)
  expect(menu.entries[menu.index].best).toBe(20)
  expect(menu.entries[menu.index].ghost).toBeUndefined()
  moved.start(false, true, choice)
  expect(moved.status()?.ghost).toBeUndefined()
  const slower = moved.finish(0, 0, 0, { points: [0, 0, 0, 0], sections: [0, 0, 0, 0], rolls: moved.rolls })
  expect(slower?.ghost).toBeUndefined()
  expect(slower?.home?.prior).toBeUndefined()

  // Keep the high score if an old scorecard has lost the draw for its five jumps.
  const key = 'japow-fox-ride-v1-' + pathId(choice.line, choice.path)
  const record = JSON.parse(storage.getItem(key)!) as Record<string, unknown>
  for (const rolls of [undefined, -1, 0.3, 99]) {
    storage.setItem(key, JSON.stringify({ ...record, card: { ...card, rolls } }))
    const old = solo('rusutsu', west.resort, { runs: rusutsu, storage })
    const map = old.menu(choice.line.id)
    expect(map.entries[map.index].best).toBe(20)
    expect(map.entries[map.index].ghost).toBeUndefined()
    old.start(false, false, choice)
    expect(old.status()?.ghost).toBeUndefined()
    expect(
      old.finish(0, 0, 0, { points: [0, 0, 0, 0], sections: [0, 0, 0, 0], rolls: old.rolls })?.ghost,
    ).toBeUndefined()
  }
})

test.skipIf(!west.made || !east.made)(
  'friends get the same turns, five jumps and birds without touching solo scores',
  () => {
    const storage = memory()
    for (const [index, line] of LINES.entries()) {
      const [runs, map] =
        line.resort === 'rusutsu' ? ([rusutsu, west.resort] as const) : ([hirafu, east.resort] as const)
      for (let path = 0; path < line.paths; path++) {
        const draw = (0xb7123500 + path) >>> 0
        const choice = sharedChoice({ line: index, draw })
        const one = solo(line.resort, map, { runs, storage, random: () => 0, shared: draw })
        const two = solo(line.resort, map, { runs, storage, random: () => 0.999, shared: draw })
        const a = one.start(false, false, choice),
          b = two.start(false, false, choice)
        expect(a).toEqual(b)
        expect(a.jumps).toHaveLength(5)
        expect(one.current?.day).toBeUndefined()
        const options = one.route(choice).rolls
        expect(a.jumps).toEqual(options[(draw >>> 8) % options.length])
        one.finish(90, 1, 70, { points: [20, 20, 20, 30], sections: [30, 20, 20, 20] })
        expect(storage.data.size).toBe(0)
      }
    }
  },
)
