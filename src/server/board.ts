// The leaderboard's rules: who gets a ticket, which runs count and what goes on the lists. It is given the database,
// the bucket and the module, so the tests can run it without Cloudflare.

import {
  NOWHERE,
  placed,
  placeOn,
  TOP,
  type Boards,
  type Device,
  type Entry,
  type Finished,
  type Signed,
} from '../engine/board'
import type { Game, Replayed } from '../engine/module'
import { nickname } from '../engine/nickname'
import { unpack } from '../engine/recording'
import { dailySeed } from '../engine/records'
import { issue, read, sign } from './tickets'

/** Goes up when a change to the ride or the points makes old scores unfair. Both lists then start again. */
export const SEASON = 1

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
  now: () => number
}

const LIST = 'SELECT id, name, score, device FROM runs WHERE season = ? AND name IS NOT NULL AND hidden = 0'
const BEST = `ORDER BY score DESC, at LIMIT ${TOP}`

/** The lists for one date. */
export async function boards({ db }: Pick<Server, 'db'>, day: string): Promise<Boards> {
  const [today, ever] = await Promise.all([
    db.prepare(`${LIST} AND day = ? ${BEST}`).bind(SEASON, day).all(),
    db.prepare(`${LIST} ${BEST}`).bind(SEASON).all(),
  ])
  return { day, today: today.results as Entry[], ever: ever.results as Entry[] }
}

/** Whether it is this date anywhere on Earth, or was while a run that has just ended was going on. */
export function isDay(day: unknown, now: number, secs = 0): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false
  const from = Date.parse(`${day}T00:00:00Z`)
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
  let moves: Uint8Array
  try {
    moves = await unpack(s.game, run.packed)
  } catch {
    return { why: 'bad' }
  }
  const { secs, turns } = s.game.measure(moves),
    waited = (now - (ticket.started || ticket.issued)) / 1000
  if (secs > waited + SLACK || (run.day !== null && !isDay(run.day, now, secs))) return { why: 'bad' }

  const seed = run.day === null ? ticket.seed : dailySeed(s.game, run.day),
    // Neither proves anything: a long pause looks slow, and a nervous thumb looks jumpy.
    marks = [waited > secs * 1.5 + 30 && 'slow', turns > 14 && 'jitter'].filter(Boolean).join(' ')
  const kept = await s.db
    .prepare(
      `INSERT INTO runs (id, at, season, build, seed, day, device, secs, shown, marks)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
    )
    .bind(ticket.id, now, SEASON, run.build, seed, run.day, run.device, secs, run.shown, marks)
    .run()
  if (!kept.meta.changes) return { why: 'bad' } // the ticket has been used
  await s.files.put(`runs/${run.build}/${ticket.id}`, run.packed, {
    customMetadata: { seed: String(seed), day: run.day ?? '', device: run.device, shown: String(run.shown) },
  })
  if (run.build !== s.build) return { why: 'old' }

  const lists = await boards(s, run.day ?? ''),
    place = (score: number) => ({
      today: run.day === null ? null : placeOn(lists.today, score),
      ever: placeOn(lists.ever, score),
    })
  if (!placed(place(run.shown))) return { place: NOWHERE }

  const again = s.replay(seed, moves),
    score = Math.floor(again.score)
  if (!again.ended || score !== run.shown)
    console.warn({ message: 'replay differs', id: ticket.id, shown: run.shown, score, ended: again.ended })
  if (!again.ended) return { why: 'bad' }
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
    .prepare('UPDATE runs SET name = ? WHERE id = ? AND name IS NULL AND score > 0 AND at > ?')
    .bind(nick.name, ticket.id, now - SIGN_WITHIN)
    .run()
  return done.meta.changes ? { ok: true } : { ok: false, why: 'late' }
}
