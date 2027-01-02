// The stats: what the page counts, what the server takes from it, and what `bun run stats` makes of the result.

import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { BOARD_TABS } from '../src/engine/board'
import { recognise } from '../src/engine/browser'
import { RULES, type Mode } from '../src/engine/mode'
import { BUTTONS, FOX_RESORTS, GROUP_DOORS, MOST, type Batch, type Event } from '../src/engine/stats'
import { check, write, type Point } from '../src/server/stats'
import { report, type Row } from '../tools/stats'

const sent: Batch[] = []
let reachable = true
await mock.module('../src/server/functions', () => ({
  countEvents: ({ data }: { data: Batch }) => {
    if (!reachable) return Promise.reject(new Error('no connection'))
    sent.push(structuredClone(data))
    return Promise.resolve()
  },
}))
// This page has its pass from the start. The tests about waiting for one bring their own.
await mock.module('../src/engine/pass', () => ({
  pass: { settled: true, now: 'a pass', get: () => Promise.resolve('a pass') },
}))
const { Counter } = await import('../src/engine/counter')

/** A browser's storage, or one that refuses. */
function storage(blocked = false) {
  const kept = new Map<string, string>(),
    may = () => {
      if (blocked) throw new Error('storage is blocked')
    }
  return {
    getItem: (key: string) => (may(), kept.get(key) ?? null),
    setItem: (key: string, value: string) => (may(), void kept.set(key, value)),
    removeItem: (key: string) => (may(), void kept.delete(key)),
  }
}
// The page asks for its pointer to tell a phone from a computer.
globalThis.matchMedia ??= (() => ({ matches: true })) as unknown as typeof matchMedia
const was = globalThis.localStorage
const browser = (of: ReturnType<typeof storage>) => {
  globalThis.localStorage = of as unknown as Storage
}
beforeEach(() => {
  sent.length = 0
  reachable = true
  browser(storage())
})
afterEach(() => {
  globalThis.localStorage = was
})

const events = () => sent.flatMap((b) => b.events)
const names = () => events().map((e) => e.event)
/** Let what waits for the end of a frame go out. */
const settle = () => new Promise((done) => setTimeout(done, 5))
const fell = { what: 'wash', metres: 412.7, score: 1830.4 } as const
function ride(counter: InstanceType<typeof Counter>, secs: number, fps = 60) {
  for (let i = 0; i < secs * fps; i++) counter.frame(1000 / fps, 1)
}

test('a visit with two runs tells the whole way through', async () => {
  const counter = new Counter()
  counter.visit('play')
  counter.ready()
  counter.start('new')
  ride(counter, 20)
  counter.end(fell)
  counter.start('daily')
  ride(counter, 5, 30)
  counter.quit()
  await settle()
  expect(names()).toEqual(['open', 'start', 'end', 'frames', 'start', 'quit', 'frames'])
  const [open, first, end, frames, second, quit, slow] = events()
  expect(open).toMatchObject({ where: 'play', what: 'new', nth: 1 })
  expect(open.secs).toBeGreaterThan(0)
  expect(first).toMatchObject({ what: 'new', nth: 1 })
  expect(end).toMatchObject({ what: 'wash', nth: 1, metres: 412, score: 1830 })
  expect(end.secs).toBeCloseTo(20, 1)
  expect(frames).toMatchObject({ level: 1 })
  expect(frames.fps).toBeCloseTo(60, 0)
  expect(second).toMatchObject({ what: 'daily', nth: 2 })
  expect(quit.secs).toBeCloseTo(5, 1)
  expect(slow.fps).toBeCloseTo(30, 0)
  // Everything the page counts is something the server knows.
  for (const batch of sent) expect(check(batch).events).toEqual(batch.events)
})

