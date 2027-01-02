// The leaderboard on Cloudflare: its database, its bucket and its copy of the game. And the stats, which need less.

import { getRequestHeader, getRequestUrl } from '@tanstack/react-start/server'
import { env, waitUntil, type Limit } from 'cloudflare:workers'
import wasmUrl from '../engine/japow.wasm?url'
import { RANKED } from '../engine/mode'
import { open } from '../engine/module'
import type { Server } from './board'
import { foxJudge } from './fox'
import { network } from './guard'
import compiled from './judge.wasm'
import { human, makePass, readPass, secretFor } from './pass'
import { makeKey } from './tickets'

/** Reading scores needs neither a ticket nor a copy of the game. */
export const database = () => env.DB

/** Make something once for all requests. A failure must not stick to every request after it. */
function once<T>(make: () => Promise<T>) {
  let made: Promise<T> | undefined
  return () => {
    if (!made) {
      made = make()
      made.catch(() => (made = undefined))
    }
    return made
  }
}

const signing = once(async () => {
  const row = (await env.DB.prepare('SELECT key FROM secret').bind().first()) as { key: string }
  return makeKey(row.key)
})
const judge = once(() => {
  waitUntil(keepModule().catch((error: unknown) => console.warn({ message: 'the module was not kept', error })))
  return open(compiled)
})

// Vite only serves local requests. Use the same host as the dev page.
const origin = import.meta.env.DEV ? 'http://localhost:4173' : 'https://japow.run'
const daily = once(async () => foxJudge(await judge(), (path) => env.ASSETS.fetch(new URL(path, origin).href)))

/** A recording only means something to the module it was ridden on, so keep that too. */
async function keepModule() {
  const key = `builds/${__BUILD__}.wasm`
  if (await env.RUNS.head(key)) return
  const file = await env.ASSETS.fetch(new URL(wasmUrl, origin).href)
  if (file.ok) await env.RUNS.put(key, new Uint8Array(await file.arrayBuffer()))
  else console.warn({ message: 'the module was not kept', status: file.status })
}

export async function server(): Promise<Server> {
  const [key, game] = await Promise.all([signing(), judge()])
  return {
    db: env.DB,
    files: env.RUNS,
    key,
    build: __BUILD__,
    game,
    replay: (seed, moves) => game.replay(seed, RANKED, moves),
    replayFox: async (day, moves) => (await daily())(day, moves),
    now: Date.now,
  }
}

/** A pass for a browser that Turnstile takes for a real one, or null. */
export async function admit(answer: string) {
  const secret = secretFor(getRequestUrl().hostname, env.TURNSTILE_SECRET)
  return (await human(answer, secret, (url, init) => fetch(url, init))) ? makePass(await signing(), Date.now()) : null
}

/** The ID of a pass that is good, or null. */
export const holder = async (shown: string | null) => (shown ? readPass(shown, await signing(), Date.now()) : null)

/** Whether this player is asking for more than anyone playing could, by address and by pass. One pass passed around
 *  among many addresses still counts as one player. Cloudflare counts in each of its places apart, and only roughly,
 *  so this slows a flood down and does not stop one. */
async function over(limit: Limit, pass?: string) {
  const keys = [network(getRequestHeader('cf-connecting-ip')), ...(pass ? [`pass ${pass}`] : [])],
    said = await Promise.all(keys.map((key) => limit.limit({ key })))
  return said.some(({ success }) => !success)
}
export const busy = (pass?: string) => over(env.LIMIT, pass)
/** The same for starting runs and reading the lists. */
export const hasty = () => over(env.START_LIMIT)

/** Where the stats go, or null for a player who sends too many. They have a limit of their own, so that counting can
 *  never keep a run off the leaderboard. Everybody without a pass shares what one player gets. */
export const points = async (pass: string | null) => ((await over(env.STATS_LIMIT, pass ?? 'none')) ? null : env.STATS)
