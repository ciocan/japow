// Compare the actual renderer at two revisions. Both run in private pages.
// Every request, including the first HTML document, is answered from disk.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
export const digest = (data) => createHash('sha256').update(data).digest('hex')
const root = process.cwd()
const run = (bin, args, opts = {}) => execFileSync(bin, args, { maxBuffer: 24 * 1024 * 1024, ...opts })

// Archive the old renderer with its Wasm. Each rider needs its own
// skeleton, uniforms, shaders and draw order.
export async function players(dir, base, { hill = false, study = false, stills = false } = {}) {
  const sha = run('git', ['rev-parse', '--verify', '--end-of-options', base + '^{commit}'])
    .toString()
    .trim()
  assert(/^[a-f0-9]{40,64}$/.test(sha))
  const kit = await mkdtemp(join(dir, 'players-'))
  const paths = hill ? ['src/engine', 'public/resorts'] : ['src/engine']
  const files = run('git', ['archive', sha, ...paths])
  await mkdir(join(kit, 'base'))
  run('tar', ['-xf', '-'], { cwd: join(kit, 'base'), input: files })
  await cp(join(root, 'src/engine'), join(kit, 'tip/src/engine'), { recursive: true })
  if (hill) await cp(join(root, 'public/resorts'), join(kit, 'tip/public/resorts'), { recursive: true })
  const builds = []
  for (const [name, folder] of [
    ['original', join(kit, 'base')],
    ['current', join(kit, 'tip')],
  ]) {
    const src = join(folder, 'src/engine')
    // Vite includes the GLSL text verbatim for a ?raw import. Use
    // Bun's text loader on private source copies and keep the same bytes.
    for (const f of await readdir(src)) {
      if (!f.endsWith('.ts')) continue
      const path = join(src, f),
        code = await readFile(path, 'utf8')
      if (code.includes('.glsl?raw')) await writeFile(path, code.replaceAll('.glsl?raw', '.glsl'))
    }
    const here = join(kit, name)
    await mkdir(here)
    const source = join(here, 'main.ts')
    const entry = (x) => JSON.stringify(join(src, x))
    let script = 'export * from ' + entry('module.ts') + '\nexport { Renderer } from ' + entry('render.ts') + '\n'
    if (study) {
      const bridge = JSON.stringify(join(root, 'src/engine/layout.gen.ts'))
      script += 'export { snowAt } from ' + JSON.stringify(join(root, 'tests/deck.ts')) + '\n'
      script += 'export { U as layout, TRAIL_N as trailResolution } from ' + bridge + '\n'
    }
    if (stills) script += 'export { aim } from ' + JSON.stringify(join(root, 'tools/browser/studio.js')) + '\n'
    if (stills) script += 'export * as S from ' + entry('shaders.ts') + '\n'
    if (hill) {
      for (const [unit, name] of [
        ['hill', 'Hill'],
        ['crowd', 'Crowd'],
        ['others', 'Others'],
        ['snow', 'Snow'],
        ['tags', 'Tags'],
        ['pose', 'pack'],
      ])
        script += 'export { ' + name + ' } from ' + entry(unit + '.ts') + '\n'
      script += 'export * as resort from ' + entry('resort.ts') + '\n'
      if (stills) {
        script += 'export {default as summitVS} from ' + entry('shaders/far.vert.glsl') + '\n'
        script += 'export {default as summitFS} from ' + entry('shaders/far.frag.glsl') + '\n'
        for (const [unit, name] of [
          ['resort-module', 'Workspace'],
          ['land', 'summit'],
          ['exposure', 'Exposure'],
        ])
          script += 'export { ' + name + ' } from ' + entry(unit + '.ts') + '\n'
      }
    }
    await writeFile(source, script)
    const bundle = join(here, 'player.js'),
      wasm = join(here, 'japow.wasm')
    run('bun', ['build', source, '--target', 'browser', '--loader', '.glsl:text', '--outfile', bundle], { cwd: kit })
    await copyFile(join(src, 'japow.wasm'), wasm)
    const code = await readFile(bundle),
      bytes = await readFile(wasm)
    const maps = hill ? join(folder, 'public/resorts') : null
    const extra = hill ? join(src, 'resort.wasm') : null
    builds.push({
      name,
      bundle,
      wasm,
      maps,
      extra,
      record: {
        name,
        revision: name === 'original' ? sha : run('git', ['rev-parse', 'HEAD']).toString().trim(),
        module: digest(bytes),
        renderer: digest(code),
        size: bytes.length,
        extra: extra ? digest(await readFile(extra)) : null,
      },
    })
  }
  return builds
}

export const chrome = () =>
  chromium.launch({
    channel: 'chrome',
    args: ['--mute-audio', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
  })

export async function room(browser, build, width, height, dpr = 1) {
  const origin = 'http://localhost:4173'
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    serviceWorkers: 'block',
  })
  try {
    await context.route('**/*', (route) => {
      const url = route.request().url()
      if (url === origin + '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><style>*{margin:0}canvas{display:block;width:100vw;height:100vh}#tags{position:absolute;inset:0;overflow:hidden}#tags>*{position:absolute;left:0;top:0;white-space:nowrap;will-change:transform;font:bold 15px/1 sans-serif;color:white;text-shadow:0 0 4px #172648}</style><canvas></canvas><div id="tags"></div>',
        })
      if (url === origin + '/player.js') return route.fulfill({ contentType: 'text/javascript', path: build.bundle })
      if (url === origin + '/japow.wasm') return route.fulfill({ contentType: 'application/wasm', path: build.wasm })
      if (build.extra && url === origin + '/resort.wasm')
        return route.fulfill({ contentType: 'application/wasm', path: build.extra })
      if (build.maps)
        for (const map of ['rusutsu', 'hirafu'])
          if (url === origin + '/resorts/' + map + '.bin')
            return route.fulfill({ contentType: 'application/octet-stream', path: join(build.maps, map + '.bin') })
      return route.abort()
    })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(origin)
    return { context, page, errors }
  } catch (e) {
    await context.close()
    throw e
  }
}