test('a Practice visit counts the fall without sending the score or distance', async () => {
  const counter = new Counter()
  counter.visit('practice')
  counter.ready()
  counter.start('new')
  ride(counter, 10)
  counter.end(fell)
  await settle()
  expect(names()).toEqual(['open', 'start', 'end', 'frames'])
  const end = events()[2]
  expect(end).toMatchObject({ event: 'end', where: 'practice', what: 'wash' })
  expect(end).not.toHaveProperty('score')
  expect(end).not.toHaveProperty('metres')
  for (const batch of sent) expect(check(batch).events).toEqual(batch.events)
  const kept = check({ ...sent[0], events: [{ ...end, ...fell }] })
  expect(kept.events).toEqual([end])
})

test('nothing is sent while somebody rides', async () => {
  const counter = new Counter()
  counter.visit('play')
  counter.ready()
  await settle()
  sent.length = 0
  counter.start('new')
  ride(counter, 3)
  counter.press('sound')
  await settle()
  expect(sent).toEqual([])
  counter.end(fell)
  expect(sent).toEqual([]) // not in the frame of the fall either
  await settle()
  expect(names()).toEqual(['start', 'press', 'end', 'frames'])
})

test('a pause does not start another run', async () => {
  const counter = new Counter()
  counter.visit('play')
  counter.start('new')
  counter.start('new')
  counter.end(fell)
  counter.end(fell)
  counter.quit()
  await settle()
  expect(names().filter((n) => n !== 'frames')).toEqual(['start', 'end'])
})

test('leaving before the game has loaded still counts as a visit', () => {
  const counter = new Counter()
  counter.visit('play')
  counter.leave()
  expect(events()).toMatchObject([{ event: 'open', where: 'play', secs: 0, nth: 1 }])
})

test('a page that closes in the middle of a run sends the quit at once', () => {
  const counter = new Counter()
  counter.visit('rusutsu')
  counter.ready()
  counter.start('')
  ride(counter, 2)
  counter.leave()
  expect(names()).toEqual(['open', 'start', 'quit', 'frames'])
})

test('a game that cannot start says why, once', () => {
  const counter = new Counter()
  counter.visit('play')
  counter.trouble('webgl')
  counter.leave()
  expect(events()).toMatchObject([
    { event: 'open', secs: 0 },
    { event: 'trouble', what: 'webgl' },
  ])
})

test('the test builds count nothing', async () => {
  const counter = new Counter()
  counter.visit('')
  counter.ready()
  counter.start('new')
  ride(counter, 1)
  counter.press('sound')
  counter.end(fell)
  counter.trouble('start')
  counter.leave()
  await settle()
  expect(sent).toEqual([])
})

test('without a connection the game goes on', async () => {
  reachable = false
  const counter = new Counter()
  counter.visit('play')
  counter.ready()
  counter.start('new')
  counter.end(fell)
  await settle()
  expect(sent).toEqual([])
})

test('a long time on one page cannot fill the memory', () => {
  const counter = new Counter()
  counter.visit('about')
  for (let i = 0; i < MOST * 3; i++) counter.press('go')
  counter.leave()
  expect(events().length).toBeLessThanOrEqual(MOST)
})

/** One visit at a time of our choosing: the ID it was counted under, and whether that was new. */
function visit(at: number) {
  sent.length = 0
  const counter = new Counter(() => at)
  counter.visit('play')
  counter.leave()
  return { id: sent[0].id, what: events()[0].what }
}

test('many presses in a long ride do not push out its end', () => {
  const counter = new Counter()
  counter.visit('rusutsu')
  counter.start('')
  ride(counter, 1)
  for (let i = 0; i < MOST * 3; i++) counter.press('map')
  counter.leave()
  expect(names().filter((n) => n !== 'press')).toEqual(['start', 'open', 'quit', 'frames'])
  expect(events().length).toBeLessThanOrEqual(MOST)
  expect(check(sent[0]).events).toHaveLength(events().length)
})

test('the same browser keeps its ID for a year and then gets another', () => {
  const start = Date.UTC(2026, 11, 31),
    day = 86_400_000,
    first = visit(start)
  expect(first.id).toMatch(/^[0-9a-f]{32}$/)
  expect(first.what).toBe('new')
  expect(visit(start + 300 * day)).toEqual({ id: first.id, what: 'back' })
  const later = visit(start + 366 * day)
  expect(later.id).not.toBe(first.id)
  expect(later.what).toBe('new')
})

