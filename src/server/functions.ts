// What the page can ask of the server. Everything that arrives is a stranger's word, so each checks what it is given.

import { createServerFn } from '@tanstack/react-start'
import type { Finished, Signed } from '../engine/board'
import type { Batch } from '../engine/stats'
import { begin, boards, finish, isDay, name } from './board'
import { busy, hasty, points, server } from './cloudflare.server'
import { check, write } from './stats'

const text = (value: unknown, most: number) => {
  if (typeof value !== 'string' || value.length > most) throw new Error('bad request')
  return value
}
const field = (from: unknown, key: string) => (from as Record<string, unknown> | null)?.[key]
const date = (value: unknown) => {
  if (!isDay(value, Date.now())) throw new Error('bad request')
  return value
}

/** Start a run on the ticket the page has, if any. Returns it stamped, the ticket for the next run, and the lists. Or
 *  null for a player who starts too many. */
export const beginRun = createServerFn({ method: 'POST' })
  .validator((data: { ticket: string | null; day: string }) => ({
    ticket: field(data, 'ticket') === null ? null : text(field(data, 'ticket'), 200),
    day: date(field(data, 'day')),
  }))
  .handler(async ({ data }) => {
    if (await hasty()) return null
    const s = await server(),
      [tickets, lists] = await Promise.all([begin(s, data.ticket), boards(s, data.day)])
    return { ...tickets, boards: lists }
  })

export const finishRun = createServerFn({ method: 'POST' })
  .validator((data: FormData) => {
    const packed = data.get('packed'),
      day = text(data.get('day'), 10),
      device = data.get('device')
    if (!(packed instanceof Blob) || (device !== 'mobile' && device !== 'desktop')) throw new Error('bad request')
    const build = text(data.get('build'), 12)
    if (!/^[0-9a-f]{12}$/.test(build)) throw new Error('bad request')
    return {
      ticket: text(data.get('ticket'), 200),
      day: day || null,
      device,
      build,
      shown: Number(data.get('shown')),
      packed,
    } as const
  })
  .handler(async ({ data }): Promise<Finished> => {
    if (await busy()) return { why: 'busy' }
    return finish(await server(), { ...data, packed: new Uint8Array(await data.packed.arrayBuffer()) })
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
  .validator((data: { day: string }) => ({ day: date(field(data, 'day')) }))
  .handler(async ({ data }) => ((await hasty()) ? null : boards(await server(), data.day)))

/** Count what happened on a page. */
export const countEvents = createServerFn({ method: 'POST' })
  .validator((data: Batch) => check(data))
  .handler(async ({ data }) => {
    const to = await points()
    if (to) write(to, data)
  })
