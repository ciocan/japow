// The leaderboard's rules, on a real database and the real module: honest runs get on, and forged ones do not.

import { Database } from 'bun:sqlite'
import { afterEach, expect, setDefaultTimeout, spyOn, test } from 'bun:test'
import { SEASON, TOP, ordinal, placeOn, placeIn, standing, type Boards, type Score } from '../src/engine/board'
import { POWDER_BOARD, RANKED } from '../src/engine/mode'
import { FORWARD_STANCE, OVER, RAIL_LINE, RIDING, RIGHT_FOOT, RUN, TRAINING } from '../src/engine/module'
import { nickname } from '../src/engine/nickname'
import { pack, Recorder } from '../src/engine/recording'
import { dailySeed } from '../src/engine/records'
import {
  archive,
  begin,
  boards,
  finish,
  isDay,
  name,
  pastList,
  type Run,
  type Server,
  type Statement,
} from '../src/server/board'
import { KEEPS, makeKey, read } from '../src/server/tickets'
import { clamp, loadGame, start } from './ride'

setDefaultTimeout(30_000)
const schema = await Bun.file(new URL('../migrations/0001_runs.sql', import.meta.url)).text(),
  foxSchema = await Bun.file(new URL('../migrations/0002_fox.sql', import.meta.url)).text(),
  page = await loadGame(),
  judge = await loadGame()

/** D1's way of asking, on Bun's SQLite. */
function d1(db: Database) {
  const prepare = (sql: string, values: unknown[] = []): Statement => ({
    bind: (...v) => prepare(sql, v),
    first: () => Promise.resolve(db.query(sql).get(...(values as string[]))),
    all: () => Promise.resolve({ results: db.query(sql).all(...(values as string[])) }),
    run: () => Promise.resolve({ meta: { changes: db.query(sql).run(...(values as string[])).changes } }),
  })
  return { prepare }
}

const NOON = Date.UTC(2026, 11, 26, 12)
async function setUp() {
  const db = new Database(':memory:')
  db.run(schema)
  db.run(foxSchema)
  const kept = new Map<string, Uint8Array>(),
    clock = { now: NOON },
    row = db.query('SELECT key FROM secret').get() as { key: string }
  let replays = 0
  const server: Server = {
    db: d1(db),
    files: { put: (key, value) => Promise.resolve(kept.set(key, value)) },
    key: await makeKey(row.key),
    build: 'now',
    game: judge,
    replay: (seed, moves) => {
      replays++
      return judge.replay(seed, RANKED, moves)
    },
    now: () => clock.now,
  }
  return { server, clock, db, kept, replays: () => replays, secret: row.key }
}
type Set = Awaited<ReturnType<typeof setUp>>

/** Ride a mountain for a while, and then fall. */
function ride(seed: number, secs: number) {
  const recorder = new Recorder(page)
  start(page, seed, RANKED)
  for (let t = 0; t < 60 * 200; t++) {
    const h = page.hud
    let s = clamp(page.aim(h.speed * 0.75, false) * 2.6, -0.6, 0.6)
    if (h.skid > 0) s = 0
    else if (h.wear > 0.8) s /= 2
    const now = recorder.take(1 / 60, t > secs * 60 ? 1 : s, 0, 0)
    page.build(0)
    for (let i = 0; i < 2 && page.build(2) !== -2; i++);
    page.frame(now.dt, now.steer, 0, 0, 0.5, 300, 1)
    if (page.hud.mode === OVER && page.hud.clock > 0.75) break
  }
  const moves = recorder.moves!
  return { moves, shown: Math.floor(page.hud.score), secs: moves.length / 4 / 60 }
}

const seedOf = (ticket: string) => Number(ticket.split('.')[1])

/** Take a ticket and ride an honest run with it. The server's clock moves on by as long as it takes. */
async function honest({ server, clock }: Set, secs = 8, day: string | null = null) {
  const spare = await begin(server, null),
    { stamped } = await begin(server, spare.next),
    ridden = ride(day ? dailySeed(page, day) : seedOf(spare.next), secs)
  clock.now += Math.ceil(ridden.secs * 1000) + 400
  const run: Run = {
    ticket: stamped!,
    day,
    device: 'mobile',
    build: 'now',
    shown: ridden.shown,
    packed: await pack(page, ridden.moves),
  }
  return { ...ridden, run }
}

