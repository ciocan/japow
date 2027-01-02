// The index fits on the title screen. Only a resort downloads the turns.
import type { Records } from './fox-best'

export type FoxResort = 'rusutsu' | 'hirafu'
export type FoxLine = {
  id: string
  resort: FoxResort
  name: string
  style: 'Open' | 'Trees' | 'Steep' | 'Powder'
  difficulty: 'Easy' | 'Medium' | 'Hard'
  metres: number
  drop: number
  paths: number
  /** Percent of each path through the trees, in the same order as the map. */
  trees?: number[]
}

export type Choice = { line: FoxLine; path: number; day?: string }
export type Progress = {
  tried: number
  last: number
  path: number
  picked: number[]
  rolls: number[]
  done: boolean
  clean: boolean
  accuracy: number
  chain: boolean
}

export function pathId(line: FoxLine, path: number) {
  return path ? line.id + '-' + (path + 1) : line.id
}

/** A fragment stays on this device. The page request only names the resort. */
export function anywhere(line: FoxLine) {
  return '/' + line.resort + '?fox=any#line=' + line.id
}

const BOOK = 'japow-fox-book'
function empty(): Progress {
  return { tried: 0, last: 0, path: -1, picked: [], rolls: [], done: false, clean: false, accuracy: 0, chain: false }
}
function number(value: unknown, fallback = 0) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 1_000_000_000
    ? value
    : fallback
}

/** Alternate mountains. Visit each line at a resort once before starting its next lap.
 * The day is the same local date used on the daily mountain. */
export function dailyFox(lines: readonly FoxLine[], day: string): Choice {
  const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000)
  const here = lines.filter((l) => l.resort === (n % 2 ? 'hirafu' : 'rusutsu'))
  const visit = Math.floor(n / 2)
  const line = here[visit % here.length]
  return { line, path: Math.floor(visit / here.length) % line.paths, day }
}

/** Pick the same five jumps on the page and on the server. */
export function dailyRolls(day: string, count: number) {
  const n = Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000)
  return (Math.imul(n ^ (n >>> 8), 0x9e3779b1) >>> 0) % count
}

function draw(n: number, random: () => number, skip = -1) {
  if (skip < 0 || skip >= n || n < 2) return Math.floor(random() * n)
  const pick = Math.floor(random() * (n - 1))
  return pick >= skip ? pick + 1 : pick
}

/** Only starting a ride spends a draw. Opening the map or reading the next line never does. */
export class FoxBook {
  private entries = new Map<string, Progress>()
  private clock = 0

  constructor(
    readonly lines: readonly FoxLine[],
    private storage?: Records,
    private random = Math.random,
  ) {
    try {
      const data: unknown = JSON.parse((storage ?? localStorage).getItem(BOOK) ?? 'null')
      if (!data || typeof data !== 'object') return
      for (const line of lines) {
        if (!Object.hasOwn(data, line.id)) continue
        const row = (data as Record<string, Partial<Progress>>)[line.id]
        if (!row || typeof row !== 'object') continue
        const last = number(row.last)
        this.clock = Math.max(this.clock, last)
        this.entries.set(line.id, {
          tried: number(row.tried),
          last,
          path: number(row.path, -1),
          picked: Array.isArray(row.picked)
            ? [
                ...new Set(
                  row.picked.slice(0, line.paths).filter((i) => number(i, -1) === i && i >= 0 && i < line.paths),
                ),
              ]
            : [],
          rolls: Array.isArray(row.rolls) ? row.rolls.slice(0, line.paths).map((n) => number(n, -1)) : [],
          done: row.done === true,
          clean: row.clean === true,
          accuracy: Math.min(100, number(row.accuracy)),
          chain: row.chain === true,
        })
      }
    } catch {
      // A private page can still remember where the rider has been.
    }
  }

  private save(line: FoxLine, entry: Progress) {
    this.entries.set(line.id, entry)
    try {
      ;(this.storage ?? localStorage).setItem(BOOK, JSON.stringify(Object.fromEntries(this.entries)))
    } catch {
      // Keep this page's choices.
    }
  }

  progress(line: FoxLine) {
    return this.entries.get(line.id) ?? empty()
  }

  choose(resort?: string): FoxLine {
    const pool = this.lines.filter((l) => !resort || resort === l.resort)
    if (!pool.length) throw Error('There is no fox run here')
    const ago = (n: number) =>
      this.clock > n ? this.lines.find((l) => this.progress(l).last === this.clock - n) : undefined
    const last = ago(0)
    const rest = pool.filter((l) => pool.length === 1 || l !== last)
    const fewest = Math.min(...rest.map((l) => this.progress(l).tried))
    const available = rest.filter((l) => this.progress(l).tried === fewest)
    let choices = available
    function prefer(matches: (line: FoxLine) => boolean) {
      const subset = choices.filter(matches)
      if (subset.length) choices = subset
    }
    const finished = this.lines.filter((l) => this.progress(l).done).length
    if (!finished) prefer((l) => l.difficulty === 'Easy')
    if (finished < 3) prefer((l) => l.difficulty !== 'Hard')
    if (last) {
      prefer((l) => l.style !== last.style)
      if (!resort) {
        // Show both mountains first. Then give the rider two or three lines before loading another map.
        const previous = ago(1)
        // Save enough lines on the other mountain for the end of the tour.
        const here = available.filter((l) => l.resort === last.resort).length
        const stay =
          previous &&
          (previous.resort !== last.resort || (ago(2)?.resort !== last.resort && here * 2 >= available.length))
        prefer((l) => (stay ? l.resort === last.resort : l.resort !== last.resort))
      }
      // Try both an open line and a run in the trees on the first two suggestions.
      if (this.clock === 1) prefer((l) => Boolean(l.trees) !== Boolean(last.trees))
    }
    return choices[draw(choices.length, this.random)]
  }

  pick(line: FoxLine): Choice {
    const { picked, path } = this.progress(line)
    const unused = Array.from({ length: line.paths }, (_, i) => i).filter((i) => !picked.includes(i))
    if (unused.length && picked.length) return { line, path: unused[draw(unused.length, this.random)] }
    return { line, path: draw(line.paths, this.random, path) }
  }

  start({ line, path, day }: Choice, count: number, ghost?: number) {
    const entry = this.progress(line)
    const rolls = entry.rolls.slice()
    const jumps = day ? dailyRolls(day, count) : (ghost ?? draw(count, this.random, rolls[path]))
    while (rolls.length < line.paths) rolls.push(-1)
    rolls[path] = jumps
    const lap = entry.picked.length === line.paths ? [] : entry.picked
    const picked = lap.includes(path) ? lap : [...lap, path]
    this.save(line, { ...entry, last: ++this.clock, tried: entry.tried + 1, path, picked, rolls })
    return jumps
  }

  finish(line: FoxLine, accuracy: number, clean: boolean, chain: boolean) {
    const entry = this.progress(line)
    const done = {
      ...entry,
      done: true,
      accuracy: Math.max(entry.accuracy, accuracy),
      clean: entry.clean || clean,
      chain: entry.chain || chain,
    }
    this.save(line, done)
    return done
  }
}
