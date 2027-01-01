// What players did on japow.run, from the events that the pages sent. Analytics Engine keeps them for three months.
//
//   bun run stats         the last 7 days
//   bun run stats 30      the last 30 days, up to 90
//
// The columns are the ones that `write` in src/server/stats.ts fills. Cloudflare keeps only some of the rows when many
// arrive at once, and each row then says how many it stands for. That is `_sample_interval`.

/** What it ran on. Only the frame rate and the failures say which browser, and the others leave it empty. */
interface On {
  device: string
  browser: string
  version: string
  machine: string
}
/** All events that agree in every column but their numbers. */
export interface Row extends On {
  event: string
  where: string
  what: string
  nth: number
  n: number
  secs: number // of all of them together, and so are the frames and the levels
  frames: number
  level: number
}
export interface Seen {
  what: string
  players: number
}
export interface Slow extends On {
  n: number
}

const SLOW = 50 // frames a second
const LINES = 20 // of browsers. Beyond that each has too few runs to say anything

const add = <T>(rows: T[], number: (row: T) => number) => rows.reduce((sum, row) => sum + number(row), 0),
  share = (part: number, of: number) => (of ? `${Math.round((part / of) * 100)}%` : '-'),
  cells = (name: string, values: (string | number)[]) =>
    `  ${name.padEnd(30)}${values.map((v) => (typeof v === 'number' ? String(Math.round(v)) : v).padStart(10)).join('')}`,
  onDevice = (r: On) => r.device,
  onBrowser = (r: On) => `${r.machine}, ${`${r.browser} ${r.version}`.trim()}`

/** The rows by what `key` calls them, the most common first. */
function most(rows: Row[], key: (r: Row) => string) {
  const found = new Map<string, Row[]>()
  for (const r of rows) found.set(key(r), [...(found.get(key(r)) ?? []), r])
  return [...found].map(([name, here]) => ({ name, here, n: add(here, (r) => r.n) })).sort((a, b) => b.n - a.n)
}

/** `strangers` is how many events came without a pass. */
export function report(days: number, rows: Row[], seen: Seen[], slow: Slow[], strangers = 0) {
  const title = `The last ${days} days on japow.run`,
    left = strangers
      ? [
          cells('Events left out', [strangers]),
          '  They came without a pass, from scripts or from pages closed too soon.',
        ]
      : []
  if (!rows.length) return [title, '', 'Nothing was counted.', ...left].join('\n')
  const of = (event: string) => rows.filter((r) => r.event === event),
    count = (some: Row[]) => add(some, (r) => r.n),
    starts = of('start'),
    ends = of('end'),
    quits = of('quit'),
    rides = of('frames'),
    visits = count(of('open').filter((r) => r.nth === 1)),
    step = (name: string, n: number) => cells(name, [n, share(n, visits)]),
    players = (what: string) =>
      add(
        seen.filter((s) => s.what === what),
        (s) => s.players,
      )
  const lines = [
    title,
    '',
    cells('Visits', [visits]),
    step('started a run', count(starts.filter((r) => r.nth === 1))),
    step('finished one', count(ends.filter((r) => r.nth === 1))),
    step('started a second', count(starts.filter((r) => r.nth === 2))),
    '',
    cells('New players', [players('new')]),
    cells('Returning players', [players('back')]),
    '',
    // A run is lost when the phone closed the page without telling it.
    cells('Runs', ['started', 'finished', 'quit', 'lost', 'length']),
  ]
  for (const { name, n } of most(starts, (r) => r.where)) {
    const here = (some: Row[]) => some.filter((r) => r.where === name),
      finished = count(here(ends)),
      quit = count(here(quits)),
      ridden = [...here(ends), ...here(quits)],
      length = finished + quit ? `${Math.round(add(ridden, (r) => r.secs) / (finished + quit))} s` : '-'
    lines.push(cells(name, [n, finished || '-', quit, Math.max(n - finished - quit, 0), length]))
  }
  const pace = (key: (r: On) => string) =>
      most(rides, key).map(({ name, here, n }) => {
        const under = add(
            slow.filter((s) => key(s) === name),
            (s) => s.n,
          ),
          level = (add(here, (r) => r.level) / n).toFixed(1)
        return cells(name, [n, add(here, (r) => r.frames) / add(here, (r) => r.secs), share(under, n), level])
      }),
    browsers = pace(onBrowser)
  lines.push('', cells('Frame rate', ['runs', 'a second', `under ${SLOW}`, 'detail']), ...pace(onDevice), '')
  lines.push(...browsers.slice(0, LINES))
  if (browsers.length > LINES) lines.push(`  and ${browsers.length - LINES} more with fewer runs`)
  lines.push('  Detail is the step down from full detail, 0 to 4.')
  for (const [heading, found] of [
    ['Pages opened', most(of('open'), (r) => r.where)],
    ['Buttons', most(of('press'), (r) => r.what)],
    ['Failures', most(of('trouble'), (r) => `${r.what}, ${onBrowser(r)}`)],
  ] as const) {
    lines.push('', `  ${heading}`, ...found.map(({ name, n }) => cells(name, [n])))
    if (!found.length) lines.push('  none')
  }
  if (left.length) lines.push('', ...left)
  return lines.join('\n')
}

