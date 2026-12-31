// A pass says that Cloudflare Turnstile took a browser for a real one. Turnstile's answer only works once and for five
// minutes, so the page swaps it for a pass and shows that with every run. The signature means the server need not
// remember it. Its ID is for the rate limits, and is never written down.

import { ACTION, HOST } from '../engine/turnstile'
import { makeId, seal, unseal } from './tickets'

/** How long a pass is good for. */
export const LASTS = 86_400_000

const ASK = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
/** Turnstile's public secret for tests. It takes any answer, so it is only for your own machine. */
export const TEST_SECRET = '1x0000000000000000000000000000000AA'

/** The secret to ask Turnstile with. The site itself never falls back to the one for tests. */
export function secretFor(host: string, kept: string | undefined) {
  if (kept) return kept
  if (host === HOST || host.endsWith(`.${HOST}`)) throw new Error('TURNSTILE_SECRET is not set')
  return TEST_SECRET
}

/** Whether Turnstile gave this answer to a browser on our own page. No if it cannot be asked. */
export async function human(
  answer: string,
  secret: string,
  ask: (url: string, init: RequestInit) => Promise<Response>,
) {
  try {
    const got = await ask(ASK, {
        method: 'POST',
        body: new URLSearchParams({ secret, response: answer }),
        signal: AbortSignal.timeout(10_000),
      }),
      said = (await got.json()) as { success?: boolean; action?: string; hostname?: string; 'error-codes'?: string[] },
      codes = said['error-codes'] ?? []
    // These are our own mistakes, and nobody gets a pass until they are put right.
    if (codes.some((code) => code.includes('secret'))) console.error({ message: 'Turnstile refused our secret', codes })
    if (said.success !== true) return false
    return secret === TEST_SECRET || (said.action === ACTION && said.hostname === HOST)
  } catch (error) {
    console.warn({ message: 'Turnstile did not answer', error })
    return false
  }
}

export const makePass = (key: CryptoKey, now: number) => seal(`pass.${makeId()}.${now}`, key)

/** The ID of the pass, or null if this server did not sign it or it is too old. */
export async function readPass(shown: string, key: CryptoKey, now: number) {
  const parts = /^pass\.([0-9a-f]{24})\.(\d{13})\.[0-9a-f]{64}$/.exec(shown)
  if (!parts || !(await unseal(shown, key))) return null
  return now - Number(parts[2]) > LASTS ? null : parts[1]
}
