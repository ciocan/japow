// A static server for web/, for this machine only unless told otherwise.
//   node tools/serve.mjs [port] [--lan]     --lan also serves phones on the same network
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../web/', import.meta.url)), args = process.argv.slice(2)
const lan = args.includes('--lan'), port = Number(args.find((a) => /^\d+$/.test(a)) ?? 4173)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2' }
createServer(async (req, res) => {
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[/\\]+/, '') || 'index.html'
    const file = join(root, path)
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error('outside')
    const body = await readFile(file)
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body)
  } catch { res.writeHead(404).end('Not found') }
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`On this machine  http://localhost:${port}`)
  if (lan) for (const list of Object.values(networkInterfaces())) for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`On your phone    http://${a.address}:${port}`)
})
