// A ticket lets one run onto the leaderboard. It names the mountain, so a player cannot pick one, and the time, so a
// run cannot arrive sooner than it could have been ridden. The signature means the server need not remember it.

export interface Ticket {
  id: string
  seed: number
  issued: number // milliseconds
  started: number // 0 until the run begins
}

/** How long a page may sit open and still use the ticket it has. */
export const KEEPS = 7 * 86_400_000

const text = new TextEncoder()

export const makeKey = (secret: string) =>
  crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')

/** `body` with our signature behind it. Whatever else gets signed has to look different from a ticket. */
export async function seal(body: string, key: CryptoKey) {
  return `${body}.${hex(new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(body))))}`
}

/** Whether the signature at the end is ours. */
export function unseal(sealed: string, key: CryptoKey) {
  const at = sealed.lastIndexOf('.'),
    bytes = Uint8Array.from(sealed.slice(at + 1).match(/../g) ?? [], (b) => parseInt(b, 16))
  return crypto.subtle.verify('HMAC', key, bytes, text.encode(sealed.slice(0, at)))
}

export const makeId = () => hex(crypto.getRandomValues(new Uint8Array(12)))

export function issue(now: number): Ticket {
  const [seed] = crypto.getRandomValues(new Uint32Array(1))
  return { id: makeId(), seed: seed % 1e9, issued: now, started: 0 }
}

const body = (t: Ticket) => [t.id, t.seed, t.issued, t.started].join('.')

export const sign = (t: Ticket, key: CryptoKey) => seal(body(t), key)

/** The ticket, or null if this server did not sign it or it is too old. */
export async function read(signed: unknown, key: CryptoKey, now: number): Promise<Ticket | null> {
  const parts =
    typeof signed === 'string' && /^([0-9a-f]{24})\.(\d{1,9})\.(\d{13})\.(0|\d{13})\.([0-9a-f]{64})$/.exec(signed)
  if (!parts) return null
  const [, id, seed, issued, started] = parts,
    ticket = { id, seed: Number(seed), issued: Number(issued), started: Number(started) }
  if (!(await unseal(`${body(ticket)}.${parts[5]}`, key))) return null
  return now - ticket.issued > KEEPS ? null : ticket
}
