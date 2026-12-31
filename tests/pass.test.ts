// Passes: who gets one from the server, which ones it takes, and what the page does until it has one.

import { afterEach, beforeEach, expect, mock, spyOn, test } from 'bun:test'
import type { Finished } from '../src/engine/board'
import type { Game } from '../src/engine/module'
import { ACTION, HOST } from '../src/engine/turnstile'
import { human, LASTS, makePass, readPass, secretFor, TEST_SECRET } from '../src/server/pass'
import { issue, makeKey, read, sign } from '../src/server/tickets'

// vite.config.ts fills this in.
Object.assign(globalThis, { __BUILD__: '0123456789ab' })

const NOW = Date.UTC(2027, 0, 1),
  key = await makeKey('a key for the tests'),
  other = await makeKey('somebody else')

// The server as the page sees it.
let gives: string | null = 'pass-1'
const swapped: string[] = [],
  finished: string[] = []
let says: Finished[] = []
await mock.module('../src/server/functions', () => ({
  checkIn: ({ data }: { data: { answer: string } }) => {
    swapped.push(data.answer)
    return Promise.resolve(gives)
  },
  beginRun: () =>
    Promise.resolve({ stamped: 'id.7.stamped', next: 'id.7.next', boards: { day: '', today: [], ever: [] } }),
  finishRun: ({ data }: { data: FormData }) => {
    finished.push(data.get('pass') as string)
    return Promise.resolve(says.shift())
  },
  nameRun: () => Promise.resolve({ ok: true }),
  readBoards: () => Promise.resolve(null),
}))
await mock.module('../src/engine/recording', () => ({ pack: () => Promise.resolve(new Uint8Array(3)) }))
// The page's own pass, with an answer from Turnstile that the tests choose.
let answer: string | null = 'answer'
await mock.module('../src/engine/turnstile', () => ({ ACTION, HOST, solve: () => Promise.resolve(answer) }))
const { Pass, pass } = await import('../src/engine/pass')
const { Online } = await import('../src/engine/online')

const warn = spyOn(console, 'warn').mockImplementation(() => {}),
  error = spyOn(console, 'error').mockImplementation(() => {})
beforeEach(() => {
  gives = 'pass-1'
  answer = 'answer'
  says = []
  swapped.length = finished.length = 0
  pass.drop()
})
afterEach(() => {
  warn.mockClear()
  error.mockClear()
})

test('a pass is good for a day, and only with our signature', async () => {
  const mine = await makePass(key, NOW),
    id = await readPass(mine, key, NOW)
  expect(id).toMatch(/^[0-9a-f]{24}$/)
  expect(await readPass(mine, key, NOW + LASTS)).toBe(id)
  expect(await readPass(mine, key, NOW + LASTS + 1)).toBeNull()
  expect(await readPass(mine, other, NOW)).toBeNull()
  expect(await readPass(await makePass(key, NOW), key, NOW)).not.toBe(id)
  const later = mine.replace(String(NOW), String(NOW + LASTS)),
    wrong = [later, mine.replace(id!, 'f'.repeat(24)), mine.slice(0, -1), `${mine}0`, 'pass', '', '...']
  expect(await Promise.all(wrong.map((shown) => readPass(shown, key, NOW)))).toEqual(wrong.map(() => null))
})

test('a ticket is not a pass, and a pass is not a ticket', async () => {
  // Anybody gets a ticket, and the same key signs both.
  const ticket = await sign(issue(NOW), key)
  expect(await read(ticket, key, NOW)).not.toBeNull()
  expect(await readPass(ticket, key, NOW)).toBeNull()
  expect(await readPass(`pass.${ticket}`, key, NOW)).toBeNull()
  expect(await read(await makePass(key, NOW), key, NOW)).toBeNull()
})

/** Turnstile's side, which says `said` to everything. */
const turnstile = (said: unknown, status = 200) => {
  const asked: { url: string; form: URLSearchParams }[] = []
  return {
    asked,
    ask: (url: string, init: RequestInit) => {
      asked.push({ url, form: init.body as URLSearchParams })
      return Promise.resolve(new Response(typeof said === 'string' ? said : JSON.stringify(said), { status }))
    },
  }
}

