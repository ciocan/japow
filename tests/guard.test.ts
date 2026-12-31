// What the server turns away before it does any work: requests that are too big, and too many of them from one place.

import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { MOST } from '../src/server/board'
import { BIGGEST, limited, network } from '../src/server/guard'

const post = (body: BodyInit, headers: Record<string, string> = {}) =>
  new Request('https://japow.run/_serverFn/x', { method: 'POST', body, headers })

/** A body that does not say how long it is, and how much of it was read. */
function stream(bytes: number, piece = 10_000) {
  const read = { bytes: 0 }
  const body = new ReadableStream<Uint8Array>({
    pull(to) {
      if (read.bytes >= bytes) {
        to.close()
        return
      }
      read.bytes += piece
      to.enqueue(new Uint8Array(piece))
    },
  })
  return { read, body }
}

test('the longest run still fits', async () => {
  expect(BIGGEST).toBeGreaterThan(MOST)
  const form = new FormData()
  form.set('ticket', 't'.repeat(200))
  form.set('packed', new Blob([new Uint8Array(MOST)]))
  const length = String((await new Response(form).arrayBuffer()).byteLength)
  const request = post(form, { 'content-length': length })
  expect(await limited(request)).toBe(request)
})

test('a request that says it is too big is refused unread', async () => {
  const { read, body } = stream(BIGGEST * 10),
    before = read.bytes,
    answer = await limited(post(body, { 'content-length': String(BIGGEST + 1) }))
  expect(answer).toBeInstanceOf(Response)
  expect((answer as Response).status).toBe(413)
  expect(read.bytes - before).toBeLessThanOrEqual(10_000)
  const odd = ['-1', 'many', '1e99', ''].map((length) => limited(post('x', { 'content-length': length })))
  for (const said of await Promise.all(odd)) expect((said as Response).status).toBe(413)
})

test('a request that does not say how big it is gets counted', async () => {
  const fine = await limited(post(stream(30_000).body, { 'content-type': 'application/json' }))
  expect(fine).toBeInstanceOf(Request)
  expect((await (fine as Request).arrayBuffer()).byteLength).toBe(30_000)
  expect((fine as Request).headers.get('content-type')).toBe('application/json')

  const { read, body } = stream(BIGGEST * 10),
    answer = await limited(post(body))
  expect((answer as Response).status).toBe(413)
  expect(read.bytes).toBeLessThan(BIGGEST + 50_000) // it stopped reading
})

test('a request without a body goes straight through', async () => {
  const get = new Request('https://japow.run/about')
  expect(await limited(get)).toBe(get)
  const empty = new Request('https://japow.run/', { method: 'POST' })
  expect(await limited(empty)).toBe(empty)
})

test('one household is one player, whichever of its addresses it uses', () => {
  expect(network('203.0.113.7')).toBe('203.0.113.7')
  expect(network('203.0.113.8')).not.toBe(network('203.0.113.7'))
  // The first four groups are the network. A computer picks the other four itself, as often as it likes.
  const home = network('2001:db8:85a3:12:1:2:3:4')
  for (const same of ['2001:db8:85a3:12::1', '2001:DB8:85A3:12:ffff:ffff:ffff:ffff', '2001:0db8:85a3:0012::'])
    expect(network(same)).toBe(home)
  for (const other of ['2001:db8:85a3:13::1', '2001:db8:85a3::12:0:0:1', '2001:db8::1'])
    expect(network(other)).not.toBe(home)
  expect(network('2001:db8::1')).toBe(network('2001:db8:0:0:5::'))
  expect(network('::1')).toBe(network('0:0:0:0:9::'))
  expect(network(undefined)).toBe('local')
})

test('other websites stay locked out', () => {
  // TanStack only checks where a request comes from by itself while there is no src/start.ts. With one, the check has
  // to be in it. tools/browser/guard.mjs tries it on a build.
  for (const file of readdirSync('src').filter((f) => f.startsWith('start.')))
    expect(readFileSync(`src/${file}`, 'utf8')).toMatch(/requestMiddleware:[^\]]*csrf/i)
  expect(readFileSync('cloudflare.config.ts', 'utf8')).toContain("entrypoint: './src/server/entry.ts'")
  expect(readFileSync('src/server/entry.ts', 'utf8')).toContain('limited(request)')
})
