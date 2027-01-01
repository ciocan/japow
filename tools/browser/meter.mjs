// Run from the repository root after lines.ts. All maps and synthetic
// riders stay in the local test pages. Nothing connects to a server.
import assert from 'node:assert/strict'
import { PRACTICE, RIDING, RUN, CONTACT, TRAINING } from '../../src/engine/layout.gen.ts'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { players, room, chrome } from './players.mjs'
import { tape } from './film.mjs'

// This runs inside Chrome. Isolate the simulation, driver submission,
// time spent waiting for pixels, and animation callback intervals.
// Only the last of those runs in the browser's animation loop.
async function measure({ place, paths, count, level, trial, passes, verify }) {
  const start = performance.now()
  const api = await import('/player.js')
  const { load, U, D, Renderer, resort, Hill, Crowd, Others, Snow, Tags, pack } = api
  const g = await load(fetch('/japow.wasm'))
  const r = new Renderer(document.querySelector('canvas'), g, !!place)
  r.level = level
  r.resize()
  const { gl, canvas } = r
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const driver = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  if (!driver || /swiftshader|software|basic render|llvmpipe|softpipe|virtualbox/i.test(driver))
    throw Error('Missing hardware acceleration')
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const pixel = new Uint8Array(4)
  const gate = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
  const check = () => {
    if (!r.calls || !r.tris || gl.isContextLost() || gl.getError()) throw Error('Lost WebGL frame')
  }
  const memory = () => ({ wasm: g.e.memory.buffer.byteLength, js: performance.memory?.usedJSHeapSize ?? null })
  const metrics = {
    driver,
    width: canvas.width,
    height: canvas.height,
    level: r.level,
    quality: r.quality,
    dpr: devicePixelRatio,
    manual: r.manualDepth,
    timer: !!timer,
  }
  const next = () => new Promise((resolve) => requestAnimationFrame(resolve))
  const dt = 1 / 60
  const page = performance.now()
  let map, hill, others, snow, tags, time, people
  if (place) {
    map = await resort.fetchResort(place, new AbortController().signal, () => {})
    g.loadHill(map, resort.liftData)
    r.hill = hill = new Hill(r, map, g)
    others = new Others(map, g)
    tags = new Tags(document.querySelector('#tags'), others, map)
    r.crowd = new Crowd(r, others, hill)
    snow = new Snow(g, map)
  }
  const loaded = performance.now()
  function prepareHill(where) {
    // Use the same spot outside the approach on both revisions.
    let p = map.start
    if (where === 'lift') {
      const point = map.names.find((x) => x.lift && x.from)
      if (!point) throw Error('Missing lift')
      const { x, z, dir } = point.from
      p = { x: x - 15 * Math.sin(dir), z: z + 15 * Math.cos(dir), dir }
    }
    g.startHill(p.x, p.z, p.dir)
    hill.scenery.reset()
    others.clear()
    snow.fresh()
    time = 20000
    people = null
    g.setLifts(time, true)
  }
  function grouped(named) {
    const members = Array.from({ length: 36 }, (_, i) => ({ id: i + 1, name: named ? 'Test' + i : '', colour: i % 16 }))
    const pose = pack(g.uni, U.rider)
    people = { members, pose, frame: 0 }
  }
  function advanceHill() {
    time += 1000 * dt
    g.setLifts(time)
    const x = g.boardX,
      z = g.boardZ
    g.fillHill()
    const trees = hill.scenery.nearby(x, z)
    if (trees) g.plantHill(trees)
    g.frame(dt, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
    const h = g.hud
    if (people && people.frame++ % 6 === 0) {
      const { pose, members } = people
      const { dir, x, y, z } = h
      const moves = members.map(({ id }, i) => {
        const side = ((i % 6) - 2.5) * 1.6,
          ahead = 3 + Math.floor(i / 6) * 2
        const at = [
          x + Math.cos(dir) * side + Math.sin(dir) * ahead,
          y,
          z + Math.sin(dir) * side - Math.cos(dir) * ahead,
        ]
        return { id, age: 0, flags: 0, pose, at }
      })
      others.frame(
        { type: 'frame', time: time >>> 0, gone: [], chairs: [], new: people.frame === 1 ? members : [], moves },
        time,
      )
    }
    const mine = h.chair < 0 ? null : { lift: h.lift, t: g.aboard }
    others.step(time, 1000 * dt, g.uni[U.misc + 3], mine)
    r.crowd.puffs = snow.step(others, time, 1000 * dt, h.x, h.z, r.quality.spray)
    tags.step(g.uni)
  }
  function prepare(scene) {
    r.freshTrail = r.freshEye = true
    if (map) {
      prepareHill(scene.name)
      advanceHill()
      if (scene.name === 'named' || scene.name === 'group') grouped(scene.name === 'named')
      return advanceHill
    }
    const { line, first } = scene
    g.start(line.seed, line.mode)
    r.equip?.(line.mode)
    for (let j = 0; ; j++) {
      if (j > 5000) throw Error('Incomplete stage')
      const k = g.prepare(true)
      if (k === -2) break
      if (k >= 0) r.strip(k, g.stage)
    }
    let i = 0
    function step() {
      const [steer, hold, mask, seconds = dt] = line.moves[i++]
      const k = g.prepare()
      if (k >= 0) r.strip(k, g.stage)
      g.frame(seconds, steer, hold, mask, r.aspect, r.quality.far, r.quality.detail)
    }
    for (; i < first;) step()
    return step
  }

  // Measure a frozen frame separately so the instrumentation cannot slow
  // the moving run. Repeat with each program's draws suppressed. A negative
  // saving is useful too, as it shows how much the timings vary.
  async function parts(samples, omit) {
    let program = '',
      skip = null
    const sizes = {},
      use = r.use
    const upload = { buffer: 0, texture: 0 }
    const wrapped = []
    let tally = true
    const wrap = (key, before) => {
      const fn = gl[key]
      gl[key] = function (...args) {
        if (before(...args) !== false) return fn.apply(gl, args)
      }
      wrapped.push(key)
    }
    const uploadBytes = (data, offset = 0, length = 0) =>
      data && typeof data !== 'number'
        ? length
          ? length * data.BYTES_PER_ELEMENT
          : data.byteLength - offset * (data.BYTES_PER_ELEMENT || 1)
        : 0
    try {
      r.use = (name) => {
        program = name
        return use(name)
      }
      for (const method of ['drawElements', 'drawArrays', 'drawArraysInstanced', 'drawElementsInstanced']) {
        wrap(method, (...args) => {
          if (tally) {
            const slot = (sizes[program] ??= { calls: 0, triangles: 0 })
            slot.calls++
            const n = method.startsWith('drawArrays') ? args[2] : args[1]
            const num = method.endsWith('Instanced') ? args.at(-1) : 1
            if (args[0] === gl.TRIANGLES) slot.triangles += (n * num) / 3
            else if (args[0] === gl.TRIANGLE_STRIP) slot.triangles += Math.max(0, n - 2) * num
            else throw Error('Unsupported draw')
          }
          return program !== skip
        })
      }
      wrap('bufferData', (_, data, _usage, offset, length) => {
        if (tally) upload.buffer += uploadBytes(data, offset, length)
      })
      wrap('bufferSubData', (_, _where, data, offset, length) => {
        if (tally) upload.buffer += uploadBytes(data, offset, length)
      })
      wrap('texSubImage2D', (_, _a, _b, _c, w, h, format, type) => {
        if (tally) {
          if (type !== gl.FLOAT || ![gl.RG, gl.RGBA].includes(format)) throw Error('Unmeasured upload')
          upload.texture += w * h * (format === gl.RG ? 8 : 16)
        }
      })
      // Snowfall advances with dt. A zero here freezes the wind and
      // the camera streaks for every version of this picture.
      r.draw(g, 0)
      gate()
      check()
      const total = (k) => Object.values(sizes).reduce((a, p) => a + p[k], 0)
      if (verify && (total('calls') !== r.calls || total('triangles') !== r.tris))
        throw Error('Incorrect renderer counters')
      tally = false
      const cycle = async (name, n) => {
        skip = name
        for (let i = 0; i < 4; i++) r.draw(g, 0)
        gate()
        if (timer) gl.getParameter(timer.GPU_DISJOINT_EXT)
        const q = timer && gl.createQuery()
        if (q) gl.beginQuery(timer.TIME_ELAPSED_EXT, q)
        const a = performance.now()
        for (let i = 0; i < n; i++) r.draw(g, 0)
        const cpu = (performance.now() - a) / n
        if (q) gl.endQuery(timer.TIME_ELAPSED_EXT)
        gate()
        const total = (performance.now() - a) / n
        check()
        let gpu = null
        if (q) {
          for (let j = 0; j < 20 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); j++) await next()
          if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(timer.GPU_DISJOINT_EXT))
            gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / (n * 1e6)
          gl.deleteQuery(q)
        }
        return { cpu, gpu, total }
      }
      const rows = {}
      const before = await cycle(null, samples)
      if (omit) {
        const programs = Object.keys(sizes)
        if (trial % 2) programs.reverse()
        for (const name of programs) {
          const a = await cycle(trial % 2 ? name : null, samples)
          const b = await cycle(trial % 2 ? null : name, samples)
          rows[name] = trial % 2 ? { all: b, without: a } : { all: a, without: b }
        }
      }
      const after = await cycle(null, samples)
      return { sizes, upload, before, after, rows, calls: total('calls'), triangles: total('triangles') }
    } finally {
      r.use = use
      for (const key of wrapped) delete gl[key]
    }
  }

  const cold = prepare(paths[0])
  const ready = performance.now()
  cold()
  r.draw(g, dt)
  gate()
  const shown = performance.now()
  check()
  const init = {
    boot: page - start,
    assets: loaded - page,
    stage: ready - loaded,
    draw: shown - ready,
    total: shown - start,
  }
  const firstMemory = memory()
  async function run(scene) {
    const { name } = scene
    const advance = prepare(scene)
    const { level, quality } = r
    const length = scene.n ?? count
    const frames = []
    let peak = 0
    // Distinct cold and warm runs. Do not query or read pixels inside this loop.
    for (let j = 0; j < 12; j++) {
      advance()
      r.draw(g, dt)
    }
    gate()
    check()
    const before = memory()
    let at = await next()
    for (let i = 0; i < length; i++) {
      const a = performance.now()
      advance()
      const b = performance.now()
      r.draw(g, dt)
      const c = performance.now()
      const then = await next()
      const h = g.hud
      frames.push([
        then - at,
        b - a,
        c - b,
        r.calls,
        r.tris,
        g.draws[D.puffs],
        h.metres,
        h.air,
        h.grind,
        h.zone,
        h.lean,
        g.uni[U.sky + 3],
      ])
      at = then
      if (name === 'season' && h.mode !== (scene.line.mode & 7)) throw Error('Run ended before the last turn')
      if (r.tris > frames[peak][4]) peak = i
    }
    check()
    if (people) {
      const visible = Array.from(others.all.values()).filter((o) => o.here).length
      if (visible !== 36) throw Error('Missing neighbours ' + visible)
      if (name === 'named' && !document.querySelector('#tags').childElementCount) throw Error('Empty crowd labels')
    }
    if (level !== r.level || quality !== r.quality) throw Error('Quality changed')
    const after = memory()
    if (after.wasm > before.wasm) throw Error('Ride memory grew in ' + name)
    // Replay to the same moment for each pass. Whole runs retain their
    // original clock. This extra draw has no effect on the frame intervals.
    const repeat = prepare(scene)
    const sample = scene.focus ?? peak
    for (let j = 0; j <= sample + 12; j++) repeat()
    r.freshTrail = r.freshEye = true
    r.draw(g, dt)
    const row = frames[sample]
    if (
      !row ||
      g.draws[D.puffs] !== row[5] ||
      g.hud.metres !== row[6] ||
      g.hud.air !== row[7] ||
      g.hud.grind !== row[8]
    )
      throw Error('Missed frame in ' + name)
    if ((name === 'night' && row[11] < 0.5) || (name === 'rail' && row[8] <= 0) || (name === 'jump' && row[7] <= 0))
      throw Error('Missed ' + name)
    let contact = null
    if (name === 'fast' || name === 'cloud') {
      const { speed, sink, lean, air, tumble, grind, skid, metres } = g.hud
      contact = { speed, sink, lean, air, tumble, grind, skid, metres }
      if (
        name === 'fast' &&
        (speed < 15 || Math.abs(lean) <= 0.45 || sink <= Math.fround(0.18) || air > 0 || tumble > 0 || grind > 0)
      )
        throw Error('Missed practice turn')
    }
    const split = await parts(Math.max(8, Math.min(32, count)), passes)
    if (verify && (split.calls !== row[3] || split.triangles !== row[4])) throw Error('Different draw at ' + name)
    return { name, before, after, frames, sample, split, contact }
  }
  const scenes = []
  for (const p of paths) scenes.push(await run(p))
  return { metrics, init, firstMemory, lastMemory: memory(), scenes }
}

