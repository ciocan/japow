/** Which src/engine/japow.wasm this was built with. vite.config.ts fills it in. */
declare const __BUILD__: string
/** The same ride, maps and lines on all six pages. */
declare const __FOX_BUILD__: string

/** On the server, a module arrives compiled. */
declare module '*.wasm' {
  const module: WebAssembly.Module
  export default module
}

/** What cloudflare.config.ts gives the server. */
declare module 'cloudflare:workers' {
  export interface Limit {
    limit: (of: { key: string }) => Promise<{ success: boolean }>
  }
  export const env: {
    DB: import('./server/board').Db
    RUNS: import('./server/board').Files & { head: (key: string) => Promise<unknown> }
    LIMIT: Limit
    STATS: import('./server/stats').Points
    STATS_LIMIT: Limit
    START_LIMIT: Limit
    TURNSTILE_SECRET?: string // not on your own machine
    ASSETS: { fetch: (url: string) => Promise<Response> }
  }
  export function waitUntil(work: Promise<unknown>): void
}
