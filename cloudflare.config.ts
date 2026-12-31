import { bindings, defineConfig } from 'cf/config'

// The account and the database are not in the code. `.env.example` says what to set. cf finds CLOUDFLARE_ACCOUNT_ID in
// .env by itself, but not names of our own.
try {
  process.loadEnvFile()
} catch {
  // Cloudflare's builds have no .env, and neither has a fresh clone. Both are fine.
}
// On your own machine any ID will do. No database has this one, so a deploy that is missing the real one fails.
const database = process.env.D1_DATABASE_ID || '00000000-0000-4000-8000-000000000000'
if (process.env.WORKERS_CI && !process.env.D1_DATABASE_ID) throw new Error('Set D1_DATABASE_ID in the build variables')

export default defineConfig({
  worker: {
    name: 'japow',
    entrypoint: './src/server/entry.ts',
    compatibilityDate: '2026-12-25',
    domains: ['japow.run'],
    workersDev: false,
    env: {
      // The leaderboard: names and scores, and a recording of every run.
      DB: bindings.d1({ name: 'japow', id: database }),
      RUNS: bindings.r2({ name: 'japow-runs' }),
      LIMIT: bindings.rateLimit({ namespace: '7170', simple: { limit: 60, period: 60 } }),
      // What happens on the pages, for three months. A player who sends too much is only left out of it.
      STATS: bindings.analyticsEngineDataset({ name: 'japow' }),
      STATS_LIMIT: bindings.rateLimit({ namespace: '7171', simple: { limit: 20, period: 60 } }),
      // Starting runs and reading the lists. A flood of those must not stop anybody from finishing a run.
      START_LIMIT: bindings.rateLimit({ namespace: '7172', simple: { limit: 60, period: 60 } }),
      // For asking Turnstile whether a browser is real. It is set on the Worker, and a deploy without it fails.
      TURNSTILE_SECRET: bindings.secret(),
      ASSETS: bindings.assets(),
    },
    // Riding a long run again takes a few seconds.
    limits: { cpuMs: 60_000 },
    observability: {
      enabled: true,
      headSamplingRate: 1,
      redactQueryString: false,
      // Invocation logs would keep the address, browser and rough place of every player for a week.
      logs: { enabled: true, headSamplingRate: 1, invocationLogs: false, persist: true },
      traces: { enabled: false, headSamplingRate: 1, persist: true },
      // Groups errors that keep coming back. The dashboard calls it issue detection.
      issues: { enabled: true },
    },
  },
})