// Scan the whole tape for the heaviest visible groups. Pick the same
// frame for both builds. A snow cloud away from the screen costs little.
async function select({ line, aspect }) {
  const { load, D } = await import('/player.js')
  const g = await load(fetch('/japow.wasm'))
  g.start(line.seed, line.mode)
  for (let i = 0; g.build(64) !== -2; i++) if (i > 5000) throw Error('Missing ground')
  const marks = { trees: { weight: 0 }, cloud: { weight: 0 } }
  for (const [i, [push, hold, mask, seconds]] of line.moves.entries()) {
    g.prepare()
    g.frame(seconds, push, hold, mask, aspect, 330, 1)
    if (i < 90 || i + 90 >= line.moves.length) continue
    const c = g.draws
    let trees = 0
    for (const kind of [0, 1, 8]) {
      const o = D.counts + 3 * kind
      trees += c[o] + c[o + 1] + c[o + 2]
    }
    if (trees > marks.trees.weight) marks.trees = { weight: trees, at: i }
    const snow = c[D.puffs]
    // Match the deep snow flag in the frame report. A loose edge
    // measures a skid and can be zero throughout a powder run.
    const h = g.hud
    if (h.sink > Math.fround(0.18) && h.air <= 0 && h.tumble <= 0 && h.grind <= 0 && snow > marks.cloud.weight) {
      marks.cloud = { weight: snow, at: i, sink: h.sink, speed: h.speed, lean: h.lean }
    }
  }
  if (!marks.trees.at || !marks.cloud.at) throw Error('Missing tree or powder scene')
  return marks
}

