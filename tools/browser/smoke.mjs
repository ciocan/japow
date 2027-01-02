// Run named local Playwright checks. A returned list of problems fails the process just like a thrown error.
// The functions beside this file also work as standalone snippets. See docs/realism-plan.md.
import { createRequire } from 'node:module'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const root = fileURLToPath(new URL('../..', import.meta.url))
const tasks = process.argv.slice(2)
const dev = ['first', 'grade', 'shafts', 'drift', 'transmission', 'branches', 'penumbra', 'clouds', 'cloth', 'sleeves', 'hardware', 'grips', 'shine', 'grooves', 'lens', 'sills', 'cushions', 'veil', 'detail', 'frames', 'latency', 'aerial', 'footprint', 'feel', 'thumbs', 'sun', 'audio', 'grasp', 'stops', 'moves', 'shortcuts', 'keys', 'pylon', 'terminal', 'boarding', 'carving', 'sparks', 'groomer', 'scatter', 'beams', 'masts', 'park', 'farm', 'pools', 'lantern', 'fence', 'torii', 'crest', 'pillows', 'grove', 'trees', 'birds', 'horizon', 'linear', 'shade', 'lighting', 'crystals', 'study', 'powder', 'wake', 'approach', 'choices', 'welcome', 'clear', 'sight', 'steel', 'setup', 'contact', 'deck', 'bindings', 'rails', 'hands', 'banks', 'practice', 'brake', 'stance', 'crowd', 'outfit', 'gear', 'look', 'engine', 'pose', 'run', 'ranked', 'work', 'together', 'friends', 'about', 'updates', 'long', 'compute', 'gpu', 'play', 'edge', 'course', 'resort', 'fox', 'foxreset', 'foxtour', 'tour']
const preview = ['production', 'board', 'stats', 'foxplay', 'foxboard']
const built = tasks.some((task) => preview.includes(task))
const choices = built ? preview : dev
if (!tasks.length || tasks.some((name) => !choices.includes(name)) || tasks.length !== new Set(tasks).size) {
  console.error('Choose checks on the same local build. Dev = ' + dev.join(', ') + '. Preview = ' + preview.join(', '))
  process.exit(2)
}

// Never let a dev-only check fall through to the public connection in a production build.
const origin = built ? 'http://127.0.0.1:4173' : 'http://localhost:4173'
const start = built ? 'Start the local production preview.' : 'Start bun dev.'
const client = await fetch(origin + '/@vite/client', { redirect: 'manual' }).catch(() => {
  throw new Error(start)
})
const hot = client.ok && client.headers.get('content-type')?.includes('javascript')
await client.body?.cancel()
assert.equal(!!hot, !built, start)
const { chromium } = createRequire(import.meta.url)('playwright')
const shots = resolve(root, 'tools/shots')
await mkdir(shots, { recursive: true })
const dir = await mkdtemp(resolve(shots, 'smoke-'))
console.log('Evidence in ' + relative(root, dir))
// Each snippet writes relative paths. Keep older results, including the reference, intact.
process.chdir(dir)

const checks = {}
const digest = (data) => createHash('sha256').update(data).digest('hex')
const wasm = {}
for (const name of ['japow', 'resort']) {
  const path = '/src/engine/' + name + '.wasm'
  wasm[name] = digest(await readFile(resolve(root, '.' + path)))
  if (!built) await matchBuild(name, origin + path)
}

if (!built) {
  // Check the judge in the running server's checkout too.
  const response = await fetch(origin + '/src/server/judge.wasm', { redirect: 'error' })
  assert(response.ok, 'Missing the local judge')
  const judge = Buffer.from(await response.arrayBuffer())
  assert.equal(digest(judge.subarray(0, -8)), wasm.japow, 'The judge is stale. Restart bun dev.')
  assert.equal(judge.subarray(-8).toString('latin1'), '\x00\x06\x05judge')
}

async function matchBuild(name, url) {
  assert.equal(new URL(url).origin, origin)
  const served = await fetch(url, { redirect: 'error' })
  assert(served.ok, 'Missing ' + name + ' module')
  assert.equal(digest(new Uint8Array(await served.arrayBuffer())), wasm[name], 'Wrong ' + name + ' build')
}
// Only the built checks and the explicit ranked ride use Turnstile's test site.
const challenge = 'https://challenges.cloudflare.com'
const hosts = 'MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1' + (built || tasks.includes('ranked') ? ', EXCLUDE ' + new URL(challenge).hostname : '')
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--no-proxy-server', '--host-resolver-rules=' + hosts],
})
const report = { wasm, build: built ? 'preview' : 'dev', browser: browser.version(), tasks, checks }

