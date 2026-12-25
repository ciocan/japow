// What the tests share: loading the module, starting a mountain and summing up what happened.

import { load, PRACTICE, U, type Game, type Readout } from '../src/engine/module'

export type Move = [steer: number, hold: number, flags: number]

/** Set JAPOW_WASM to test another build. */
export async function loadGame() {
  return load(await Bun.file(Bun.env.JAPOW_WASM ?? new URL('../src/engine/japow.wasm', import.meta.url)).arrayBuffer())
}

/** Start a mountain and build all of the view. Practice rides survive falls and fences. */
export function start(g: Game, seed: number, mode = PRACTICE) {
  g.start(seed, mode)
  for (let i = 0; i < 5000; i++) if (g.build(64) === -2) return
  throw new Error('build never finishes')
}

export const seedOf = (mountain: number) => mountain * 7717

/** The value below which a share `q` of the list lies. */
export function quantile(v: number[], q = 0.5) {
  return v.length ? [...v].sort((a, b) => a - b)[Math.min(Math.floor(v.length * q), v.length - 1)] : NaN
}

/** Where the board is in the world, from the bones the page is given. */
export function boardAt(g: Game) {
  return [3, 7, 11].map((i, k) => g.uni[U.rider + 192 + i] + g.uni[U.org + k])
}

/** Random numbers that repeat from run to run. */
export function dice(seed: number) {
  let s = seed % 2147483647
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

export const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x))
export const standing = (h: Readout) => h.tumble <= 0 && h.grind <= 0

/** Run one of the workers here on a question and wait for its answer. */
export function ask<T>(file: string, question: unknown) {
  return new Promise<T>((resolve, reject) => {
    const w = new Worker(new URL(file, import.meta.url))
    w.addEventListener('message', (e: MessageEvent<T>) => {
      resolve(e.data)
      w.terminate()
    })
    w.addEventListener('error', (e) => {
      reject(new Error(e.message))
      w.terminate()
    })
    w.postMessage(question)
  })
}
