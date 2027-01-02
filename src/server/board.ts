// The leaderboard's rules: who gets a ticket, which runs count and what goes on the lists. It is given the database,
// the bucket and the module, so the tests can run it without Cloudflare.

import {
  NOWHERE,
  placed,
  placeOn,
  SEASON,
  TOP,
  type Boards,
  type Device,
  type Entry,
  type Finished,
  type Score,
  type Signed,
} from '../engine/board'
import { MOVE, type Game, type Replayed } from '../engine/module'
import { nickname } from '../engine/nickname'
import { unpack } from '../engine/recording'
import { dailySeed } from '../engine/records'
import { issue, read, sign } from './tickets'

/** The largest recording taken, in bytes. The longest run that ranks is about a quarter of it. */
export const MOST = 400_000

const HOUR = 3_600_000,
  SIGN_WITHIN = HOUR / 2,
  SLACK = 3 // seconds the clocks may disagree by

/** The parts of D1 and R2 that this uses. */
export interface Statement {
  bind: (...values: unknown[]) => Statement
  first: () => Promise<unknown>
  all: () => Promise<{ results: unknown[] }>
  run: () => Promise<{ meta: { changes: number } }>
}
export interface Db {
  prepare: (sql: string) => Statement
}
export interface Files {
  put: (key: string, value: Uint8Array, options?: { customMetadata?: Record<string, string> }) => Promise<unknown>
}

export interface Server {
  db: Db
  files: Files
  key: CryptoKey
  build: string
  game: Pick<Game, 'e' | 'measure' | 'columns'>
  replay: (seed: number, moves: Uint8Array) => Replayed
  replayFox?: (day: string, moves: Uint8Array) => Promise<Replayed>
  now: () => number
}

const NAMED = 'FROM runs WHERE season = ? AND name IS NOT NULL AND hidden = 0'
const VISIBLE = NAMED + ' AND fox = 0'
const LIST = `SELECT id, name, score, device ${VISIBLE}`
const BEST = `ORDER BY score DESC, at LIMIT ${TOP}`

/** The lists for one date. */
export async function boards({ db }: Pick<Server, 'db'>, day: string, fox = false): Promise<Boards> {
  if (fox) {
    const { results } = await db
      .prepare(`SELECT id, name, score, device ${NAMED} AND fox = 1 AND day = ? ${BEST}`)
      .bind(SEASON, day)
      .all()
    return { day, fox: true, today: results as Entry[], ever: [] }
  }
  const [today, ever] = await Promise.all([
    db.prepare(`${LIST} AND day = ? ${BEST}`).bind(SEASON, day).all(),
    db.prepare(`${LIST} ${BEST}`).bind(SEASON).all(),
  ])
  return { day, today: today.results as Entry[], ever: ever.results as Entry[] }
}

/** Past dates are for reading only. A new run still has to pass isDay. */
export function pastList(season: unknown, day: unknown) {
  if (typeof season !== 'number' || !Number.isInteger(season) || season < 1 || season >= SEASON)
    throw new Error('bad request')
  if (day !== null) {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) throw new Error('bad request')
    const time = Date.parse(day)
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== day) throw new Error('bad request')
  }
  return { season, day }
}

/** Only the final standings need the list of dates. Skip days with no public scores. */
export async function archive(db: Db, { season, day }: ReturnType<typeof pastList>) {
  const list = `SELECT name, score, device ${VISIBLE}`
  if (day !== null) {
    const { results } = await db.prepare(`${list} AND day = ? ${BEST}`).bind(season, day).all()
    return { scores: results as Score[], days: null }
  }
  const [scores, dates] = await Promise.all([
    db.prepare(`${list} ${BEST}`).bind(season).all(),
    db.prepare(`SELECT DISTINCT day ${VISIBLE} AND day IS NOT NULL ORDER BY day DESC`).bind(season).all(),
  ])
  return { scores: scores.results as Score[], days: (dates.results as { day: string }[]).map((row) => row.day) }
}

/** Whether it is this date anywhere on Earth, or was while a run that has just ended was going on. */
export function isDay(day: unknown, now: number, secs = 0): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false
  const from = Date.parse(`${day}T00:00:00Z`)
  if (!Number.isFinite(from) || new Date(from).toISOString().slice(0, 10) !== day) return false
  return now > from - 14 * HOUR && now < from + 36 * HOUR + secs * 1000 + HOUR
}

