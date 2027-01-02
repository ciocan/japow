// The server's side of the stats. It takes only events that a page can really send, and writes them to Cloudflare's
// Analytics Engine, which deletes them after three months. The player's address and country stay out.

import { RULES, type Mode } from '../engine/mode'
import { FALL } from '../engine/module'
import {
  BROWSERS,
  BUTTONS,
  MACHINES,
  MOST,
  TROUBLES,
  type Batch,
  type Browser,
  type Event,
  type Machine,
  type What,
} from '../engine/stats'
import { PLACES } from '../resorts'

/** The part of Analytics Engine that this uses. */
export interface Point {
  indexes: string[]
  blobs: string[]
  doubles: number[]
}
export interface Points {
  writeDataPoint: (point: Point) => void
}

const kinds = (stats: 'runs' | 'rides') =>
    (Object.keys(RULES) as Mode[]).filter((mode) => RULES[mode].stats === stats && mode !== 'resort'),
  RUNS = kinds('runs'),
  RIDES = [...RUNS, ...kinds('rides'), ...PLACES.map((p) => p.map)],
  PAGES = [...RIDES, 'about', 'resorts', 'updates']

/** Where each event can happen, and what can be said about it. */
const KNOWN = new Map<unknown, { where: readonly string[]; what: readonly string[] }>(
  Object.entries({
    open: { where: PAGES, what: ['new', 'back'] },
    start: { where: RIDES, what: ['new', 'daily', ''] },
    end: { where: [...RUNS, 'fox', 'friends'], what: [...Object.keys(FALL), ''] },
    quit: { where: RIDES, what: [''] },
    press: { where: PAGES, what: BUTTONS },
    frames: { where: RIDES, what: [''] },
    trouble: { where: PAGES, what: TROUBLES },
  } satisfies Record<What, { where: readonly string[]; what: readonly string[] }>),
)

/** The columns double1 to double6. Rows that are already there keep their order, so a new one goes at the end. */
const NUMBERS = ['secs', 'nth', 'metres', 'score', 'fps', 'level'] as const
const HIGHEST = 1e9 // no score, distance or time gets near it

const oneOf = <T extends string>(names: readonly T[], sent: unknown): sent is T =>
  (names as readonly unknown[]).includes(sent)

/** What it ran on, nothing if the event does not say, or null if no browser would say it. */
function ran({ event, browser, version, machine }: Record<string, unknown>) {
  if ((event !== 'frames' && event !== 'trouble') || browser === undefined) return {}
  if (!oneOf<Browser>(BROWSERS, browser) || !oneOf<Machine>(MACHINES, machine)) return null
  if (typeof version !== 'string' || !/^(?:\d{1,4}(?:\.\d{1,4})?)?$/.test(version)) return null
  return { browser, version, machine }
}

/** The event with only what belongs in it, or nothing if no page of this version sends it. */
function known(sent: unknown): Event[] {
  if (typeof sent !== 'object' || !sent) return []
  const { event, where, what, ...rest } = sent as Record<string, unknown>,
    may = KNOWN.get(event)
  if (typeof where !== 'string' || typeof what !== 'string') return []
  if (!may?.where.includes(where) || !may.what.includes(what)) return []
  if ((where === 'fox' || where === 'friends') && event === 'end' && what !== '') return []
  const clean: Event = { event: event as What, where, what }
  for (const name of NUMBERS) {
    if ((where === 'practice' || where === 'fox' || where === 'friends') && (name === 'score' || name === 'metres'))
      continue
    const n = rest[name]
    if (n === undefined) continue
    if (typeof n !== 'number' || !(n >= 0 && n < HIGHEST)) return []
    clean[name] = n
  }
  const on = ran(sent as Record<string, unknown>)
  return on ? [{ ...clean, ...on }] : []
}

/** What a page sent. An event that this version does not know is left out, since a page can be older than the server. */
export function check(sent: unknown): Batch {
  const { id, device, pass, events } = (sent ?? {}) as Record<string, unknown>
  if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) throw new Error('bad request')
  if (device !== 'mobile' && device !== 'desktop') throw new Error('bad request')
  if (pass != null && (typeof pass !== 'string' || pass.length > 200)) throw new Error('bad request')
  if (!Array.isArray(events) || !events.length || events.length > MOST) throw new Error('bad request')
  return { id, device, pass: pass ?? null, events: events.flatMap(known) }
}

/** tools/stats.ts reads these columns by number.
 *
 *  Cloudflare thins out the rows of an index that fills quickly, and a page sends the whole of a run at once. With the
 *  player's ID as the index, 7 events came out as 4 rows. So every row has an index of its own.
 *
 *  `checked` is whether the page had a pass. A page that was closed too soon has none, and neither has a script. */
export function write(points: Points, { id, device, events }: Batch, checked: boolean) {
  for (const e of events)
    points.writeDataPoint({
      indexes: [`${id}:${crypto.randomUUID()}`],
      blobs: [
        e.event,
        e.where,
        e.what,
        device,
        e.browser ?? '',
        e.version ?? '',
        e.machine ?? '',
        id,
        checked ? 'yes' : 'no',
      ],
      doubles: NUMBERS.map((name) => e[name] ?? 0),
    })
}