// The same exercise as the phone run. Each revision rides its own
// Practice line. Keep the whole approach and report where it landed.
async function exercise({ mode, aspect }) {
  const { load, D } = await import('/player.js')
  const g = await load(fetch('/japow.wasm'))
  const seed = 4242,
    hz = 60,
    dt = 1 / hz
  g.start(seed, mode)
  for (let i = 0; g.build(64) !== -2; i++) if (i > 5000) throw Error('Missing ground')
  let elapsed = 0,
    peak = -1,
    best,
    valid = 0
  const moves = []
  for (let i = 0; i < 64 * hz; i++) {
    let x = Math.max(-0.6, Math.min(0.6, g.aim(g.hud.speed * 0.75, false) * 2.6))
    if (g.hud.metres >= 260) {
      elapsed += dt
      const t = elapsed % 1.76
      x = (t < 0.39 || t > 1.27 ? 0.97 : -0.97) + x * 0.03
    }
    x = Math.round(x * 127) / 127
    moves.push([x, 0, 0, dt])
    g.prepare()
    g.frame(dt, x, 0, 0, aspect, 330, 1)
    const h = g.hud,
      w = g.draws[D.puffs]
    if (h.sink > Math.fround(0.18) && !h.air && !h.grind && !h.tumble && Math.abs(h.lean) > 0.45 && h.speed >= 15) {
      valid++
      if (w > peak) {
        peak = w
        best = { weight: w, at: i, sink: h.sink, speed: h.speed, lean: h.lean, metres: h.metres, skid: h.skid }
      }
    }
  }
  if (!valid) throw Error('Missing fast turn in deep snow')
  return { line: { seed, mode, hz, moves }, valid, best }
}

