import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { groupBuild, groupFiles, watchSurveys } from './tools/fox-files.ts'

const port = { port: 4173, strictPort: true }

// Only the judge fetches these cropped surveys. The script skips unchanged mountains.
const courses = () => execFileSync('bun', ['tools/fox-terrain.ts'], { stdio: 'inherit' })
courses()

// The page and the server have to ride on the same module, so both know which one they were built with.
const wasm = readFileSync('src/engine/japow.wasm'),
  build = createHash('sha256').update(wasm).digest('hex').slice(0, 12)
const fox = groupBuild(wasm, readFileSync)
// The server's own copy, with an empty section called "judge" on the end. The bundler merges files that are the same,
// and Cloudflare's plugin then takes the server's module for the page's file and drops it.
writeFileSync('src/server/judge.wasm', Buffer.concat([wasm, Buffer.from('\x00\x06\x05judge', 'latin1')]))

export default defineConfig({
  define: { __BUILD__: JSON.stringify(build), __FOX_BUILD__: JSON.stringify(fox) },
  server: port,
  preview: port,
  plugins: [
    {
      name: 'japow-judge',
      configureServer(server) {
        // Refresh both __BUILD__ and the judge before the page starts the new ride.
        const ride = resolve(server.config.root, 'src/engine/japow.wasm')
        const group = new Set(groupFiles.map((file) => resolve(server.config.root, file)))
        const survey = watchSurveys(server.config.root, courses, () =>
          server.config.logger.error('Could not rebuild the fox runs. Waiting for the next change.'),
        )
        const rebuild = (file: string) => {
          if (!survey(file)) return
          if (
            (file === ride && !readFileSync(ride).equals(wasm)) ||
            (group.has(file) && groupBuild(wasm, readFileSync) !== fox)
          )
            void server.restart()
        }
        server.watcher.on('add', rebuild).on('change', rebuild)
      },
    },
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    // The pages are the same for everyone, so they are built once and served as files. With about/index.html in place
    // of about.html, Cloudflare would send /about on to /about/.
    tanstackStart({
      server: { entry: 'server/entry.ts' },
      prerender: { enabled: true, crawlLinks: false, autoSubfolderIndex: false },
    }),
    react(),
  ],
})