/** A pass that comes when the test says so, or does not. */
function slowPass() {
  const { promise, resolve } = Promise.withResolvers<string | null>()
  const mine = { settled: false, now: null as string | null, get: () => promise }
  const settled = (got: string | null) => {
    Object.assign(mine, { settled: true, now: got })
    resolve(got)
    return settle()
  }
  return { mine, settled }
}

test('the first events wait for the pass, but not on a page that goes away', async () => {
  const { mine, settled } = slowPass(),
    counter = new Counter(Date.now, mine)
  counter.visit('play')
  counter.ready()
  await settle()
  expect(sent).toEqual([])
  await settled('mine')
  expect(sent.map((b) => [b.pass, b.events.length])).toEqual([['mine', 1]])

  sent.length = 0
  const closed = new Counter(Date.now, slowPass().mine)
  closed.visit('play')
  closed.leave(true)
  expect(sent.map((b) => [b.pass, b.events.length])).toEqual([[null, 1]])
})

test('a pass that comes during a ride sends nothing until the ride is over', async () => {
  const { mine, settled } = slowPass(),
    counter = new Counter(Date.now, mine)
  counter.visit('play')
  counter.ready()
  counter.start('new')
  ride(counter, 1)
  await settled('mine')
  expect(sent).toEqual([])
  counter.end(fell)
  await settle()
  expect(sent).toHaveLength(1)
  expect(names()).toEqual(['open', 'start', 'end', 'frames'])
})

test('a browser that gets no pass is still counted, and says so', async () => {
  const { mine, settled } = slowPass(),
    counter = new Counter(Date.now, mine)
  counter.visit('play')
  counter.trouble('webgl')
  await settled(null)
  expect(sent.map((b) => b.pass)).toEqual([null])
  expect(names()).toEqual(['open', 'trouble'])
})

test('a button pressed before the page is ready does not make a new player look like an old one', () => {
  const counter = new Counter()
  counter.visit('play')
  counter.press('about-link')
  counter.ready()
  expect(events().find((e) => e.event === 'open')?.what).toBe('new')
})

test('turning it off deletes the ID, sends nothing and lasts', () => {
  const counter = new Counter()
  counter.visit('about')
  counter.press('go')
  expect(counter.on).toBe(true)
  counter.turn(false)
  expect(counter.on).toBe(false)
  counter.press('go')
  counter.leave()
  expect(sent).toEqual([])
  expect(localStorage.getItem('japow-stats')).toBe('off')

  const next = new Counter()
  expect(next.on).toBe(false)
  next.visit('play')
  next.ready()
  next.start('new')
  next.leave()
  expect(sent).toEqual([])

  next.turn(true)
  next.visit('play')
  next.leave()
  expect(events()).toMatchObject([{ event: 'open', what: 'new' }])
})

test('turning it off in another tab stops this one', () => {
  const counter = new Counter()
  counter.visit('play')
  new Counter().turn(false)
  counter.leave()
  expect(sent).toEqual([])
})

test('a browser that blocks storage is counted, and can still turn it off', () => {
  browser(storage(true))
  const counter = new Counter()
  counter.visit('play')
  counter.leave()
  counter.visit('about')
  counter.leave()
  expect(new Set(sent.map((b) => b.id)).size).toBe(1)
  sent.length = 0
  counter.turn(false)
  expect(counter.on).toBe(false)
  counter.visit('play')
  counter.leave()
  expect(sent).toEqual([])
})

