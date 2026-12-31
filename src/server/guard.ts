// What the server checks before it does any work for a request: how big it is, and which network it comes from.

import { MOST } from './board'

/** The most bytes a request may send. The longest recording fits, with room for the rest of its form. */
export const BIGGEST = MOST + 10_000

const tooBig = () => new Response('Too big', { status: 413 })

/** The request, or the answer for one that is too big. A body that does not say its length is counted as it comes. */
export async function limited(request: Request): Promise<Request | Response> {
  if (!request.body) return request
  const length = request.headers.get('content-length')
  // Cloudflare holds a sender to the length that they give.
  if (length !== null) return /^\d+$/.test(length) && Number(length) <= BIGGEST ? request : tooBig()
  const pieces: Uint8Array[] = [],
    reader = request.body.getReader()
  for (let size = 0; ;) {
    // Each piece only arrives after the one before it.
    // oxlint-disable-next-line no-await-in-loop
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > BIGGEST) {
      void reader.cancel().catch(() => {})
      return tooBig()
    }
    pieces.push(value)
  }
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    signal: request.signal,
    body: await new Blob(pieces as BlobPart[]).arrayBuffer(),
  })
}

/** What to count requests by. It is only a key in the rate limiters. With IPv6 a home gets the first four groups of its
 *  addresses, and its computers make up the rest, as often as they like. */
export function network(address: string | undefined) {
  if (!address?.includes(':')) return address ?? 'local'
  const [head, tail] = address.split('::'),
    groups = head ? head.split(':') : [],
    last = tail ? tail.split(':') : []
  if (tail !== undefined) while (groups.length + last.length < 8) groups.push('0')
  return [...groups, ...last]
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16).toString(16))
    .join(':')
}
