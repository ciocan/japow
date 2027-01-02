import { expect, test } from 'bun:test'
import { LINES } from '../src/engine/fox-index'
import { FoxBook, dailyFox, dailyRolls, pathId, type FoxLine } from '../src/engine/fox-book'

const lines: FoxLine[] = [
  { id: 'one', name: 'One', resort: 'rusutsu', difficulty: 'Easy', style: 'Open', metres: 900, drop: 200, paths: 2 },
  { id: 'two', name: 'Two', resort: 'rusutsu', difficulty: 'Hard', style: 'Powder', metres: 1700, drop: 350, paths: 4 },
  {
    id: 'three',
    name: 'Three',
    resort: 'rusutsu',
    difficulty: 'Medium',
    style: 'Trees',
    metres: 1800,
    drop: 360,
    paths: 2,
  },
  { id: 'four', name: 'Four', resort: 'hirafu', difficulty: 'Easy', style: 'Open', metres: 1200, drop: 300, paths: 2 },
  {
    id: 'five',
    name: 'Five',
    resort: 'hirafu',
    difficulty: 'Medium',
    style: 'Trees',
    metres: 1250,
    drop: 290,
    paths: 3,
  },
]

function memory() {
  const values = new Map<string, string>()
  return {
    getItem: (id: string) => values.get(id) ?? null,
    setItem: (id: string, value: string) => {
      values.set(id, value)
    },
  }
}

test('the first ride is an easy one, then the fox changes terrain and mountain', () => {
  const storage = memory()
  for (const [i, id] of ['one', 'five', 'four'].entries()) {
    const book = new FoxBook(lines, storage, () => 0)
    const line = book.choose()
    expect(line.id).toBe(id)
    expect(book.choose()).toBe(line)
    book.start(book.pick(line), 12)
    book.finish(line, 60 + i, true, false)
  }
})

test('all lines come up before a repeat, even across a reload and the end of a lap', () => {
  for (const resort of [undefined, 'rusutsu', 'hirafu'] as const) {
    const count = lines.filter((l) => !resort || l.resort === resort).length
    for (const random of [() => 0, () => 0.99999]) {
      const storage = memory()
      let last = ''
      for (let lap = 0; lap < 4; lap++) {
        const used = new Set<string>()
        for (let i = 0; i < count; i++) {
          const book = new FoxBook(lines, storage, random)
          const line = book.choose(resort)
          expect(line.id).not.toBe(last)
          if (resort) expect(line.resort).toBe(resort)
          last = line.id
          used.add(last)
          book.start(book.pick(line), 3)
        }
        expect(used.size).toBe(count)
      }
    }
  }
})

test('every line is open from the start and each path changes its jumps', () => {
  const store = memory(),
    line = lines[1]
  const rolls = new Map<number, number>()
  let last = -1
  for (let i = 0; i < 8; i++) {
    const book = new FoxBook(lines, store, () => 0)
    const choice = book.pick(line)
    expect(choice.path).not.toBe(last)
    expect(pathId(line, choice.path)).toBe(['two', 'two-2', 'two-3', 'two-4'][i % 4])
    const draw = book.start(choice, 3)
    expect(draw).not.toBe(rolls.get(choice.path))
    last = choice.path
    rolls.set(last, draw)
  }
})

test('the same day picks the same line, snow, birds and jumps regardless of the previous ride', () => {
  const book = new FoxBook(lines, memory())
  const visited = new Set<string>()
  const patterns = new Set<number>()
  for (let i = 0; i < 120; i++) {
    const day = new Date(Date.UTC(2027, 0, i + 1)).toISOString().slice(0, 10)
    const choice = dailyFox(lines, day)
    expect(choice.path).toBeGreaterThanOrEqual(0)
    expect(choice.path).toBeLessThan(choice.line.paths)
    const set = book.start(choice, 7)
    book.start(book.pick(choice.line), 7)
    expect(dailyFox(lines, day)).toEqual(choice)
    expect(book.start(choice, 7)).toBe(set)
    expect(dailyRolls(day, 7)).toBe(set)
    patterns.add(set)
    visited.add(pathId(choice.line, choice.path))
  }
  expect(visited.size).toBe(13)
  expect(patterns.size).toBe(7)
})

test('finishing and earning each mark survive an ordinary ride and a reload', () => {
  const storage = memory(),
    book = new FoxBook(lines, storage)
  const line = lines[0]
  book.start(book.pick(line), 3)
  expect(book.progress(line).done).toBe(false)
  book.finish(line, 94, false, true)
  book.finish(line, 83, true, false)
  expect(new FoxBook(lines, storage).progress(line)).toMatchObject({
    done: true,
    chain: true,
    accuracy: 94,
    clean: true,
  })
  expect(book.progress(lines[2]).done).toBe(false)
})

test('in a private window or with a broken book the map still opens and the draw still changes', () => {
  for (const raw of ['null', 'oops', '[]', '{"one":{"path":"off","last":-1,"tried":-1,"rolls":"off","clean":4}}']) {
    const book = new FoxBook(
      lines,
      {
        getItem: () => raw,
        setItem() {
          throw Error('private')
        },
      },
      () => 0,
    )
    const line = book.choose('rusutsu')
    expect(book.progress(line).clean).toBe(false)
    book.start(book.pick(line), 4)
    expect(book.choose('rusutsu')).not.toBe(line)
    expect(() => book.choose('missing')).toThrow()
  }
})

test('all four paths on Isola come up before the first one repeats, even across a reload', () => {
  const store = memory(),
    line = lines[1]
  for (const random of [() => 0, () => 0.999]) {
    let last = -1
    for (let n = 0; n < 3; n++) {
      const paths = new Set<number>()
      for (let j = 0; j < line.paths; j++) {
        const book = new FoxBook(lines, store, random)
        const choice = book.pick(line)
        expect(choice.path).not.toBe(last)
        book.start(choice, 5)
        last = choice.path
        paths.add(last)
      }
      expect(paths.size).toBe(line.paths)
    }
  }
})

test('a tour takes a few lines together on each mountain without missing a line', () => {
  for (const word of [0, 0.1, 0.25, 0.43, 0.51, 0.62, 0.89, 0.99999]) {
    const storage = memory()
    let last: FoxLine | undefined,
      changes = 0,
      together = 0
    const seen = new Set<string>()
    for (let i = 0; i < LINES.length; i++) {
      const book = new FoxBook(LINES, storage, () => word)
      const line = book.choose()
      if (last && last.resort !== line.resort) {
        changes++
        together = 0
      }
      expect(++together).toBeLessThanOrEqual(3)
      if (!last) expect(line.difficulty).toBe('Easy')
      if (i === 1) {
        expect(changes).toBe(1)
        expect(Boolean(line.trees)).not.toBe(Boolean(last?.trees))
      }
      if (i < 3) expect(line.difficulty).not.toBe('Hard')
      if (i < 6) expect(line.style).not.toBe(last?.style)
      last = line
      seen.add(line.id)
      book.start(book.pick(line), 5)
      book.finish(line, 75, true, true)
    }
    expect(seen.size).toBe(LINES.length)
    expect(changes).toBeGreaterThanOrEqual(9)
    expect(changes).toBeLessThanOrEqual(18)
  }
})