test('a browser is known by its own name, and not by the ones it pretends to be', () => {
  const kit = 'AppleWebKit/605.1.15 (KHTML, like Gecko)',
    blink = 'AppleWebKit/537.36 (KHTML, like Gecko)',
    iphone = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) ${kit}`,
    android = `Mozilla/5.0 (Linux; Android 10; K) ${blink}`,
    windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64',
    mac = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${kit}`
  for (const [agent, touches, ...expected] of [
    [`${iphone} Version/26.1 Mobile/15E148 Safari/604.1`, 5, 'Safari', '26.1', 'iPhone'],
    [`${iphone} CriOS/143.0.7499.38 Mobile/15E148 Safari/604.1`, 5, 'Chrome', '143', 'iPhone'],
    [`${iphone} FxiOS/146.2 Mobile/15E148 Safari/604.1`, 5, 'Firefox', '146.2', 'iPhone'],
    // Inside another app, or started from the home screen, an iPhone names no browser.
    [`${iphone} Mobile/15E148 Instagram 400.0.0.1`, 5, 'other', '', 'iPhone'],
    [`${android} Chrome/143.0.0.0 Mobile Safari/537.36`, 5, 'Chrome', '143', 'Android'],
    [`${android} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`, 5, 'Samsung', '28', 'Android'],
    ['Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', 5, 'Firefox', '146', 'Android'],
    [`${windows}) ${blink} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0`, 0, 'Edge', '143', 'Windows'],
    [`${windows}) ${blink} Chrome/141.0.0.0 Safari/537.36 OPR/125.0.0.0`, 10, 'Opera', '125', 'Windows'],
    [`${mac} Version/26.0 Safari/605.1.15`, 0, 'Safari', '26', 'Mac'],
    [`${mac} Version/26.0 Safari/605.1.15`, 5, 'Safari', '26', 'iPad'], // an iPad says that it is a Mac
    [
      `Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${blink} Chrome/143.0.0.0 Safari/537.36`,
      0,
      'Chrome',
      '143',
      'ChromeOS',
    ],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0', 0, 'Firefox', '146', 'Linux'],
    ['', 0, 'other', '', 'other'],
  ] as [string, number, string, string, string][]) {
    const { browser, version, machine } = recognise(agent, touches)
    expect([browser, version, machine]).toEqual(expected)
    // The server takes whatever the page can say.
    const event = { event: 'frames', where: 'play', what: '', secs: 9, browser, version, machine }
    expect(check(batch(event)).events).toEqual([event as Event])
  }
})

test('only the frame rate and the failures say which browser it was', () => {
  const counter = new Counter()
  counter.visit('play')
  counter.start('new')
  ride(counter, 1)
  counter.press('sound')
  counter.quit()
  counter.trouble('graphics')
  const told = events().filter((e) => e.browser !== undefined)
  expect(told.map((e) => e.event)).toEqual(['frames', 'trouble'])
  for (const e of told) expect(e).toEqual({ ...e, ...recognise(navigator.userAgent, 0) })
  // And the server does not write it down next to anything else.
  const press = { event: 'press', where: 'play', what: 'share' }
  expect(check(batch({ ...press, browser: 'Chrome', version: '143', machine: 'Mac' })).events).toEqual([press as Event])
})

test('the server takes no other text about a browser', () => {
  const frames = { event: 'frames', where: 'play', what: '', browser: 'Chrome', version: '143', machine: 'Android' }
  expect(check(batch(frames)).events).toHaveLength(1)
  for (const wrong of [
    { browser: 'Radu' },
    { browser: 7 },
    { version: '143; Pixel 9' },
    { version: 143 },
    { machine: 'Pixel 9 of Radu' },
  ])
    expect(check(batch({ ...frames, ...wrong })).events).toEqual([])
})

const ID = '0123456789abcdef0123456789abcdef'
const batch = (...of: unknown[]) => ({ id: ID, device: 'mobile', events: of })

test('the server refuses what no page sends', () => {
  const open = { event: 'open', where: 'play', what: 'new' }
  for (const bad of [
    null,
    'open',
    {},
    { ...batch(open), id: 'Radu' },
    { ...batch(open), id: `${ID}0` },
    { ...batch(open), device: 'fridge' },
    { ...batch(open), events: 'open' },
    { ...batch(open), pass: 7 },
    { ...batch(open), pass: 'p'.repeat(201) },
    batch(),
    batch(...Array.from({ length: MOST + 1 }, () => open)),
  ])
    expect(() => check(bad)).toThrow('bad request')
})

