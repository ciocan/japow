// What the page can ask of the server. Everything that arrives is a stranger's word, so each checks what it is given.

import { createServerFn } from '@tanstack/react-start'
import type { Finished, Signed } from '../engine/board'
import { begin, boards, finish, isDay, name } from './board'
import { busy, server } from './cloudflare.server'

const text = (value: unknown, most: number) => {
  if (typeof value !== 'string' || value.length > most) throw new Error('bad request')
  return value
}
const field = (from: unknown, key: string) => (from as Record<string, unknown> | null)?.[key]
const date = (value: unknown) => {
  if (!isDay(value, Date.now())) throw new Error('bad request')
  return value
}

/** Start a run on the ticket the page has, if any. Returns it stamped, the ticket for the next run, and the lists. */
export const beginRun = createServerFn({ method: 'POST' })
  .validator((data: { ticket: string | null; day: string }) => ({
    ticket: field(data, 'ticket') === null ? null : text(field(data, 'ticket'), 200),
    day: date(field(data, 'day')),
  }))
  .handler(async ({ data }) => {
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
  .handler(async ({ data }) => boards(await server(), data.day))
