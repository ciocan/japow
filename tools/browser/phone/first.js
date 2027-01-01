// Dev page only. No account, controls, live connection or score submission.
// Use real draws on both passes. A pixel read would stall the next frame.
const canvas = document.querySelector('canvas')
const place = location.search.slice(1) || 'practice'
// The browser's first timestamp can predate the work that built the scene.
// Measure when our callback actually runs. Count that work only in entry.
const tick = () => new Promise(resolve => requestAnimationFrame(() => resolve(performance.now())))
let interrupted = false
document.addEventListener('visibilitychange', () => { interrupted ||= document.hidden })

async function measure() {
  if (!import.meta.env.DEV || !['practice', 'rusutsu', 'hirafu'].includes(place)) throw Error('Open the local check.')
  const [api, { Renderer }, bytes] = await Promise.all([
    import('/src/engine/module.ts'), import('/src/engine/render.ts'), fetch('/src/engine/japow.wasm'),
  ])
  const { D, JUMP, BACK, PRACTICE, TRAINING, RUN, U, HANGER } = api
  const g = await api.load(bytes)
  const resort = place !== 'practice'
  const r = new Renderer(canvas, g, resort)
  const { gl } = r
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const driver = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  const timed = !!driver && !/swiftshader|software|basic render|llvmpipe|softpipe|virtualbox/i.test(driver)
  const report = { timed, width: canvas.width, height: canvas.height, level: r.level }
  const { innerWidth: w, innerHeight: h } = window
  let start, step
  const dt = 1 / 60
  if (resort) {
    const [{ Hill }, { fetchResort, liftData, heightAt, CABIN, SINGLE }, { aim }] = await Promise.all([
      import('/src/engine/hill.ts'), import('/src/engine/resort.ts'), import('../studio.js'),
    ])
    const map = await fetchResort(place, new AbortController().signal, () => {})
    g.loadHill(map, liftData)
    const hill = new Hill(r, map, g)
    r.hill = hill
    // Approach a covered chair from beside the cable, well clear of the ground.
    const lift = map.lifts.findIndex(l => l.seat !== CABIN && l.seat !== SINGLE && l.look.hood !== 'none')
    if (lift < 0) throw Error('Missing covered chair')
    const cars = g.chairs(lift, 0, -1)
    let top = -Infinity, index = 0
    for (let j = 0; j < cars.length; j += HANGER) {
      const room = cars[j + 1] - heightAt(map, cars[j], cars[j + 2])
      if (room > top) { top = room; index = j }
    }
    const [x, y, z, dir] = cars.subarray(index, index + 4)
    const a = Math.cos(dir), b = Math.sin(dir)
    const side = heightAt(map, x + 60 * a, z + 60 * b) < y - 5 ? 1 : -1
    start = () => {
      g.startHill(x, z, dir)
      hill.scenery.reset()
      g.setLifts(0, true)
    }
    step = (i) => {
      g.setLifts(i * dt * 1000)
      g.fillHill()
      const trees = hill.scenery.nearby(g.boardX, g.boardZ)
      if (trees) g.plantHill(trees)
      g.frame(dt, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      const focus = [x, y - 2.7, z].map((v, k) => v - g.uni[U.org + k])
      const d = (60 - i * 0.5) * side
      aim(g, U, [focus[0] + a * d, focus[1], focus[2] + b * d], focus, g.uni[U.basis + 3], r.aspect)
    }
  } else {
    start = () => {
      g.start(4242, PRACTICE | TRAINING | RUN)
      for (let i = 0; ; i++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (i > 5000) throw Error('Short mountain')
      }
    }
    step = (i) => {
      const k = g.prepare()
      if (k >= 0) r.strip(k, g.stage)
      // The same missed flip as the first impact check.
      g.frame(dt, 0, 0, i === 172 ? JUMP | BACK : 0, r.aspect, r.quality.far, r.quality.detail)
    }
  }
  for (const pass of ['first', 'repeat']) {
    const events = {}
    report[pass] = events
    start()
    r.freshTrail = r.freshEye = true
    let time = await tick()
    for (let i = 0; i < (resort ? 85 : 224); i++) {
      if (interrupted || document.hidden || innerWidth !== w || innerHeight !== h) throw Error('The screen changed. Run again.')
      const before = performance.now()
      step(i)
      const ready = performance.now()
      r.draw(g, dt)
      const done = performance.now()
      if (!i && pass === 'first' && timed) report.entry = done
      const next = await tick()
      const gap = next - time
      time = next
      const mark = (name) => {
        if (events[name]) return
        const row = { frame: i, calls: r.calls, triangles: r.tris }
        events[name] = row
        if (timed) Object.assign(row, { update: ready - before, submit: done - ready, gap, peak: gap })
      }
      if (!i) mark('start')
      if (resort) {
        if (r.hill.panes.length) mark('glass')
      } else {
        if (g.draws[D.puffs]) mark('spray')
        if (g.hud.tumble) mark('fall')
      }
      if (timed) for (const row of Object.values(events))
        if (i - row.frame < 3) row.peak = Math.max(row.peak, gap)
    }
    if (gl.isContextLost() || gl.getError()) throw Error('The picture was lost.')
    if (resort ? !events.glass : !events.spray || !events.fall) throw Error('An effect was missing.')
  }
  return report
}

function show(data) {
  const title = place + ' · ' + data.width + ' × ' + data.height + ' · level ' + data.level
  if (!data.timed) return title + '\nHardware timing unavailable.'
  const lines = [title, 'First draw sent at ' + data.entry.toFixed(1) + ' ms']
  for (const pass of ['first', 'repeat']) {
    lines.push('', pass.padEnd(7) + '  step  update   draw    gap   peak')
    for (const [name, row] of Object.entries(data[pass])) {
      const values = [row.update, row.submit, row.gap, row.peak].map(ms => ms.toFixed(1).padStart(7)).join('')
      lines.push(name.padEnd(7) + String(row.frame).padStart(6) + values)
    }
  }
  return lines.join('\n')
}

try {
  window.result = await measure()
  document.querySelector('pre').textContent = show(window.result)
} catch (error) {
  window.result = { error: error.message }
  document.querySelector('pre').textContent = error.message
}
canvas.hidden = true
document.querySelector('main').hidden = false
