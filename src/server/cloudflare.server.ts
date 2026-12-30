// The leaderboard on Cloudflare: its database, its bucket and its copy of the game.

import { getRequestHeader } from '@tanstack/react-start/server'
import { env, waitUntil } from 'cloudflare:workers'
import wasmUrl from '../engine/japow.wasm?url'
import { RANKED } from '../engine/mode'
import { open, type Game } from '../engine/module'
import type { Server } from './board'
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
    replay: (seed, moves) => game.replay(seed, RANKED, moves),
    now: Date.now,
  }
}

/** Whether this player is asking for more than anyone playing could. */
export async function busy() {
  const { success } = await env.LIMIT.limit({ key: getRequestHeader('cf-connecting-ip') ?? 'local' })
  return !success
}
