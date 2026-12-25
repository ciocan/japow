import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const port = { port: 4173, strictPort: true }

export default defineConfig({
  server: port,
  preview: port,
  plugins: [
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    // The page is the same for everyone, so it is built once and served as a file.
    tanstackStart({ prerender: { enabled: true, crawlLinks: false } }),
    react(),
  ],
})