const warn = spyOn(console, 'warn').mockImplementation(() => {})
afterEach(() => void warn.mockClear())

test('starting the season leaves old runs in place and out of both lists', async () => {
  const { db, server } = await setUp()
  db.run(
    "INSERT INTO runs (id, at, season, build, seed, device, secs, shown, score, name, day) VALUES ('before', 1, 1, 'then', 1, 'desktop', 9, 90000, 90000, 'First', '2026-12-26')",
  )
  expect(await boards(server, '2026-12-26')).toMatchObject({ today: [], ever: [] })
  expect(db.query('SELECT score FROM runs WHERE season=1').get()).toEqual({ score: 90000 })
})

test('the archive shows only published scores and dates, with the original order and limit', async () => {
  const { db, server, replays } = await setUp()
  const insert = db.query(`INSERT INTO runs (id, at, season, build, seed, device, secs, shown, score, name, day, hidden)
    VALUES (?, ?, ?, 'then', 1, 'mobile', 9, 99999, ?, ?, ?, ?)`)
  const first = '2026-12-26',
    last = '2026-12-28'
  insert.run('new', 0, SEASON, 999, 'Current', last, 0)
  insert.run('hidden', 0, 1, 999, 'Hidden', '2026-12-27', 1)
  insert.run('private', 0, 1, 999, null, '2026-12-29', 0)
  insert.run('later', 9, 1, 100, 'Later', first, 0)
  insert.run('early', 2, 1, 100, 'Early', first, 0)
  insert.run('daily', 5, 1, 20, 'Daily', last, 0)
  for (let i = 0; i < TOP; i++) insert.run(String(i), i, 1, 90 - i, 'Powder', null, 0)
  const whole = await archive(server.db, pastList(1, null))
  const tied: Score[] = [
    { name: 'Early', score: 100, device: 'mobile' },
    { name: 'Later', score: 100, device: 'mobile' },
  ]
  expect(whole.days).toEqual([last, first])
  expect(whole.scores).toHaveLength(TOP)
  expect(whole.scores.slice(0, 2)).toEqual(tied)
  expect(whole.scores.at(-1)?.score).toBe(90 - (TOP - 3))
  expect((await archive(server.db, pastList(1, first))).scores).toEqual(tied)
  expect((await archive(server.db, pastList(1, last))).scores).toEqual([{ name: 'Daily', score: 20, device: 'mobile' }])
  expect((await archive(server.db, pastList(1, '2026-12-27'))).scores).toEqual([])
  db.run("UPDATE runs SET hidden = 1 WHERE id = 'daily'")
  expect((await archive(server.db, pastList(1, null))).days).toEqual([first])
  expect((await boards(server, last)).ever.map((e) => e.name)).toEqual(['Current'])
  expect(replays()).toBe(0)
})

test('the archive takes only a finished season and a real date or the whole season', () => {
  for (const season of [undefined, '1', null, 0, -1, 1.5, SEASON, SEASON + 1, NaN, Infinity])
    expect(() => pastList(season, null)).toThrow('bad request')
  for (const day of [undefined, false, 1, '', '2026-2-2', '2026-02-29', '2026-13-01', '2026-12-26T00:00:00Z'])
    expect(() => pastList(1, day)).toThrow('bad request')
})

test('a nickname form left open at the end of a season cannot change the final standings', async () => {
  const all = await setUp(),
    { run } = await honest(all)
  expect((await finish(all.server, run)).place?.ever).toBe(1)
  all.db.run('UPDATE runs SET season = 1')
  expect(await name(all.server, run.ticket, 'Last')).toEqual({ ok: false, why: 'late' })
  expect(all.db.query('SELECT name FROM runs').get()).toEqual({ name: null })
})