async function inspect(name, result) {
  if (name === 'pose') {
    const scenes = ['carve', 'powder', 'skid', 'grab', 'flip', 'rail']
    assert.deepEqual(result, scenes.map((scene) => scene + ': 5 moments'), 'Missing pose or page error')
    for (const scene of scenes) {
      // The snippet checks actual pixels. Also require each saved PNG at full resolution.
      const sheet = await readFile('tools/shots/pose-' + scene + '.png')
      assert.equal(sheet.toString('ascii', 1, 4), 'PNG')
      assert.equal(sheet.readUInt32BE(16), 1600)
      assert.equal(sheet.readUInt32BE(20), 990)
    }
    return { sheets: scenes.length, views: scenes.length * 15 }
  }
  if (name === 'tour') {
    const pictures = result.filter((line) => / calls, \d+ triangles$/.test(line))
    assert.equal(pictures.length, 21, 'Missing tour picture')
    assert.equal(new Set(pictures.map((line) => line.split(':')[0])).size, 21)
    assert.equal(result.length, 21, 'The tour reported a problem')
    return { pictures: pictures.length }
  }
  if (name === 'long') {
    assert.deepEqual(result.problems, [])
    assert.equal(result.errors, 0)
    assert.equal(result.lost, false)
    assert.equal(result.wasmGrowth, 0)
    assert(result.runs > 1 && result.zones > 1)
    return { runs: result.runs, zones: result.zones, wasmGrowth: result.wasmGrowth }
  }
  if (name === 'compute') {
    assert(result.trees > 0 && result.seen > 0 && result.particles > 0, 'WebGPU comparison unavailable')
    assert.deepEqual(result.indirect, [result.trees, result.seen])
    return result
  }
  if (name === 'work') {
    for (const hill of ['run', 'rusutsu', 'hirafu']) {
      const sets = hill === 'run' ? ['alone'] : ['alone', 'unnamed', 'named']
      for (const set of sets) {
        assert(result[hill][set].drawCount > 0, 'Missing draws')
        assert(result[hill][set].triangles > 0, 'Missing triangles')
      }
    }
    return result
  }
  if (name === 'gpu') {
    assert(!result.skipped, 'Hardware measurement unavailable')
    assert.equal(result.rows.length, 5)
    assert(result.rows.every((row) => row.ms.length === 3 && row.ms.every(Number.isFinite)))
    return result
  }
  assert.deepEqual(result.problems, [], name + ' reported a problem')
  if (name === 'ranked') assert(result.signed, 'The local run did not make the leaderboard. Use a fresh local database.')
  const count = { first: 9, grade: 9, shafts: 40, drift: 120, transmission: 36, branches: 60, penumbra: 16, clouds: 18, cloth: 15, sleeves: 12, hardware: 9, grips: 81, shine: 9, grooves: 6, lens: 21, sills: 90, cushions: 24, veil: 36, detail: 12, frames: 48, latency: 72, aerial: 10, footprint: 80, feel: 32, thumbs: 187, sun: 30, audio: 19, grasp: 2276, stops: 360, moves: 48, shortcuts: 42, updates: 5, keys: 43, pylon: 324, terminal: 486, boarding: 9715, carving: 192,  sparks: 189, groomer: 60, scatter: 33, beams: 30, masts: 30, park: 48, farm: 42, pools: 48, lantern: 36, fence: 102, torii: 66, crest: 309, pillows: 84, grove: 108, trees: 180, birds: 117, horizon: 18, linear: 18, shade: 75, lighting: 20, crystals: 15, study: 5, powder: 420, wake: 428, approach: 380, choices: 90, welcome: 448, clear: 230, sight: 440, steel: 36, setup: 16, contact: 27, deck: 12, bindings: 173, rails: 18, hands: 33, banks: 30, practice: 31, brake: 20, stance: 261, crowd: 54, outfit: 50, gear: 11, look: 18, engine: 45, together: 4, friends: 30, fox: 60, foxreset: 16, foxtour: 7, foxplay: 24, foxboard: 18, production: 9 }[name]
  if (count) {
    assert.equal(result.checked.length, count)
    assert.equal(new Set(result.checked).size, count)
    return { views: count }
  }
  // The other results contain player text, including test leaderboard rows.
  return {}
}

try {
  for (const name of tasks) {
    const checked = built || name === 'ranked'
    const context = await browser.newContext({ hasTouch: true, serviceWorkers: 'block' })
    try {
      await context.route('**/*', (route) => {
        const from = new URL(route.request().url()).origin
        // Model a missing widget offline. No pass is issued. An aborted script would add a network error to every view.
        if (!checked && from === challenge && route.request().resourceType() === 'script')
          return route.fulfill({ contentType: 'text/javascript', body: '' })
        return from === origin || (checked && from === challenge) ? route.continue() : route.abort()
      })
      const modules = new Map()
      if (built) {
        await context.routeWebSocket(/.*/, (socket) => socket.close())
        context.on('response', (res) => {
          const key = new URL(res.url()).pathname.match(/\/(japow|resort)(?:-[\w-]+)?\.wasm$/)?.[1]
          if (key) modules.set(key, res.url())
        })
      }
      const page = await context.newPage()
      const script = name === 'ranked' ? 'run' : name
      const code = await readFile(new URL('./' + script + '.mjs', import.meta.url), 'utf8')
      const run = (await import('data:text/javascript,' + encodeURIComponent('export default ' + code))).default
      const result = name === 'stats' ? await run(page, context) : await run(page)
      const metrics = await inspect(name, result)
      if (built) {
        await matchBuild('japow', modules.get('japow'))
        if (name === 'production' || name === 'stats' || name === 'foxplay' || name === 'foxboard') await matchBuild('resort', modules.get('resort'))
      }
      checks[name] = { passed: true, ...metrics }
      console.log(name + ' passed')
    } catch (error) {
      checks[name] = { passed: false }
      process.exitCode = 1
      console.error(name + ' failed', error.message.split('\n')[0].slice(0, 180))
    } finally {
      await context.close()
      await writeFile('results.json', JSON.stringify(report, null, 2) + '\n')
    }
  }
} finally {
  await browser.close()
}
