// Playwright snippet: plays the game at `/` from the title to the end screen, on a new mountain, on the daily one and
// on a phone held sideways. It checks the readout, the coaching, the end screen, the records and sharing. A bot holds
// the thumb, since tests/run.test.ts checks the riding.
async (page) => {
  const out = { problems: [], seen: {} }
  const expect = (ok, what) => ok || out.problems.push(what)
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') out.problems.push('error ' + m.text())
  })
  const shot = (name) => page.screenshot({ path: `tools/shots/run-${name}.png` })
  const text = (id) => page.locator(id).innerText()
  const hud = () => page.evaluate(() => ({ ...window.japow.game.hud }))
  const past = (m) =>
    page.waitForFunction((m) => window.japow.game.hud.mode === 1 && window.japow.game.hud.metres > m, m, {
      timeout: 40000,
      polling: 'raf',
    })
  /** Rides the safe line, or the risky one, until `window.crash`. */
  const bot = () =>
    page.evaluate(() => {
      const { input, game } = window.japow
      input.take = () => {
        const h = game.hud,
          turn = Math.min(11 * Math.tan(Math.min(Math.abs(h.lean), 1.4)), 28.4) / Math.max(h.speed, 6)
        const s = Math.max(-1, Math.min(1, (game.aim(h.speed * 0.75, !!window.brave) - Math.sign(h.lean) * turn * 0.1) * 3))
        return { steer: window.crash ? 1 : h.skid > 0 ? 0 : h.wear > 0.8 ? s / 2 : s, hold: 0, flags: 0 }
      }
    })
  const crash = async () => {
    await page.evaluate(() => (window.crash = true))
    await page.waitForSelector('#ending', { timeout: 15000 })
    await page.waitForTimeout(700)
    await page.evaluate(() => (window.crash = false))
  }

  // Everything on the screen has to be on the screen.
  const fits = async (what, ids) => {
    const off = await page.evaluate(
      (ids) =>
        ids.filter((id) => {
          const r = document.getElementById(id).getBoundingClientRect()
          return !r.width || r.top < 0 || r.left < 0 || r.right > innerWidth || r.bottom > innerHeight
        }),
      ids,
    )
    expect(!off.length, `off the screen ${what}: ${off}`)
  }
  const SIZES = [
    [320, 568],
    [390, 844],
    [568, 320],
    [667, 375],
    [740, 360],
    [844, 390],
  ]
  const everySize = async (what, ids) => {
    const was = page.viewportSize()
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(150)
      await fits(`${what} at ${width}x${height}`, ids)
      await shot(`${what}-${width}`)
    }
    await page.setViewportSize(was)
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://localhost:4173/')
  await page.evaluate(() => ['japow-records-2', 'japow-coach'].forEach((k) => localStorage.removeItem(k)))
  await page.reload()
  await page.waitForSelector('[data-screen=title]')
  await page.waitForTimeout(700)
  // Stand in for the strictest iPhone: a new context waits to be resumed, and the audio session ignores a page that
  // is not playing yet. Without "playback", a phone on silent plays nothing.
  await page.evaluate(() => {
    let type = 'auto'
    const session = {
      get type() {
        return type
      },
      set type(to) {
        if (window.japow.sound.ctx?.state === 'running') type = to
      },
    }
    Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true })
    window.AudioContext = class extends AudioContext {
      constructor(options) {
        super(options)
        void super.suspend()
      }
    }
  })
  const plays = (type, what) =>
    page
      .waitForFunction(
        (type) => window.japow.sound.ctx?.state === 'running' && navigator.audioSession.type === type,
        type,
        { timeout: 2000 },
      )
      .catch(() => out.problems.push(what))
  await everySize('title', ['logo', 'go', 'daily', 'sound', 'top', 'updates-link', 'about-link'])
  await page.locator('#top').click()
  await page.waitForSelector('#board')
  await page.waitForTimeout(700)
  await everySize('board', ['tab-today', 'tab-ever', 'close'])
  await page.locator('#close').click()
  out.taught = await page.evaluate(() => localStorage.getItem('japow-coach'))
  expect(!out.taught, 'the coach talked to nobody behind the title')

  // A new mountain, with coaching.
  await bot()
  await page.locator('#go').click()
  await plays('playback', 'the first run started without sound')
  await page.locator('#sound').click()
  await plays('ambient', 'muting did not give the sound back to other apps')
  await page.locator('#sound').click()
  await plays('playback', 'the sound did not come back')
  // A phone call can stop the sound in the middle of a run.
  await page.evaluate(() => window.japow.sound.ctx.suspend())
  await page.locator('#view').click({ position: { x: 60, y: 600 } })
  await plays('playback', 'a thumb did not bring the sound back')
  await past(8)
  await page.waitForTimeout(500)
  out.seen.coach = await text('#run-tip')
  expect(/lean/i.test(out.seen.coach), 'the coach did not start with leaning')
  await past(150)
  await shot('riding')
  const h = await hud()
  expect(Math.abs(Number((await text('#run-score')).replace(/\D/g, '')) - h.score) < 60, 'the score shown is off')
  await crash()
  out.seen.end = await text('#ending')
  // While there are fewer than ten runs on the board, this one is asked for a name.
  if (await page.locator('#sign').count()) {
    await everySize('sign', ['final', 'again', 'other', 'share', 'top', 'standing', 'nick', 'save'])
    await page.locator('#nick').fill('Bot')
    await page.locator('#save').click()
    await page.waitForSelector('#board', { timeout: 20000 })
    out.signed = true
    await page.locator('#close').click()
  }
  await everySize('end', ['final', 'verdict', 'reach', 'again', 'other', 'share', 'top'])
  expect(/Your first score/.test(out.seen.end), 'the first run was not called the first')
  expect(/short of the great gate/.test(out.seen.end), 'the end screen left out the great gate')

  // The daily mountain is the same one twice.
  const start = async (id) => {
    await page.locator(id).click()
    await page.waitForFunction(() => window.japow.game.hud.mode === 1 && window.japow.game.hud.clock < 1)
    return page.evaluate(() => [30, 90, 150, 210].map((s) => window.japow.game.aim(s, true).toFixed(1)).join(' '))
  }
  const one = await start('#other')
  await past(70)
  await crash()
  await shot('daily-end')
  out.seen.daily = await text('#ending')
  expect(/Daily mountain, \d+ \w+/.test(out.seen.daily), 'the daily end screen has no date')
  if (!(await page.locator('#sign').count()))
    await everySize('daily-end', ['final', 'verdict', 'reach', 'again', 'other', 'share', 'top', 'end-day'])
  const two = await start('#again')
  expect(one === two, `the daily mountain changed: ${one} | ${two}`)
  await crash()
  out.records = await page.evaluate(() => JSON.parse(localStorage.getItem('japow-records-2')))
  expect(out.records.runs === 3 && out.records.best > 0 && out.records.dayBest > 0, 'the records are wrong')

  // Sideways, and back to the title with the day's best on it.
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(400)
  await shot('end-sideways')
  await page.reload()
  await page.waitForSelector('[data-screen=title]')
  await page.waitForTimeout(700)
  await shot('title-sideways')
  expect(/Best/.test(await text('#daily')), "the title does not show the day's best")
  await bot()
  await page.locator('#go').click()
  await past(60)
  await shot('riding-sideways')
  await fits('riding sideways', ['run-score', 'run-flock', 'run-speed', 'run-way'])
  await page.keyboard.press('Escape')
  await page.waitForSelector('#paused')
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'riding')
  await page.setViewportSize({ width: 390, height: 844 })
  return out
}