test('the server leaves out events it does not know', () => {
  const good: Event = { event: 'press', where: 'play', what: 'share' }
  const known = check(
    batch(
      good,
      null,
      { event: 'login', where: 'play', what: 'new' },
      { event: 'open', where: 'my address', what: 'new' },
      { event: 'press', where: 'play', what: 'my name' },
      { event: 'press', where: 'constructor', what: 'share' },
      { event: 'constructor', where: 'play', what: 'share' },
      { event: 'end', where: 'rusutsu', what: 'wash' }, // a ride on a resort has no end
      { event: 'start', where: 'about', what: 'new' },
      { event: 'start', where: 'edge', what: 'new' },
    ),
  )
  expect(known.events).toEqual([good])
})

test('the server only takes numbers that make sense, and drops the rest of what it is sent', () => {
  const run = { event: 'end', where: 'play', what: 'hit' }
  for (const secs of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1e12, '5', null])
    expect(check(batch({ ...run, secs })).events).toEqual([])
  expect(check(batch({ ...run, secs: 5, name: 'Radu', x: 12 })).events).toEqual([{ ...run, secs: 5 } as Event])
})

test('each number has a column of its own', () => {
  const points: Point[] = []
  write(
    { writeDataPoint: (p) => void points.push(p) },
    check(
      batch(
        { event: 'end', where: 'play', what: 'edge', secs: 31.5, nth: 2, metres: 640, score: 2100 },
        {
          event: 'frames',
          where: 'hirafu',
          what: '',
          secs: 90,
          fps: 57.5,
          level: 2,
          browser: 'Safari',
          version: '26.1',
          machine: 'iPhone',
        },
      ),
    ),
    true,
  )
  expect(points.map(({ blobs, doubles }) => ({ blobs, doubles }))).toEqual([
    { blobs: ['end', 'play', 'edge', 'mobile', '', '', '', ID, 'yes'], doubles: [31.5, 2, 640, 2100, 0, 0] },
    {
      blobs: ['frames', 'hirafu', '', 'mobile', 'Safari', '26.1', 'iPhone', ID, 'yes'],
      doubles: [90, 0, 0, 0, 57.5, 2],
    },
  ])
})

test('a row says whether the page had a pass, and never which one', () => {
  const points: Point[] = [],
    sent = { ...batch({ event: 'open', where: 'play', what: 'new' }), pass: 'pass.secret' }
  for (const checked of [true, false]) write({ writeDataPoint: (p) => void points.push(p) }, check(sent), checked)
  expect(points.map((p) => p.blobs[8])).toEqual(['yes', 'no'])
  expect(JSON.stringify(points)).not.toContain('secret')
})

test('no two rows share an index, because Cloudflare drops rows of an index that fills quickly', () => {
  const points: Point[] = [],
    press = { event: 'press', where: 'play', what: 'sound' },
    full = check(batch(...Array.from({ length: MOST }, () => press)))
  for (let i = 0; i < 2; i++) write({ writeDataPoint: (p) => void points.push(p) }, full, true)
  const indexes = points.map((p) => p.indexes[0])
  expect(new Set(indexes).size).toBe(MOST * 2)
  for (const index of indexes) {
    expect(index.startsWith(`${ID}:`)).toBe(true)
    expect(index.length).toBeLessThanOrEqual(96) // the longest that Cloudflare takes
  }
})

test('Updates counts visits and buttons without recording leaderboard rows or a selected date', async () => {
  const counter = new Counter()
  counter.visit('updates')
  counter.ready()
  counter.press('season-scores')
  counter.press('2026-12-26')
  counter.press('how-to-ride')
  counter.press('friends-link')
  counter.leave()
  await settle()
  expect(events().map(({ where, event, what }) => [where, event, what])).toEqual([
    ['updates', 'open', 'new'],
    ['updates', 'press', 'season-scores'],
    ['updates', 'press', 'how-to-ride'],
    ['updates', 'press', 'friends-link'],
  ])
  for (const batch of sent) expect(check(batch).events).toEqual(batch.events)
  expect(
    check(batch({ event: 'press', where: 'updates', what: 'season-scores', name: 'Snow', day: '2026-12-26' })).events,
  ).toEqual([{ event: 'press', where: 'updates', what: 'season-scores' }])
  expect(check(batch({ event: 'start', where: 'updates', what: 'new' })).events).toHaveLength(0)
})