test('an honest run is checked, named and listed', async () => {
  const all = await setUp(),
    { server, kept, db } = all,
    { run } = await honest(all, 8, '2026-12-26')
  expect(await finish(server, run)).toEqual({ place: { today: 1, ever: 1 } })
  expect(await boards(server, '2026-12-26')).toMatchObject({ today: [], ever: [] }) // not before it has a name
  expect(await name(server, run.ticket, '  Yuki  san ')).toEqual({ ok: true })
  const entry = { name: 'Yuki san', score: run.shown, device: 'mobile' as const, id: run.ticket.split('.')[0] }
  expect(await boards(server, '2026-12-26')).toEqual({ day: '2026-12-26', today: [entry], ever: [entry] })
  expect((await boards(server, '2026-12-27')).today).toEqual([])
  expect([...kept.keys()]).toEqual([`runs/now/${entry.id}`])
  expect(warn).not.toHaveBeenCalled()
  // Taking it off the lists leaves the run where it is.
  db.run('UPDATE runs SET hidden = 1')
  expect((await boards(server, '2026-12-26')).ever).toEqual([])
})

test('a run on a new mountain counts for the season only', async () => {
  const all = await setUp(),
    { run } = await honest(all)
  expect(await finish(all.server, run)).toEqual({ place: { today: null, ever: 1 } })
})

test('a made-up score is worth what the moves earn', async () => {
  const all = await setUp(),
    { run, shown } = await honest(all)
  expect(await finish(all.server, { ...run, shown: 9_999_999 })).toEqual({ place: { today: null, ever: 1 } })
  await name(all.server, run.ticket, 'Cheat')
  expect((await boards(all.server, '')).ever[0].score).toBe(shown)
  expect(warn).toHaveBeenCalledTimes(1)
})

test('copying the thumbs from practice can earn only the ordinary daily score', async () => {
  const { server, clock } = await setUp()
  const day = '2026-12-26',
    seed = dailySeed(page, day)
  const { next } = await begin(server, null)
  const { stamped } = await begin(server, next)
  // Start on the practice rail and ride straight to the end of the pipe.
  // Independently copy what the thumbs did. The page has no recording to send.
  const tape = new Recorder(page),
    thumbs = new Recorder(page)
  const mode = RIDING + RUN + TRAINING + RAIL_LINE + RIGHT_FOOT + FORWARD_STANCE + POWDER_BOARD
  start(page, seed, mode)
  let steel = false
  for (let i = 0; i < 600; i++) {
    const turn = i > 260 ? 1 : 0
    thumbs.take(1 / 60, turn, 0, 0)
    page.prepare()
    page.frame(1 / 60, turn, 0, 0, 0.46, 300, 1, tape.at)
    if (page.hud.grind > 0) steel = true
  }
  expect(steel).toBe(true)
  expect(page.hud.mode).toBe(OVER)
  expect(tape.moves).toBeNull()
  const shown = Math.floor(page.hud.score)
  const moves = thumbs.moves!
  expect(judge.replay(seed, mode, moves)).toMatchObject({ ended: false, score: 0, frames: 0 })
  const ranked = judge.replay(seed, RANKED, moves)
  expect(ranked.ended).toBe(true)
  expect(Math.floor(ranked.score)).not.toBe(shown)
  clock.now += 10500
  const run: Run = { ticket: stamped!, day, shown, device: 'mobile', build: 'now', packed: await pack(page, moves) }
  expect(await finish(server, run)).toEqual({ place: { today: 1, ever: 1 } })
  await name(server, run.ticket, 'Birch')
  const lists = await boards(server, day)
  for (const list of [lists.today, lists.ever]) {
    expect(list.map((e) => e.score)).toEqual([Math.floor(ranked.score)])
  }
  expect(warn).toHaveBeenCalledTimes(1)
})

test('a ticket is good for one run', async () => {
  const all = await setUp(),
    { run } = await honest(all)
  await finish(all.server, run)
  expect(await finish(all.server, run)).toEqual({ why: 'bad' })
  expect(await name(all.server, run.ticket, 'One')).toEqual({ ok: true })
  expect(await name(all.server, run.ticket, 'Two')).toEqual({ ok: false, why: 'late' })
  // Stamping it again does not make it a new one.
  const again = await begin(all.server, run.ticket)
  expect(await finish(all.server, { ...run, ticket: again.stamped! })).toEqual({ why: 'bad' })
})