const read = async (f) => JSON.parse(await readFile(f, 'utf8'))
const save = async (d, k, v) => writeFile(join(d, k + '.json'), JSON.stringify(v) + '\n', { flag: 'wx' })
function shots(data, count, place, focus, live) {
  if (place) return ['summit', 'lift', 'group', 'named'].map((name) => ({ name, focus: Math.floor(count / 2) }))
  const paths = []
  const add = (name, key, at) => {
    const line = typeof key === 'string' ? tape(data, key) : key
    const n = Math.min(count, line.moves.length - 12)
    const first = Math.max(0, Math.min(line.moves.length - n - 12, at - 12 - Math.floor(n / 2)))
    const use = { ...line, moves: line.moves.slice(0, first + 12 + n) }
    paths.push({ name, line: use, first, n, focus: at - 12 - first })
  }
  add('start', 'long', 28)
  add('powder', 'powder', data.lines.find((l) => l.name === 'powder').marks.apex)
  add('jump', 'grab', data.lines.find((l) => l.name === 'grab').marks.grab)
  add('rail', 'rail', data.lines.find((l) => l.name === 'rail').marks.slide)
  add('trees', 'mountain', focus.trees.at)
  add('cloud', 'mountain', focus.cloud.at)
  add('night', 'mountain', data.lines.find((l) => l.name === 'mountain').marks.night)
  const turn = {
    mode: RIDING + RUN + (live ? CONTACT : 0),
    seed: 4242,
    moves: Array.from({ length: 352 }, (_, i) => [i < 154 ? 0 : Math.floor((i - 154) / 63) % 2 ? -0.92 : 0.92, 0, 0]),
  }
  const hard = focus.practice[+live]
  add('fast', hard.line, hard.best.at)
  paths.push({ name: 'season', line: turn, first: 131, n: Math.min(count, 209), focus: Math.min(53, count - 1) })
  return paths
}