/** Stamp a ticket with the time its run starts, and hand out the one for the run after it. */
export async function begin(s: Server, signed: string | null) {
  const now = s.now(),
    ticket = signed === null ? null : await read(signed, s.key, now)
  const [stamped, next] = await Promise.all([
    ticket && sign({ ...ticket, started: now }, s.key),
    sign(issue(now), s.key),
  ])
  return { stamped, next }
}

export interface Run {
  fox?: boolean
  ticket: string
  day: string | null
  device: Device
  build: string
  shown: number // the score on the player's screen
  packed: Uint8Array
}

/** Keep a finished run, and ride it again if it looks like placing. */
export async function finish(s: Server, run: Run): Promise<Finished> {
  const now = s.now(),
    ticket = await read(run.ticket, s.key, now)
  if (!ticket || run.packed.length > MOST || !Number.isSafeInteger(run.shown) || run.shown < 0) return { why: 'bad' }
  if (run.fox && (run.day === null || !s.replayFox)) return { why: 'bad' }
  let moves: Uint8Array
  try {
    moves = await unpack(s.game, run.packed)
  } catch {
    return { why: 'bad' }
  }
  const { secs, turns } = s.game.measure(moves),
    waited = (now - (ticket.started || ticket.issued)) / 1000
  if (secs > waited + SLACK || (run.day !== null && !isDay(run.day, now, secs))) return { why: 'bad' }

  // A resort always starts on seed 1. Its date chooses the survey, path and five jumps.
  const seed = run.fox ? 1 : run.day === null ? ticket.seed : dailySeed(s.game, run.day),
    // Neither proves anything: a long pause looks slow, and a nervous thumb looks jumpy.
    marks = [waited > secs * 1.5 + 30 && 'slow', turns > 14 && 'jitter'].filter(Boolean).join(' ')
  const kept = await s.db
    .prepare(
      `INSERT INTO runs (id, at, season, build, seed, day, device, secs, shown, marks, fox)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
    )
    .bind(ticket.id, now, SEASON, run.build, seed, run.day, run.device, secs, run.shown, marks, Number(!!run.fox))
    .run()
  if (!kept.meta.changes) return { why: 'bad' } // the ticket has been used
  await s.files.put(`runs/${run.build}/${ticket.id}`, run.packed, {
    customMetadata: {
      ...(run.fox ? { fox: '1' } : {}),
      seed: String(seed),
      day: run.day ?? '',
      device: run.device,
      shown: String(run.shown),
    },
  })
  if (run.build !== s.build) return { why: 'old' }

  const lists = await boards(s, run.day ?? '', run.fox),
    place = (score: number) => ({
      today: run.day === null ? null : placeOn(lists.today, score),
      ever: run.fox ? null : placeOn(lists.ever, score),
    })
  if (!placed(place(run.shown))) return { place: NOWHERE }

  const again = run.fox ? await s.replayFox!(run.day!, moves) : s.replay(seed, moves),
    score = Math.floor(again.score)
  if (!again.ended || score !== run.shown)
    console.warn({ message: 'replay differs', id: ticket.id, shown: run.shown, score, ended: again.ended })
  if (!again.ended || (run.fox && (again.frames * MOVE !== moves.length || score !== run.shown))) return { why: 'bad' }
  await s.db
    .prepare('UPDATE runs SET score = ?, metres = ?, how = ? WHERE id = ?')
    .bind(score, Math.floor(again.metres), again.how, ticket.id)
    .run()
  return { place: place(score) }
}

/** Put a name to a run that has been checked. */
export async function name(s: Server, signed: string, typed: string): Promise<Signed> {
  const now = s.now(),
    ticket = await read(signed, s.key, now),
    nick = nickname(typed)
  if (!ticket) return { ok: false, why: 'bad' }
  if (nick.name === undefined) return { ok: false, why: 'name' }
  const done = await s.db
    .prepare('UPDATE runs SET name = ? WHERE id = ? AND season = ? AND name IS NULL AND score > 0 AND at > ?')
    .bind(nick.name, ticket.id, SEASON, now - SIGN_WITHIN)
    .run()
  return done.meta.changes ? { ok: true } : { ok: false, why: 'late' }
}