test('forged tickets, days, moves and clocks are refused, and never replayed', async () => {
  const all = await setUp(),
    { server, clock } = all,
    { run } = await honest(all),
    parts = run.ticket.split('.')
  const forged = (i: number, value: string) => parts.map((p, k) => (k === i ? value : p)).join('.')
  const bad: Partial<Run>[] = [
    { ticket: '' },
    { ticket: forged(0, 'a'.repeat(24)) },
    { ticket: forged(1, '5') }, // a mountain of their own choosing
    { ticket: forged(3, String(NOON - 9e5)) },
    { ticket: forged(4, '0'.repeat(64)) },
    { day: '2026-12-29' },
    { day: '2026-13-45' },
    { day: 'x' },
    { packed: new Uint8Array([1, 2, 3]) },
    { packed: new Uint8Array(500_000) },
    { shown: -1 },
    { shown: 1.5 },
    { shown: NaN },
  ]
  const answers = await Promise.all(bad.map((change) => finish(server, { ...run, ...change })))
  for (const answer of answers) expect(answer).toEqual({ why: 'bad' })
  // It takes as long to ride a run as the run is long.
  clock.now = Number(parts[3]) + 1000
  expect(await finish(server, run)).toEqual({ why: 'bad' })
  clock.now += KEEPS + 1e6
  expect(await finish(server, run)).toEqual({ why: 'bad' })
  expect(all.replays()).toBe(0)
  expect(all.db.query('SELECT count(*) AS n FROM runs').get()).toEqual({ n: 0 })
})

test('a run that never fell, or fell on another mountain, does not rank', async () => {
  const all = await setUp(),
    { run, moves } = await honest(all)
  const cut = await pack(page, moves.slice(0, 4 * 120))
  expect(await finish(all.server, { ...run, packed: cut })).toEqual({ why: 'bad' })
  expect(await name(all.server, run.ticket, 'Nobody')).toEqual({ ok: false, why: 'late' })
  const other = await honest(all, 8, '2026-12-26')
  expect((await finish(all.server, { ...other.run, day: null, shown: 9e6 })).place?.today ?? null).toBeNull()
})

test('only runs that could place are replayed, and every run is kept', async () => {
  const all = await setUp(),
    { server, db, kept } = all
  for (let i = 0; i < 10; i++)
    db.run(
      `INSERT INTO runs (id, at, season, build, seed, device, secs, shown, score, name) VALUES ('${i}', ${i}, ${SEASON}, 'now', 1, 'desktop', 9, 9, ${90000 + i}, 'Bot ${i}')`,
    )
  const { run } = await honest(all)
  expect(await finish(server, run)).toEqual({ place: { today: null, ever: null } })
  expect(all.replays()).toBe(0)
  expect(await name(server, run.ticket, 'Me')).toEqual({ ok: false, why: 'late' })
  expect(kept.size).toBe(1)
  const { ever } = await boards(server, '')
  expect(ever.map((e) => e.name)).toEqual(Array.from({ length: 10 }, (_, i) => `Bot ${9 - i}`))
})

test('a run on another version is kept but not ranked', async () => {
  const all = await setUp(),
    { run } = await honest(all)
  expect(await finish(all.server, { ...run, build: 'old' })).toEqual({ why: 'old' })
  expect(all.kept.size).toBe(1)
  expect(all.replays()).toBe(0)
})

test('a run played in slow motion is marked', async () => {
  const all = await setUp(),
    { run, secs } = await honest(all)
  all.clock.now += Math.ceil(secs * 1000) + 60_000
  await finish(all.server, run)
  expect(all.db.query('SELECT marks FROM runs').get()).toEqual({ marks: 'slow' })
})

test('a name has half an hour to arrive', async () => {
  const all = await setUp(),
    { run } = await honest(all)
  await finish(all.server, run)
  all.clock.now += 1_900_000
  expect(await name(all.server, run.ticket, 'Late')).toEqual({ ok: false, why: 'late' })
})

