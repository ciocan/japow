// The whole first rail, using browser input and the real frame clock.
// Keep the browser's time out of the replay fixtures in tests/rail.ts.
async (page) => {
  const checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  const cdp = await page.context().newCDPSession(page)
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    const tag = width + 'x' + height
    const shot = async (label) => {
      const key = 'rail-' + label + '-' + tag
      await page.screenshot({ path: 'tools/shots/' + key + '.png' })
      checked.push(key)
    }
    const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 8500 })
    const state = () => page.evaluate(() => window.rail)
    const start = async (button) => {
      await page.evaluate(
        () => (window.rail = { longest: 0, turn: 0, air: 0, pops: 0, skid: false, landed: false, slides: [] }),
      )
      await page.locator('#' + button).tap()
      await wait(
        () =>
          !!document.querySelector('[data-screen=riding]') &&
          window.japow.game.hud.metres > 5 &&
          window.japow.game.hud.metres < 22,
      )
    }
    const retry = async () => {
      await page.keyboard.press('Escape')
      await page.waitForSelector('#retry')
      await start('retry')
    }
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/?practice')
    await page.waitForSelector('#app[data-screen=title] #go')
    await page.locator('#opening').selectOption({ label: 'Rail' })
    await wait(() => document.querySelector('#title ul').textContent.includes('Let go halfway'))
    await page.waitForTimeout(500)
    await shot('title')
    await page.evaluate(async () => {
      const { game } = window.japow
      const { E } = await import('/src/engine/module.ts')
      const frame = game.frame.bind(game)
      game.frame = (...args) => {
        const result = frame(...args)
        if (!window.rail || game.hud.mode === 0) return result
        const a = window.rail,
          h = game.hud
        if (h.grind > 0) {
          a.longest = Math.max(a.longest, h.grind)
          a.turn = Math.max(a.turn, Math.abs(h.spin))
        }
        if (a.longest > 0) {
          if (h.skid) a.skid = true
          a.air = Math.max(a.air, h.air)
          if (a.air > 0 && h.air === 0) a.landed = true
          for (const [k, t] of game.events) {
            if (k === E.slide) a.slides.push(t)
            if (k === E.pop) a.pops++
          }
        }
        return result
      }
    })
    await start('go')
    const called = (label) => wait((text) => document.getElementById('run-calls')?.textContent.includes(text), label)
    await called('Rail 50-50')
    await shot('straight')
    let a = await state()
    if (a.longest < 0.6 || a.turn > 0.06 || a.pops !== 0 || !a.landed || a.skid || a.slides.join() !== '10')
      problems.push('50-50 ' + tag)
    await retry()
    const touch = (type, x) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: [{ x: Math.round(width * 0.21 + x), y: Math.round(height * 0.67), id: 1 }],
      })
    await touch('touchStart', 0)
    await wait(() => window.japow.game.hud.grind > 0)
    await touch('touchMove', 66)
    await wait(() => window.japow.game.hud.grind > 0.31)
    await shot('turn')
    await wait(() => window.japow.game.hud.grind > 0.47)
    await touch('touchEnd', 66)
    await called('Boardslide')
    await shot('across')
    a = await state()
    if (a.turn < 1.38 || !a.landed || a.skid || a.slides.join() !== '11') problems.push('boardslide ' + tag)
    await retry()
    await wait(() => window.japow.game.hud.grind > 0.29)
    await page.touchscreen.tap(Math.round(width * 0.78), Math.round(height * 0.7))
    await wait(() => window.rail.air > 0.16)
    await shot('pop')
    await called('Rail 50-50')
    a = await state()
    if (a.longest >= 0.6 || a.pops !== 1 || a.slides.join() !== '10' || a.skid || !a.landed) problems.push('pop ' + tag)
    await retry()
    await wait(() => window.japow.game.hud.grind > 0.03)
    await page.keyboard.down('ArrowLeft')
    await page.waitForSelector('#practice-end', { timeout: 8500 })
    await page.keyboard.up('ArrowLeft')
    await page.waitForTimeout(420)
    await shot('fall')
    if (!(await page.locator('#practice-end').innerText()).includes('Let go halfway along the rail'))
      problems.push('rail advice ' + tag)
    a = await state()
    if (a.turn < 1.45 || a.slides.length || (await page.evaluate(() => window.japow.game.hud.how !== 3)))
      problems.push('held through landing ' + tag)
    await start('again')
    await wait(() => window.japow.game.hud.grind > 0.12)
    await page.keyboard.press('Escape')
  }
  return { checked, problems }
}
