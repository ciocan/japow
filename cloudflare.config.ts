import { defineConfig } from 'cf/config'

export default defineConfig({
  accountId: 'CLOUDFLARE_ACCOUNT_ID',
  worker: {
    name: 'japow',
    entrypoint: '@tanstack/react-start/server-entry',
    compatibilityDate: '2026-12-25',
    domains: ['japow.run'],
    workersDev: false,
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