test('tickets from another database mean nothing here', async () => {
  const [one, two] = await Promise.all([setUp(), setUp()])
  expect(one.secret).toMatch(/^[0-9a-f]{64}$/)
  expect(one.secret).not.toBe(two.secret)
  const { next } = await begin(one.server, null)
  expect(await read(next, one.server.key, NOON)).toMatchObject({ started: 0, issued: NOON })
  expect(await read(next, two.server.key, NOON)).toBeNull()
  expect((await begin(two.server, next)).stamped).toBeNull()
})

/** Hours into 26 December, in UTC. */
const at = (h: number) => Date.UTC(2026, 11, 26) + h * 3_600_000

test('a date counts while it is that date somewhere', () => {
  expect([-15, -13, 0, 23, 35, 38].map((h) => isDay('2026-12-26', at(h)))).toEqual([
    false,
    true,
    true,
    true,
    true,
    false,
  ])
})

test('places go to whoever got there first', () => {
  const list = [50, 40, 40, 30].map((score) => ({ score }))
  expect([60, 50, 45, 40, 10, 0].map((s) => placeOn(list, s))).toEqual([1, 2, 2, 4, 5, null])
  const full = Array.from({ length: 10 }, (_, i) => ({ score: 100 - i }))
  expect([91, 92, 200].map((s) => placeOn(full, s))).toEqual([null, 10, 1])
  expect([1, 2, 3, 4, 10, 11, 12, 13, 21].map(ordinal).join(' ')).toBe('1st 2nd 3rd 4th 10th 11th 12th 13th 21st')
  expect(standing({ today: 3, ever: 9 })).toBe(`3rd today, 9th in Season ${SEASON}`)
  expect(standing({ today: null, ever: 1 })).toBe(`1st in Season ${SEASON}`)
  const none: Boards = { day: '', today: [], ever: [] }
  expect(placeOn(none.ever, 5)).toBe(1)
})

test('names are short, readable and fit for children', () => {
  const good = ['Yuki', 'wasd p', 'ゆき', '雪の子', 'Łukasz', 'Zoë-7', 'J.R.', 'Grape', 'Hancock', 'Dickens']
  for (const n of good) expect(nickname(n).name).toBe(n.normalize('NFKC'))
  expect(nickname('  a   b  ').name).toBe('a b')
  expect(nickname('Ｙｕｋｉ').name).toBe('Yuki')
  const bad = [
    '',
    'a',
    ' a ',
    'thirteen char',
    '<b>hi</b>',
    'a\u202eb',
    '...',
    'e\u0301\u0302\u0303\u0304x',
    'fuck',
    'F.u.c.k',
    'sh1t',
    'big d1ck',
  ]
  for (const n of bad) expect(nickname(n).name).toBeUndefined()
})

test('Romanian swear words are refused, and the good words around them are not', () => {
  const bad =
    'Pula|PULĂ|pulă mea|pula69|pul4|p.u.l.a|sugi pula|sugipula|plm|Muie|mu1e|muieee|muie steaua|pizdă|p1zda|pizdos'
  const more = 'futuți|fututi|futu-i|curvă|căcat|coaie|labagiu|târfă|tarfe|poponar|bulangiu|gaozar|sloboz|cur'
  for (const n of `${bad}|${more}`.split('|')) expect([n, nickname(n).wrong]).toEqual([n, 'Pick another name'])
  const good =
    'Popular|Manipulator|Populatie|Scapula|Future|Futurama|Curve|Curcubeu|Muierea|Communist|Curtis|Securea|Cacatua'
  for (const n of good.split('|')) expect([n, nickname(n).name]).toEqual([n, n])
})

