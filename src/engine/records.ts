// What a player has done so far, the daily mountain, and what the end of a run says about them.

import { SEASON } from './board'
import { FALL, GREAT_M, type Game } from './module'

export { GREAT_M }

export const FALLS: Record<number, { name: string; why: string } | undefined> = {
  [FALL.wash]: { name: 'Washed out', why: 'Held the skid too long' },
  [FALL.edge]: { name: 'Caught an edge', why: 'Swapped edges in a skid' },
  [FALL.landing]: { name: 'Bad landing', why: 'Came down before the trick was round' },
  [FALL.hit]: { name: 'Wiped out', why: 'Rode into something solid' },
}

/** Kept on the phone between visits. */
export interface Records {
  best: number
  far: number // metres
  runs: number
  day: string // the last daily mountain ridden, and the best score on it
  dayBest: number
}
export const NOTHING: Records = { best: 0, far: 0, runs: 0, day: '', dayBest: 0 }

export interface Run {
  score: number
  metres: number
  how: number
  kmh: number
  flock: number // the most birds at once
  day: string | null // the daily mountain it was on
}

/** A run that has ended, next to what came before it. */
export interface Ending extends Run {
  best: number // the score it had to beat: the day's on a daily mountain, the player's own on any other
  far: number // the furthest before it
  first: boolean // nothing to compare it with yet
}

/** Add a run to the records. */
export function settle(game: Game, was: Records, run: Run): { records: Records; ending: Ending } {
  const size = 7,
    at = game.reserve(size * 8)
  const data = new Float64Array(game.e.memory.buffer, at, size)
  data.set([was.best, was.far, was.runs, was.dayBest, run.score, run.metres])
  game.e.jp_records(at, size, Number(run.day !== null), Number(run.day === was.day))
  const [best, far, runs, dayBest, score, metres, before] = data
  game.e.blood_free(at, size * 8)
  return {
    records: { best, far, runs, dayBest, day: run.day ?? was.day },
    ending: { ...run, score, metres, best: before, far: was.far, first: before === 0 },
  }
}

// The first season predates numbered keys. Only write to the current season.
const recordsKey = (season: number) => (season === 1 ? 'japow-records' : `japow-records-${season}`)

/** What the phone has kept, or `known` where it keeps nothing. Another tab may have added to it since the last look. */
export function readRecords(known: Records = NOTHING, season = SEASON): Records {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(recordsKey(season)) ?? 'null')
    return typeof kept === 'object' && kept ? { ...NOTHING, ...(kept as Partial<Records>) } : { ...known }
  } catch {
    return { ...known }
  }
}
export function writeRecords(r: Records) {
  try {
    localStorage.setItem(recordsKey(SEASON), JSON.stringify(r))
  } catch {
    /* storage can be blocked */
  }
}

const two = (n: number) => String(n).padStart(2, '0')

/** The date where the player is, as 2026-12-26. Everyone who shares the date shares the mountain. */
export function today(now = new Date()) {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

/** The mountain of a day. The module knows 997 of them, and this step visits all before it repeats. */
export function dailySeed(game: Pick<Game, 'e'>, day: string) {
  const days = Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
  return game.e.jp_daily(days)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const dayName = (day: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`

/** How a run stood to the great gate. */
export function reach(metres: number) {
  const past = Math.floor(metres) - GREAT_M
  if (past >= 0) return past < 1 ? 'At the great gate' : `${past.toLocaleString('en')} m past the great gate`
  return `${(-past).toLocaleString('en')} m short of the great gate`
}

/** One line to send a friend. */
export function boast(e: Ending) {
  const on = e.day ? `Japow daily, ${dayName(e.day)}` : 'Japow'
  return `${on}: ${e.score.toLocaleString('en')} points, ${reach(e.metres).toLowerCase()}. https://japow.run`
}
