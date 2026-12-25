import { defineConfig } from 'cf/config'

export default defineConfig({
  accountId: 'CLOUDFLARE_ACCOUNT_ID',
  worker: {
    name: 'japow',
    entrypoint: '@tanstack/react-start/server-entry',
    compatibilityDate: '2026-12-25',
    domains: ['japow.run'],
    workersDev: false,
    observability: { enabled: true },
  },
})
