// The leaderboard on Cloudflare: its database, its bucket and its copy of the game. And the stats, which need less.

import { getRequestHeader } from '@tanstack/react-start/server'
import { env, waitUntil, type Limit } from 'cloudflare:workers'
import wasmUrl from '../engine/japow.wasm?url'
import { open, RIDING, RUN, type Game } from '../engine/module'
import type { Server } from './board'
import { network } from './guard'
import compiled from './judge.wasm'
import { makeKey } from './tickets'

let ready: Promise<[CryptoKey, Game]> | undefined

async function prepare(): Promise<[CryptoKey, Game]> {
  const row = (await env.DB.prepare('SELECT key FROM secret').bind().first()) as { key: string }
  return Promise.all([makeKey(row.key), open(compiled)])
}

/** A recording only means something to the module it was ridden on, so keep that too. */
async function keepModule() {
  const key = `builds/${__BUILD__}.wasm`
  if (await env.RUNS.head(key)) return
  const file = await env.ASSETS.fetch(new URL(wasmUrl, 'https://japow.run').href)
  if (file.ok) await env.RUNS.put(key, new Uint8Array(await file.arrayBuffer()))
  else console.warn({ message: 'the module was not kept', status: file.status })
}

export async function server(): Promise<Server> {
  if (!ready) {
    ready = prepare()
    // A failure must not stick to every request after it.
    ready.catch(() => (ready = undefined))
    waitUntil(keepModule().catch((error: unknown) => console.warn({ message: 'the module was not kept', error })))
  }
  const [key, game] = await ready
  return {
    db: env.DB,
    files: env.RUNS,
    key,
    build: __BUILD__,
    game,
    replay: (seed, moves) => game.replay(seed, RIDING + RUN, moves),
    now: Date.now,
  }
}

/** Whether this player is asking for more than anyone playing could. Cloudflare counts in each of its places apart, and
 *  only roughly, so this slows a flood down and does not stop one. */
async function over(limit: Limit) {
  const { success } = await limit.limit({ key: network(getRequestHeader('cf-connecting-ip')) })
  return !success
}
export const busy = () => over(env.LIMIT)
/** The same for starting runs and reading the lists. */
export const hasty = () => over(env.START_LIMIT)

/** Where the stats go, or null for a player who sends too many. They have a limit of their own, so that counting can
 *  never keep a run off the leaderboard. */
export const points = async () => ((await over(env.STATS_LIMIT)) ? null : env.STATS)
