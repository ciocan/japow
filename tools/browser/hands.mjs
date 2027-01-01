// Deliver two browser touches together. Watch the commands the ride actually used.
async (page) => {
  const checked = [],
    problems = []
  page.on('pageerror', (err) => problems.push(err.message))
  const cdp = await page.context().newCDPSession(page)
  const points = new Map()
  const touch = async (id, x, y) => {
    const type = points.has(id) ? 'touchMove' : 'touchStart'
    points.set(id, { id, x, y })
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...points.values()] })
  }
  const up = async (id) => {
    const point = points.get(id)
    points.delete(id)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [point] })
  }
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    const tag = width + 'x' + height
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/?practice')
    await page.waitForSelector('#app[data-screen=title] #go')
    await page.evaluate(() => {
      const { input, game } = window.japow
      const take = input.take.bind(input)
      window.samples = []
      input.take = (dt) => {
        const c = take(dt)
        const { spin, flip, air } = game.hud
        window.samples.push({ ...c, spin, flip, air, both: !!(input.left && input.right) })
        return c
      }
    })
    const start = async (first = false) => {
      if (!first) {
        await page.keyboard.press('Escape')
        await page.evaluate(() => (window.samples.length = 0))
        await page.locator('#retry').tap()
      } else await page.locator('#go').tap()
      await page.waitForFunction(
        () =>
          window.samples.length > 4 &&
          window.japow.game.hud.mode === 1 &&
          window.japow.game.hud.metres > 4 &&
          document.querySelector('[data-screen=riding]'),
      )
      await page.evaluate(() => (window.samples.length = 0))
    }
    const shot = async (label) => {
      const key = 'hands-' + label + '-' + tag
      await page.screenshot({ path: 'tools/shots/' + key + '.png' })
      checked.push(key)
    }
    const watch = async (expected, label, test) => {
      const samples = await page.evaluate(() => window.samples)
      const events = samples.filter((a) => a.flags).map((a) => a.flags)
      if (events.length !== 1 || events[0] !== expected || !samples.some(test))
        problems.push(tag + ' ' + label + ' commands ' + events.join(','))
    }
    const l = Math.round(width * 0.21),
      r = Math.round(width * 0.78),
      y = Math.round(height * 0.71)
    const air = () => page.waitForFunction(() => window.samples.some((s) => s.air > 0.15), null, { timeout: 3500 })
    await start(true)
    await touch(1, l, y)
    await touch(1, l + 15, y)
    await touch(2, r, y)
    await air()
    await shot('hold')
    await watch(1, 'straight', (s) => s.air > 0 && s.steer > 0.11 && s.hold === 1 && s.both)
    await up(2)
    await up(1)
    await start()
    await touch(1, l, y)
    await touch(1, l - 17, y)
    await touch(2, r, y)
    await touch(2, r + 47, y + 2)
    await page.waitForFunction(() => window.samples.some((s) => s.both), null, { timeout: 2500 })
    await up(2)
    await air()
    await shot('spin')
    await up(1)
    await watch(17, 'spin', (s) => s.air > 0 && s.spin > 0.1 && s.steer < -0.11)
    await start()
    await page.keyboard.down('ArrowLeft')
    await page.keyboard.press('Space')
    await air()
    await shot('jump')
    await watch(1, 'jump', (s) => s.air > 0 && s.steer < -0.1 && Math.abs(s.spin) < 0.7)
    await page.keyboard.up('ArrowLeft')
    await start()
    await page.keyboard.press('j')
    await air()
    await watch(9, 'J', (s) => s.air > 0 && s.spin < -0.1)
    for (const [end, direction] of [
      ['Nose', -1],
      ['Tail', 1],
    ]) {
      await start()
      if (direction < 0) {
        await touch(1, l, y)
        await touch(1, l, y - 55)
      } else await page.keyboard.down('ArrowDown')
      await page.waitForFunction(() => window.japow.game.hud.press > 0.9998, null, { timeout: 2500 })
      if (direction < 0) await up(1)
      else await page.keyboard.up('ArrowDown')
      await page.waitForFunction(
        (end) => document.querySelector('#run-calls')?.textContent.includes(end + ' press'),
        end,
        { timeout: 1500 },
      )
      await shot(end.toLowerCase())
      const command = direction < 0 ? 3 : 2
      const samples = await page.evaluate(() => window.samples)
      if (!samples.some((s) => s.hold === command) || samples.some((s) => s.air > 0 || s.flags))
        problems.push(end + ' input')
    }
    for (const end of ['Nollie', 'Ollie']) {
      await start()
      if (end === 'Nollie') {
        await touch(1, l, y)
        await touch(1, l, y - 55)
      } else await page.keyboard.down('ArrowDown')
      await page.waitForFunction(() => window.japow.game.hud.press > 0.96, null, { timeout: 2000 })
      if (end === 'Nollie') {
        await touch(2, r, y)
        await up(2)
      } else await page.keyboard.press('Space')
      await air()
      await shot(end.toLowerCase())
      const text = await page.locator('#run-calls').textContent()
      if (!text.includes(end)) problems.push(end + ' not called')
      if (end === 'Nollie') await up(1)
      else await page.keyboard.up('ArrowDown')
      await watch(1, end, (s) => s.flags === 1 && s.hold === (end === 'Nollie' ? 3 : 2) && !s.air)
    }
    // Press, slide sideways and let go as the board comes around.
    // Wait on the angle in the ride. Wall time varies with the display.
    await start()
    const reach = await page.evaluate(() => window.japow.input.reach)
    await touch(1, l, y)
    await touch(1, l, y + 48)
    await page.waitForFunction(() => window.japow.game.hud.press > 0.96, null, { timeout: 2500 })
    await touch(1, l + 0.68 * reach, y + 48)
    await page.waitForFunction(() => window.japow.game.hud.spin > 2.65, null, { timeout: 3500 })
    await up(1)
    await page.waitForFunction(() => document.querySelector('#run-calls')?.textContent.includes('Butter 180'), null, {
      timeout: 2000,
    })
    await shot('butter')
    await touch(1, l, y)
    await touch(1, l - 0.83 * reach, y)
    const carveAt = await page.evaluate(() => window.japow.game.hud.clock)
    await page.waitForFunction((t) => window.japow.game.hud.clock > t + 0.79, carveAt, { timeout: 3500 })
    await touch(1, l + 0.83 * reach, y)
    await page.waitForFunction(() => document.querySelector('#run-calls')?.textContent.includes('Switch carve'), null, {
      timeout: 2000,
    })
    await shot('switch')
    await up(1)
    for (const fingers of [true, false]) {
      await start()
      // Ride to the first big lip in the same game, then let the
      // browser deliver the stroke and its release in real time.
      await page.evaluate(() => {
        const { game: g, renderer: r } = window.japow
        for (let i = 0; i < 1500; i++) {
          for (let j = 0; j < 2; j++) {
            const k = g.build(3)
            if (k >= 0) r.strip(k, g.stage)
          }
          g.frame(1 / 120, Math.max(-1, Math.min(1, g.aim(13, true) * 3.2)), 0, 0, r.aspect, 330, 1)
          if (g.hud.mode !== 1) throw Error('Stopped before the lip at ' + g.hud.metres)
          if (g.hud.metres > 131 && g.hud.air > 0.04) {
            window.samples.length = 0
            return
          }
        }
        throw Error('Missed practice lip')
      })
      await air()
      if (fingers) {
        await touch(1, r, y)
        await touch(1, r, y - 60)
      } else {
        await page.keyboard.down('Shift')
        await page.keyboard.down('ArrowUp')
      }
      await page.waitForFunction(() => window.japow.game.hud.air > 0.98, null, { timeout: 3500 })
      await shot(fingers ? 'japan' : 'keys')
      if (fingers) await up(1)
      else {
        await page.keyboard.up('ArrowUp')
        await page.keyboard.up('Shift')
      }
      await page.waitForFunction(() => document.querySelector('#run-calls')?.textContent.includes('Japan grab'), null, {
        timeout: 3500,
      })
      const bad = await page.evaluate(
        () =>
          !window.samples.some((s) => s.flags === 32 && s.air && s.hold === 1) ||
          window.samples.some((s) => s.flags & 31) ||
          window.japow.game.hud.skid > 0,
      )
      if (bad) problems.push(tag + ' Japan command or landing')
    }
    await start()
    await page.keyboard.press('Space')
    await air()
    // Hit jump on the first possible frame of a retry after pausing in the air.
    await page.keyboard.press('Escape')
    await page.waitForSelector('#retry')
    await page.evaluate(() => {
      const observer = new MutationObserver(() => {
        if (document.getElementById('app').dataset.screen !== 'riding') return
        observer.disconnect()
        window.samples.length = 0
        window.oldAir = window.japow.input.air
        for (const type of ['keydown', 'keyup'])
          window.dispatchEvent(new KeyboardEvent(type, { key: ' ', code: 'Space', bubbles: true }))
      })
      observer.observe(document.getElementById('app'), { attributes: true, attributeFilter: ['data-screen'] })
    })
    await page.locator('#retry').tap()
    await page.waitForFunction(() => window.oldAir !== undefined && window.samples.length > 10, null, { timeout: 3000 })
    const after = await page.evaluate(() => [window.oldAir, window.samples[0]?.flags])
    if (after[0] || after[1] !== 1) problems.push(tag + ' jump lost after retry ' + after.join(' '))
    await page.keyboard.press('Escape')
    await page.waitForSelector('#resume')
  }
  return { checked, problems }
}
