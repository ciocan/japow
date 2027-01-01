import http from 'node:http'
import { appendFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const id = readFileSync('udid', 'utf8').trim()
const origin = 'http://localhost:4173'
const server = http.createServer((req, res) => {
  if (
    req.headers.origin !== origin ||
    req.method !== 'POST' ||
    !['/dual', '/native', '/portrait', '/landscape'].includes(req.url)
  ) {
    res.writeHead(403)
    res.end()
    return
  }
  let text = ''
  req.setEncoding('utf8')
  req.on('data', (s) => {
    if (text.length < 600) text += s
  })
  req.on('end', () => {
    try {
      const a = JSON.parse(text)
      let name = req.url.slice(1)
      if (!Array.isArray(a) || text.length > 600) throw Error('wrong report')
      if (a[0] === 'frame' && /^[a-z-]+$/.test(a[1])) {
        const photo = spawnSync('xcrun', [
          'simctl',
          'io',
          id,
          'screenshot',
          '--mask=black',
          name + '-' + a[1] + '.png',
        ])
        if (photo.status !== 0) throw Error('no screenshot')
      }
      appendFileSync(name + '.log', JSON.stringify(a) + '\n')
      res.writeHead(200, { 'Access-Control-Allow-Origin': origin })
      res.end('ok')
    } catch {
      res.writeHead(400)
      res.end()
    }
  })
})
server.listen(4217, '127.0.0.1', () => appendFileSync('ready', 'ok'))