// The ticket names a date. Only the server chooses its line, snow, birds and rolls.
test('a Daily fox run has its own top ten and never takes a place on the mountain', async () => {
  const all = await setUp()
  const day = '2026-12-26'
  const { server, db } = all
  const { run } = await honest(all, 1, day)
  let checked = 0
  server.replayFox = (date, moves) => {
    checked++
    expect(date).toBe(day)
    return Promise.resolve({ ended: true, score: run.shown, metres: 1130, frames: moves.length / 4, how: 0, flock: 9 })
  }
  expect(await finish(server, { ...run, fox: true })).toEqual({ place: { today: 1, ever: null } })
  expect(checked).toBe(1)
  expect(all.replays()).toBe(0)
  expect(await boards(server, day, true)).toEqual({ day, fox: true, today: [], ever: [] })
  expect(await name(server, run.ticket, 'Yuki')).toEqual({ ok: true })
  const fox = await boards(server, day, true)
  expect(fox.today).toHaveLength(1)
  expect(fox.today[0]).toMatchObject({ name: 'Yuki', score: run.shown })
  expect(fox.ever).toEqual([])
  expect(placeIn(fox, run.shown, day)).toEqual({ today: 2, ever: null })
  expect(await boards(server, day)).toEqual({ day, today: [], ever: [] })
  expect((await boards(server, '2026-12-27', true)).today).toEqual([])
  expect(await finish(server, run)).toEqual({ why: 'bad' })
  const regular = (await honest(all, 1, day)).run
  expect(await finish(server, regular)).toEqual({ place: { today: 1, ever: 1 } })
  expect(await name(server, regular.ticket, 'Hana')).toEqual({ ok: true })
  expect((await boards(server, day, true)).today).toEqual(fox.today)
  expect((await boards(server, day)).ever.map((e) => e.name)).toEqual(['Hana'])
  db.run('UPDATE runs SET season = 1')
  expect((await archive(server.db, pastList(1, null))).scores.map((e) => e.name)).toEqual(['Hana'])
})

for (const [bad, reason] of [
  ['date', 'a missing date'],
  ['unfinished', 'an early finish'],
  ['extra', 'extra moves'],
  ['points', 'a mismatched score'],
]) {
  test('the Daily fox run rejects ' + reason, async () => {
    const all = await setUp()
    const day = '2026-12-26'
    const { server } = all
    const { run } = await honest(all, 1, day)
    server.replayFox = (_, moves) =>
      Promise.resolve({
        ended: bad !== 'unfinished',
        score: run.shown + Number(bad === 'points'),
        metres: 1084,
        frames: moves.length / 4 - Number(bad === 'extra'),
        how: 0,
        flock: 0,
      })
    expect(await finish(server, { ...run, fox: true, day: bad === 'date' ? null : day })).toEqual({ why: 'bad' })
    expect(await name(server, run.ticket, 'Kiri')).toEqual({ ok: false, why: 'late' })
    expect((await boards(server, day, true)).today).toEqual([])
  })
}
test('a date that rolls over to March cannot start a second board', () => {
  expect(isDay('2027-02-29', Date.UTC(2027, 2, 1))).toBe(false)
  expect(isDay('2028-02-29', Date.UTC(2028, 1, 29))).toBe(true)
})

test('adding the Daily fox run leaves earlier names and scores on the same boards', async () => {
  const existing = new Database(':memory:')
  try {
    existing.run(schema)
    existing
      .query(
        "INSERT INTO runs (id,at,season,build,seed,device,secs,shown,score,name,day) VALUES ('old',1,1,'first',1,'desktop',10,99,99,'Snow','2026-07-10'),('later',2,?, 'second',1,'mobile',14,151,151,'Rain','2026-12-26')",
      )
      .run(SEASON)
    existing.run(foxSchema)
    const db = d1(existing)
    expect((await archive(db, pastList(1, '2026-07-10'))).scores.map((s) => s.name)).toEqual(['Snow'])
    const lists = await boards({ db }, '2026-12-26')
    expect(lists.today).toEqual(lists.ever)
    expect(lists.ever.map((s) => s.name)).toEqual(['Rain'])
    expect((await boards({ db }, '2026-12-26', true)).today).toEqual([])
    expect(existing.query('SELECT COUNT(*) AS n FROM runs WHERE fox=0').get()).toEqual({ n: 2 })
    expect(() => existing.run("UPDATE runs SET fox=1,day=NULL WHERE id='later'")).toThrow()
  } finally {
    existing.close(true)
  }
})
