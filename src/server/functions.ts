// What the page can ask of the server. Everything that arrives is a stranger's word, so each checks what it is given.

import { createServerFn } from '@tanstack/react-start'
import type { Finished, Signed } from '../engine/board'
import type { Batch } from '../engine/stats'
import { archive, begin, boards, finish, isDay, name, pastList } from './board'
import { admit, busy, database, hasty, holder, points, server } from './cloudflare.server'
import { check, write } from './stats'

const text = (value: unknown, most: number) => {
  if (typeof value !== 'string' || value.length > most) throw new Error('bad request')
  return value
}
const field = (from: unknown, key: string) => (from as Record<string, unknown> | null)?.[key]
const challenge = (value: unknown) => {
  if (value !== undefined && typeof value !== 'boolean') throw new Error('bad request')
  return value === true
}
const date = (value: unknown) => {
  if (!isDay(value, Date.now())) throw new Error('bad request')
  return value
}

/** Start a run on the ticket the page has, if any. Returns it stamped, the ticket for the next run, and the lists. Or
 *  null for a player who starts too many. */
export const beginRun = createServerFn({ method: 'POST' })
  .validator((data: { ticket: string | null; day: string; fox?: boolean }) => ({
    fox: challenge(field(data, 'fox')),
    ticket: field(data, 'ticket') === null ? null : text(field(data, 'ticket'), 200),
    day: date(field(data, 'day')),
  }))
  .handler(async ({ data }) => {
    if (await hasty()) return null
    const s = await server(),
      [tickets, lists] = await Promise.all([begin(s, data.ticket), boards(s, data.day, data.fox)])
    return { ...tickets, boards: lists }
  })

/** Swap Turnstile's answer for a pass. Null for a browser that does not get one. */
export const checkIn = createServerFn({ method: 'POST' })
  .validator((data: { answer: string }) => ({ answer: text(field(data, 'answer'), 2048) }))
  .handler(async ({ data }) => ((await hasty()) ? null : admit(data.answer)))

export const finishRun = createServerFn({ method: 'POST' })
  .validator((data: FormData) => {
    const packed = data.get('packed'),
      day = text(data.get('day'), 10),
      device = data.get('device'),
      pass = data.get('pass')
    if (!(packed instanceof Blob) || (device !== 'mobile' && device !== 'desktop')) throw new Error('bad request')
    const fox = data.get('fox')
    if (fox !== null && (fox !== '1' || !day)) throw new Error('bad request')
    const build = text(data.get('build'), 12)
    if (!/^[0-9a-f]{12}$/.test(build)) throw new Error('bad request')
    return {
      ticket: text(data.get('ticket'), 200),
      day: day || null,
      fox: fox === '1',
      device,
      build,
      shown: Number(data.get('shown')),
      packed,
      pass: pass === null ? null : text(pass, 200),
    } as const
  })
  .handler(async ({ data: { pass, ...run } }): Promise<Finished> => {
    const who = await holder(pass)
    // Pages from before there were passes send none at all, and need the new version.
    if (!who) return { why: pass === null ? 'old' : 'pass' }
    if (await busy(who)) return { why: 'busy' }
    return finish(await server(), { ...run, packed: new Uint8Array(await run.packed.arrayBuffer()) })
  })

export const nameRun = createServerFn({ method: 'POST' })
  .validator((data: { ticket: string; name: string }) => ({
    ticket: text(field(data, 'ticket'), 200),
    name: text(field(data, 'name'), 60),
  }))
  .handler(async ({ data }): Promise<Signed> => {
    if (await busy()) return { ok: false, why: 'busy' }
    return name(await server(), data.ticket, data.name)
  })

export const readBoards = createServerFn({ method: 'GET' })
  .validator((data: { day: string; fox?: boolean }) => ({
    day: date(field(data, 'day')),
    fox: challenge(field(data, 'fox')),
  }))
  .handler(async ({ data }) => ((await hasty()) ? null : boards({ db: database() }, data.day, data.fox)))

export const readArchive = createServerFn({ method: 'GET' })
  .validator((data: { season: number; day: string | null }) => pastList(field(data, 'season'), field(data, 'day')))
  .handler(async ({ data }) => ((await hasty()) ? null : archive(database(), data)))

/** Count what happened on a page. */
export const countEvents = createServerFn({ method: 'POST' })
  .validator((data: Batch) => check(data))
  .handler(async ({ data }) => {
    const who = await holder(data.pass),
      to = await points(who)
    if (to) write(to, data, who !== null)
  })