const [folder, fixtures = 'tools/shots', base = '6ca4f45', rounds = '3', length = '120', quality = '0'] =
  process.argv.slice(2)
assert(folder, 'Supply a new output folder')
const count = +length,
  level = +quality
assert(Number.isInteger(count) && count >= 16 && count <= 600)
assert(Number.isInteger(+rounds) && +rounds >= 1 && Number.isInteger(level) && level >= 0 && level <= 4)
const root = resolve(folder)
const input = await read(join(fixtures, 'lines/recordings.json'))
await mkdir(root)
const ordinary = await players(root, base)
const resorts = await players(root, base, { hill: true })
const rows = []
for (const pair of [ordinary, resorts]) {
  assert.equal(pair[0].record.module, input.source, 'Changed baseline')
  assert.equal(pair[1].record.module, input.target, 'Stale recordings')
}
const dimensions = [
  [390, 844, 3],
  [844, 390, 3],
  [1440, 900, 1],
]
for (const [w, h, dpr] of dimensions) {
  const browser = await chrome()
  let focus
  try {
    const { page, errors } = await room(browser, ordinary[1], w, h, dpr)
    focus = await page.evaluate(select, { line: tape(input, 'mountain'), aspect: w / h })
    assert.deepEqual(errors, [])
    focus.practice = []
    for (const [k, p] of ordinary.entries()) {
      const test = await room(browser, p, w, h, dpr)
      focus.practice.push(
        await test.page.evaluate(exercise, { mode: PRACTICE + RUN + (k ? TRAINING : 0), aspect: w / h }),
      )
      assert.deepEqual(test.errors, [])
      await test.context.close()
    }
  } finally {
    await browser.close()
  }
  await save(root, 'selected-' + w, focus)
  for (let trial = 0; trial < +rounds; trial++) {
    for (const k of trial % 2 ? [1, 0] : [0, 1]) {
      for (const place of ['', 'rusutsu', 'hirafu']) {
        const build = (place ? resorts : ordinary)[k]
        const key = [w, trial, build.name, place || 'run'].join('-')
        // New browser and context for every cold load.
        const browser = await chrome()
        try {
          const { page, errors } = await room(browser, build, w, h, dpr)
          const paths = shots(input, count, place, focus, k === 1)
          const report = await page.evaluate(measure, {
            place,
            paths,
            count,
            level,
            trial,
            verify: k === 1,
            passes: true,
          })
          assert.deepEqual(errors, [])
          const loaded = await page.evaluate(() =>
            performance
              .getEntriesByType('resource')
              .map((e) => ({ path: new URL(e.name).pathname, bytes: e.decodedBodySize })),
          )
          const row = { key, w, h, trial, place, build: build.record, loaded, version: browser.version(), ...report }
          await save(root, key, row)
          rows.push(key)
          console.log(key, report.metrics.width, report.metrics.height, report.scenes.length)
        } finally {
          await browser.close()
        }
      }
    }
  }
}
await save(root, 'runs', rows)