test('only an answer for this check on this site counts', async () => {
  const fine = { success: true, action: ACTION, hostname: HOST },
    { ask, asked } = turnstile(fine)
  expect(await human('an answer', 'secret', ask)).toBe(true)
  expect(asked[0].url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify')
  // The player's address is not sent along.
  expect(Object.fromEntries(asked[0].form)).toEqual({ secret: 'secret', response: 'an answer' })
  const wrong = [
    { success: false, 'error-codes': ['timeout-or-duplicate'] },
    { ...fine, success: 'true' },
    { ...fine, action: 'login' },
    { ...fine, action: undefined },
    { ...fine, hostname: 'example.com' },
    { ...fine, hostname: `${HOST}.example.com` },
    {},
    'not JSON',
  ]
  expect(await Promise.all(wrong.map((said) => human('an answer', 'secret', turnstile(said).ask)))).toEqual(
    wrong.map(() => false),
  )
  expect(error).not.toHaveBeenCalled()
})

test('nobody gets in while Turnstile is away, and a wrong secret is reported', async () => {
  expect(await human('an answer', 'secret', () => Promise.reject(new Error('no connection')))).toBe(false)
  expect(error).not.toHaveBeenCalled()
  const said = { success: false, 'error-codes': ['invalid-input-secret'] }
  expect(await human('an answer', 'secret', turnstile(said).ask)).toBe(false)
  expect(error).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(error.mock.calls)).not.toContain('an answer')
})

test('the site never uses the secret for tests', () => {
  expect(secretFor(HOST, 'ours')).toBe('ours')
  expect(secretFor('127.0.0.1', 'ours')).toBe('ours')
  expect(() => secretFor(HOST, undefined)).toThrow('TURNSTILE_SECRET')
  expect(() => secretFor(`www.${HOST}`, '')).toThrow('TURNSTILE_SECRET')
  expect(secretFor('127.0.0.1', undefined)).toBe(TEST_SECRET)
})

test('the page is checked once, and again before the pass runs out', async () => {
  let now = NOW,
    checks = 0
  const mine = new Pass(
    () => Promise.resolve(`answer ${++checks}`),
    () => now,
  )
  expect([mine.now, mine.settled]).toEqual([null, false])
  expect(await Promise.all([mine.get(), mine.get()])).toEqual(['pass-1', 'pass-1'])
  expect([mine.now, mine.settled, swapped]).toEqual(['pass-1', true, ['answer 1']])
  now += LASTS - 1
  expect(mine.now).toBeNull()
  gives = 'pass-2'
  expect(await mine.get()).toBe('pass-2')
  expect(checks).toBe(2)
})

test('a page that gets no pass knows it, and can try again', async () => {
  let blocked = true
  const mine = new Pass(() => (blocked ? Promise.reject(new Error('blocked')) : Promise.resolve('answer')))
  expect(await mine.get()).toBeNull()
  expect([mine.now, mine.settled, swapped.length]).toEqual([null, true, 0])
  blocked = false
  gives = null
  expect(await mine.get()).toBeNull()
  gives = 'pass-3'
  expect(await mine.get()).toBe('pass-3')
})

/** A page that has just finished a run. */
async function ridden() {
  const online = new Online({} as Game, () => {})
  await Bun.sleep(1)
  expect(online.start(null)).toBe(7)
  return { online, answer: online.finish(new Uint8Array(4), 100, 'mobile').answer }
}
const kept: Finished = { place: { today: null, ever: 1 } }

test('a run goes out with the pass', async () => {
  says = [kept]
  expect(await (await ridden()).answer).toEqual(kept)
  expect(finished).toEqual(['pass-1'])
})

test('a run without a pass stays here, and saving the name tries again', async () => {
  answer = null
  const { online, answer: said } = await ridden()
  expect(await said).toEqual({ why: 'pass' })
  expect(finished).toEqual([])
  answer = 'answer'
  says = [kept]
  expect(await online.sign('Radu')).toEqual({ id: 'id' })
  expect(finished).toEqual(['pass-1'])
})

test('a pass that the server does not take is not sent twice', async () => {
  says = [{ why: 'pass' }, kept]
  const { online, answer: said } = await ridden()
  expect(await said).toEqual({ why: 'pass' })
  gives = 'pass-2'
  await online.sign('Radu')
  expect(finished).toEqual(['pass-1', 'pass-2'])
})
