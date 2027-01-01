// Playwright snippet: plays in real time with two real touches at once, the way two thumbs would.
// It checks that the thumbs steer, jump, flip, spin and butter, that one crash ends the run and one tap
// starts the next, that menus work, and it times frames.
async (page) => {
  const out = { problems: [] }
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) out.problems.push(m.type() + ' ' + m.text())
  })
  // Playwright restores its own viewport on navigation, even after the touch override.
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  const wait = (ms) => page.waitForTimeout(ms),
    shot = (name) => page.screenshot({ path: `tools/shots/${name}.png` })
  const expect = async (name, fn) => {
    if (!(await page.evaluate(fn))) out.problems.push('FAILED ' + name)
  }
  // Two fingers: 1 is the left thumb and 2 the right.
  const down = new Map(),
    send = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down.values()] })
  const press = async (id, x, y) => {
    down.set(id, { id, x, y })
    await send('touchStart')
  }
  const slide = async (id, x, y, steps = 5) => {
    // Send samples eight milliseconds apart even when the browser takes longer to acknowledge them.
    const a = down.get(id), moves = []
    for (let i = 1; i <= steps; i++) {
      down.set(id, { id, x: a.x + ((x - a.x) * i) / steps, y: a.y + ((y - a.y) * i) / steps })
      moves.push(send('touchMove'))
      await wait(8)
    }
    await Promise.all(moves)
  }
  const lift = async (id) => {
    const p = down.get(id)
    down.delete(id)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [p] })
  }

  const tap = async (what) => {
    const b = await page.locator(what).boundingBox()
    await press(9, b.x + b.width / 2, b.y + b.height / 2)
    await lift(9)
  }

  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow)
  await expect('both thumbs fit the phone', () => innerWidth === 390 && innerHeight === 844)
  await wait(1500)
  await shot('title')
  out.gpu = await page.evaluate(() => {
    const gl = window.japow.renderer.gl,
      e = gl.getExtension('WEBGL_debug_renderer_info')
    return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'
  })
  await tap('#go')
  await wait(700)
  await expect(
    'riding after Drop in',
    () => window.japow.game.hud.mode === 1 && document.getElementById('app').dataset.screen === 'riding',
  )
  await shot('thumbs')

  // The controls, on a practice mountain where falls do not end the run.
  await page.evaluate(() => {
    window.japow.begin(3, 4242)
    const s = (window.__seen = { from: 0, direction: 1, press: 0, twirl: 0, air: 0, flip: 0, spin: 0, lean: 0, events: [] }),
      { hud } = window.japow,
      event = hud.event
    hud.event = function (e) {
      s.events.push([...e])
      return event.call(this, e)
    }
    setInterval(() => {
      const h = window.japow.game.hud
      s.press = Math.max(s.press, h.press)
      s.twirl = Math.max(s.twirl, Math.abs(h.twirl))
      s.air = Math.max(s.air, h.air)
      if (h.air > 0) {
        s.flip = Math.max(s.flip, s.direction * h.flip)
        s.spin = Math.max(s.spin, s.direction * (h.spin - s.from))
      }
      s.lean = h.lean
    }, 8)
  })
  const clear = () =>
      page.evaluate(() => Object.assign(window.__seen, { press: 0, twirl: 0, air: 0, flip: 0, spin: 0, events: [] })),
    seen = () => page.evaluate(() => window.__seen)
  const ready = () => page.waitForFunction(() => window.japow.game.hud.air === 0 && window.japow.game.hud.tumble <= 0)
  await wait(1500)
  await press(1, 90, 640)
  await slide(1, 150, 640)
  await wait(350)
  out.right = (await seen()).lean
  await slide(1, 40, 640, 8)
  await wait(450)
  out.left = (await seen()).lean
  if (!(out.right > 0.4)) out.problems.push('FAILED left thumb right leans right')
  if (!(out.left < -0.4)) out.problems.push('FAILED left thumb left leans left')
  // The right thumb jumps while the left one is still steering.
  await slide(1, 95, 640)
  await ready()
  await clear()
  await press(2, 300, 640)
  await wait(90)
  out.both = await page.evaluate(() => ({ left: !!window.japow.input.left, right: !!window.japow.input.right }))
  if (!out.both.left || !out.both.right) out.problems.push('FAILED both thumbs count at once')
  await wait(130)
  await shot('jump')
  await lift(2)
  if (!(await page.evaluate(() => !!window.japow.input.left && !window.japow.input.right)))
    out.problems.push('FAILED lifting the right thumb leaves the left one')
  await wait(1200)
  out.air = (await seen()).air
  if (!(out.air > 0.25)) out.problems.push('FAILED right thumb jumps')
  for (const [name, x, y, what] of [
    ['flick up flips', 300, 570, 'flip'],
    ['flick down flips', 300, 710, 'flip'],
    ['flick right spins', 370, 640, 'spin'],
    ['flick left spins', 230, 640, 'spin'],
  ]) {
    let best = 0
    for (let tries = 0; tries < 3 && best < 5; tries++) {
      // Take off on the same stretch of snow each time. It leaves
      // room for a full flip. One sideways flick now gives a 180.
      await page.evaluate(() => window.japow.begin(3, 4242))
      await page.waitForFunction(() => {
        const h = window.japow.game.hud
        return h.metres >= 84 && h.metres < 100 && !h.air && h.tumble <= 0
      })
      // Turn all the way around with two jumps. Measure each jump
      // from its own takeoff, including the second one in switch.
      let turned = 0
      for (let j = 0; j < (what === 'spin' ? 2 : 1); j++) {
        await ready()
        await clear()
        await page.evaluate((direction) => {
          window.__seen.from = window.japow.game.hud.spin
          window.__seen.direction = direction
        }, x < 300 || y > 640 ? -1 : 1)
        await press(2, 300, 640)
        await slide(2, x, y, 3)
        if (name === 'flick up flips') {
          await wait(420)
          await shot('flip-live')
        }
        await lift(2)
        await wait(1500)
        const angle = (await seen())[what]
        const target = what === 'spin' ? Math.PI : Math.PI * 2
        if (Math.abs(angle - target) > 0.24) break
        if (!(await page.evaluate(() => window.japow.game.hud.tumble <= 0))) break
        turned += angle
      }
      best = Math.max(best, turned)
    }
    out[name] = +best.toFixed(1)
    if (best < 5) out.problems.push('FAILED ' + name)
  }
  await lift(1)
  // A short pull presses the tail. A longer one now brakes.
  // Let go as the board comes around, even on a slow display.
  const reach = await page.evaluate(() => window.japow.input.reach)
  for (let tries = 0; tries < 4; tries++) {
    await page.evaluate(() => window.japow.begin(3, 4242))
    await page.waitForFunction(() => {
      const h = window.japow.game.hud
      return h.metres >= 19 && h.metres < 30 && !h.air && h.tumble <= 0
    })
    await clear()
    await press(1, 95, 560)
    await slide(1, 95, 608, 4)
    await page.waitForFunction(() => window.japow.game.hud.press > 0.96, null, {timeout: 2500})
    await slide(1, 95 + 0.68 * reach, 608)
    await page.waitForFunction(() => window.__seen.twirl > 2.65, null, {timeout: 3500})
    await lift(1)
    if (!tries) await shot('butter-live')
    await wait(500)
    out.press = await seen()
    if (out.press.events.some((e) => e[0] === 17)) break
  }
  if (!(out.press.press > 0.8)) out.problems.push('FAILED pulling down presses the tail')
  if (!(out.press.twirl > 1.5)) out.problems.push('FAILED sliding in a press turns the board')
  if (!out.press.events.some((e) => e[0] === 17)) out.problems.push('FAILED letting go scores a butter')
  out.press = { press: +out.press.press.toFixed(2), twirl: +out.press.twirl.toFixed(1) }

  // Pause and resume.
  await tap('#pause')
  await wait(150)
  await expect(
    'pause screen',
    () => document.getElementById('app').dataset.screen === 'paused' && !!document.getElementById('paused'),
  )
  const t0 = await page.evaluate(() => window.japow.game.hud.clock)
  await wait(300)
  if (t0 !== (await page.evaluate(() => window.japow.game.hud.clock)))
    out.problems.push('FAILED time stops while paused')
  await tap('#resume')
  await wait(200)
  await expect(
    'resumes',
    () => document.getElementById('app').dataset.screen === 'riding' && window.japow.game.hud.clock > 0,
  )
  await tap('#sound')
  await expect(
    'sound off',
    () =>
      document.getElementById('sound').getAttribute('aria-pressed') === 'false' &&
      window.japow.sound.ctx?.state === 'running',
  )
  await tap('#sound')

  // Ride on the autopilot in real time and time the frames.
  const time = (s) =>
    page.evaluate(
      (s) =>
        new Promise((done) => {
          const { input, game } = window.japow,
            take = input.take,
            gaps = []
          input.take = () => ({ steer: game.guide(), hold: 0, flags: 0 })
          let last = 0,
            n = 0
          const f = (t) => {
            if (last) gaps.push(t - last)
            last = t
            if (++n < s * 60) requestAnimationFrame(f)
            else {
              input.take = take
              gaps.sort((a, b) => a - b)
              const q = (p) => +gaps[Math.floor(gaps.length * p)].toFixed(1)
              done({
                mean: +(gaps.reduce((a, b) => a + b) / gaps.length).toFixed(2),
                p95: q(0.95),
                p99: q(0.99),
                max: q(0.9999),
                level: window.japow.renderer.level,
                size: window.japow.renderer.canvas.width + 'x' + window.japow.renderer.canvas.height,
                metres: Math.round(game.hud.metres),
                gates: game.hud.gates,
              })
            }
          }
          requestAnimationFrame(f)
        }),
      s,
    )
  out.frames = await time(12)
  await shot('live')
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  out.throttled = await time(10)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })

  // The real rules. Hands off, the first fence ends it, and one tap anywhere starts the next run.
  await page.evaluate(() => {
    window.japow.begin(1, 99)
  })
  out.ended = await page
    .waitForFunction(() => window.japow.game.hud.mode === 2, null, { timeout: 30000 })
    .then(
      () => true,
      () => false,
    )
  if (!out.ended) out.problems.push('FAILED one crash ends the run')
  else {
    const crash = Date.now()
    await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'over', null, { timeout: 5000 })
    await wait(400)
    await shot('over')
    await press(2, 250, 250)
    await lift(2)
    await page
      .waitForFunction(
        () => window.japow.game.hud.mode === 1 && document.getElementById('app').dataset.screen === 'riding',
        null,
        { timeout: 3000 },
      )
      .then(
        () => {
          out.backIn = Date.now() - crash
        },
        () => out.problems.push('FAILED a tap anywhere rides again'),
      )
    await wait(300)
    await expect(
      'the count starts again',
      () =>
        window.japow.game.hud.gates === 0 &&
        window.japow.game.hud.metres < 60 &&
        document.getElementById('gates').textContent === '0',
    )
  }
  return out
}