test('every mode that is counted gets through to the server', () => {
  for (const mode of Object.keys(RULES) as Mode[]) {
    if (mode === 'resort') continue // it sends the name of the resort
    const { events } = check(batch({ event: 'start', where: mode, what: 'new' }))
    expect(`${mode} ${events.length}`).toBe(`${mode} ${RULES[mode].stats ? 1 : 0}`)
  }
  expect(RULES.resort.stats).toBe('rides')
})

test('fox run stats count a finish without the score, distance or line', () => {
  for (const what of ['new', 'daily']) {
    expect(check(batch({ event: 'start', where: 'fox', what })).events).toEqual([
      { event: 'start', where: 'fox', what },
    ])
  }
  expect(
    check(batch({ event: 'end', where: 'fox', what: '', score: 4218, metres: 984, line: 'a line' })).events,
  ).toEqual([{ event: 'end', where: 'fox', what: '' }])
  expect(check(batch({ event: 'end', where: 'fox', what: 'landing' })).events).toEqual([])
})

test('every button with an ID is counted', () => {
  const found = new Set<string>([...BOARD_TABS, ...FOX_RESORTS, ...GROUP_DOORS])
  for (const file of readdirSync('src/components').filter((f) => f.endsWith('.tsx'))) {
    const text = readFileSync(`src/components/${file}`, 'utf8')
    for (const [, id] of text.matchAll(
      /<(?:button|BigButton|DetailButton|fieldset|Link|Away|Game|a)\s+[^>]*?\bid="([\w-]+)"/g,
    ))
      found.add(id)
  }
  expect<string[]>([...BUTTONS].sort()).toEqual([...found].sort())
})

const row = (event: string, where: string, what: string, nth: number, n: number, rest: Partial<Row> = {}): Row => ({
  event,
  where,
  what,
  nth,
  n,
  device: 'mobile',
  secs: 0,
  frames: 0,
  level: 0,
  browser: '',
  version: '',
  machine: '',
  ...rest,
})
const IPHONE = { browser: 'Safari', version: '26.1', machine: 'iPhone' },
  PIXEL = { browser: 'Chrome', version: '143', machine: 'Android' },
  PC = { browser: 'Edge', version: '143', machine: 'Windows' }