type Answer = Record<string, string | number>

async function ask(sql: string) {
  const cf = Bun.spawn(['npx', 'cf', 'analytics-engine', 'sql', 'query', '--quiet', '--body', `${sql} FORMAT JSON`], {
      stderr: 'inherit',
    }),
    said = await new Response(cf.stdout).text()
  if (await cf.exited) throw new Error(said || 'cf failed')
  const { data } = JSON.parse(said.slice(said.indexOf('{'))) as { data: Answer[] }
  return data
}

const ran = (r: Answer) => ({
  device: String(r.device),
  browser: String(r.browser),
  version: String(r.version),
  machine: String(r.machine),
  n: Number(r.n),
})

if (import.meta.main) {
  const days = Number(Bun.argv[2] ?? 7)
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('give a number of days from 1 to 90')
  // The rows of the first hour have no player in blob8. They were thinned out, so they say nothing.
  const all = `timestamp > NOW() - INTERVAL '${days}' DAY AND blob8 != ''`,
    since = `${all} AND blob9 != 'no'`, // it is empty in rows from before there were passes
    n = 'SUM(_sample_interval) AS n',
    on = 'blob4 AS device, blob5 AS browser, blob6 AS version, blob7 AS machine'
  const [rows, seen, slow, strangers] = await Promise.all([
    ask(
      `SELECT blob1 AS event, blob2 AS place, blob3 AS what, ${on}, double2 AS nth, ${n},
         SUM(_sample_interval * double1) AS secs, SUM(_sample_interval * double1 * double5) AS frames,
         SUM(_sample_interval * double6) AS level
       FROM japow WHERE ${since} GROUP BY event, place, what, device, browser, version, machine, nth`,
    ),
    ask(
      `SELECT blob3 AS what, COUNT(DISTINCT blob8) AS players FROM japow WHERE ${since} AND blob1 = 'open' GROUP BY what`,
    ),
    ask(
      `SELECT ${on}, ${n} FROM japow WHERE ${since} AND blob1 = 'frames' AND double5 < ${SLOW}
       GROUP BY device, browser, version, machine`,
    ),
    ask(`SELECT ${n} FROM japow WHERE ${all} AND blob9 = 'no'`),
  ])
  console.log(
    report(
      days,
      rows.map((r) =>
        Object.assign(ran(r), {
          event: String(r.event),
          where: String(r.place),
          what: String(r.what),
          nth: Number(r.nth),
          secs: Number(r.secs),
          frames: Number(r.frames),
          level: Number(r.level),
        }),
      ),
      seen.map((r) => ({ what: String(r.what), players: Number(r.players) })),
      slow.map(ran),
      Number(strangers[0]?.n ?? 0),
    ),
  )
}
