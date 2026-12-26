import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  accountId: 'CLOUDFLARE_ACCOUNT_ID',
  worker: {
    name: 'japow',
    entrypoint: '@tanstack/react-start/server-entry',
    compatibilityDate: '2026-12-25',
    domains: ['japow.run'],
    workersDev: false,
    env: {
      // The leaderboard: names and scores, and a recording of every run.
      DB: bindings.d1({ name: 'japow', id: 'D1_DATABASE_ID' }),
      RUNS: bindings.r2({ name: 'japow-runs' }),
      LIMIT: bindings.rateLimit({ namespace: '7170', simple: { limit: 60, period: 60 } }),
      ASSETS: bindings.assets(),
    },
    // Riding a long run again takes a few seconds.
    limits: { cpuMs: 60_000 },
    observability: {
      enabled: true,
      headSamplingRate: 1,
      redactQueryString: false,
      logs: { enabled: true, headSamplingRate: 1, invocationLogs: true, persist: true },
      traces: { enabled: false, headSamplingRate: 1, persist: true },
      // Groups errors that keep coming back. The dashboard calls it issue detection.
      issues: { enabled: true },
    },
  },
})