test('the report adds up', () => {
  const text = report(
    7,
    [
      row('open', 'play', 'new', 1, 80, { secs: 160 }),
      row('open', 'play', 'back', 1, 20, { secs: 20 }),
      row('open', 'about', 'new', 2, 9, { secs: 3 }),
      row('start', 'play', 'new', 1, 75),
      row('start', 'play', 'new', 2, 40),
      row('start', 'rusutsu', '', 1, 10),
      row('end', 'play', 'wash', 1, 70, { secs: 2100 }),
      row('end', 'play', 'hit', 2, 30, { secs: 900 }),
      row('quit', 'play', '', 0, 5, { secs: 50 }),
      row('quit', 'rusutsu', '', 0, 8, { secs: 2400 }),
      row('press', 'play', 'share', 0, 6),
      row('press', 'play', 'sound', 0, 14),
      row('frames', 'play', '', 0, 60, { secs: 1800, frames: 108_000, level: 10, ...IPHONE }),
      row('frames', 'play', '', 0, 40, { secs: 1200, frames: 57_000, level: 40, ...PIXEL }),
      row('frames', 'play', '', 0, 20, { secs: 600, frames: 72_000, device: 'desktop', ...PC }),
      row('trouble', 'play', 'webgl', 0, 2, PIXEL),
      row('trouble', 'play', 'graphics', 0, 1, IPHONE),
    ],
    [
      { what: 'new', players: 78 },
      { what: 'back', players: 12 },
    ],
    [
      { device: 'mobile', n: 1, ...IPHONE },
      { device: 'mobile', n: 24, ...PIXEL },
    ],
  )
  const line = (start: string) => text.split('\n').find((l) => l.trim().startsWith(start)) ?? ''
  expect(line('Visits')).toMatch(/100$/)
  expect(line('started a run')).toMatch(/85 +85%/)
  expect(line('finished one')).toMatch(/70 +70%/)
  expect(line('started a second')).toMatch(/40 +40%/)
  expect(line('New players')).toMatch(/78$/)
  expect(line('Returning players')).toMatch(/12$/)
  // 115 started, 100 finished and 5 quit. The other 10 were never heard of again.
  expect(line('play')).toMatch(/115 +100 +5 +10 +29 s/)
  expect(line('rusutsu')).toMatch(/10 +- +8 +2 +300 s/)
  expect(text.indexOf('sound')).toBeLessThan(text.indexOf('share'))
  expect(line('mobile')).toMatch(/100 +55 +25% +0\.5/)
  expect(line('desktop')).toMatch(/20 +120 +0% +0\.0/)
  expect(line('iPhone, Safari 26.1')).toMatch(/60 +60 +2% +0\.2/)
  expect(line('Android, Chrome 143')).toMatch(/40 +48 +60% +1\.0/)
  expect(line('Windows, Edge 143')).toMatch(/20 +120 +0% +0\.0/)
  expect(line('webgl, Android, Chrome 143')).toMatch(/2$/)
  expect(line('graphics, iPhone, Safari 26.1')).toMatch(/1$/)
})

test('the report separates reading Updates from opening its scores', () => {
  const text = report(
    7,
    [
      row('open', 'updates', 'new', 1, 12),
      row('open', 'updates', 'back', 2, 5),
      row('press', 'updates', 'season-scores', 0, 8),
    ],
    [],
    [],
  )
  expect(text).toMatch(/Pages opened\n +updates +17\n/)
  expect(text).toMatch(/Buttons\n +season-scores +8\n/)
})

test('the report of an empty week does not divide by nothing', () => {
  const text = report(7, [], [], [])
  expect(text).toContain('Nothing was counted')
  expect(text).not.toMatch(/NaN|Infinity|left out/)
})

test('the report says how much came without a pass', () => {
  for (const rows of [[], [row('open', 'play', 'new', 1, 80, { secs: 160 })]])
    expect(report(7, rows, [], [], 1234)).toMatch(/Events left out +1234\n/)
})

test('a visit with friends counts the controls and the run without the invitation or results', async () => {
  const counter = new Counter()
  counter.visit('friends')
  counter.ready()
  for (const id of ['group-create', 'group-line', 'group-copy', 'group-ready', 'group-start', 'not-a-button'])
    counter.press(id)
  counter.start('new')
  ride(counter, 7)
  counter.end({ what: '', metres: 984, score: 4218 })
  counter.press('group-again')
  counter.leave()
  await settle()
  expect(
    events()
      .filter((e) => e.event === 'press')
      .map((e) => e.what),
  ).toEqual(['group-create', 'group-line', 'group-copy', 'group-ready', 'group-start', 'group-again'])
  const end = events().find((e) => e.event === 'end')!
  expect(end).toEqual({ event: 'end', where: 'friends', what: '', nth: 1, secs: 7 })
  for (const sent of events()) {
    expect(sent.where).toBe('friends')
    expect(sent).not.toHaveProperty('metres')
    expect(sent).not.toHaveProperty('score')
  }
  expect(
    check(
      batch({
        ...end,
        key: 'private',
        name: 'nobody',
        score: 4218,
        metres: 984,
        line: 'a line',
        ticket: 'private',
        draw: 3012,
      }),
    ).events,
  ).toEqual([end])
  expect(check(batch({ event: 'end', where: 'friends', what: 'landing' })).events).toHaveLength(0)
})
