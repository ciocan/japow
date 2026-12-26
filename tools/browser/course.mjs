// Playwright snippet: rides step 2 of docs/greybox.md on the page. A bot holds the thumb, since what is checked here is
// the picture, the readout, the end screen and the log. tests/course.test.ts checks the riding.
async (page) => {
  const out = { problems: [], shots: [] }
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') out.problems.push('error ' + m.text())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const shot = async (name) => {
    await page.screenshot({ path: `tools/shots/course-${name}.png` })
    out.shots.push(name)
  }
  await page.goto('http://localhost:4173/?edge=course')
  await page.evaluate(() => localStorage.removeItem('japow-course'))
  await page.waitForSelector('[data-screen=title]')
  await page.evaluate(() => {
    const { input, game } = window.japow
    window.brave = true
    input.take = () => {
      const h = game.hud,
        s = Math.max(-1, Math.min(1, game.aim(h.speed * 0.6, window.brave) * 3.4))
      const steer = h.skid > 0 ? 0 : h.wear > 0.85 ? Math.max(-0.5, Math.min(0.5, s)) : s
      return { steer: window.crash ? 1 : steer, hold: 0, flags: 0 }
    }
  })
  await page.locator('#go').click()
  await page.waitForFunction(() => window.japow.game.hud.mode === 1)
  // One picture of each kind of chunk, taken from just before it.
  const kinds = await page.evaluate(() => {
    window.met = []
    return window.met
  })
  out.start = kinds.length
  for (const at of [100, 200, 330, 450]) {
    await page
      .waitForFunction((m) => window.japow.game.hud.metres > m || window.japow.game.hud.mode === 2, at, {
        timeout: 40000,
        polling: 'raf',
      })
      .catch(() => out.problems.push('never reached ' + at))
    await shot(String(at))
  }
  out.riding = await page.evaluate(() => {
    const h = window.japow.game.hud
    return {
      metres: Math.round(h.metres),
      flock: h.flock,
      score: Math.round(h.score),
      shown: document.getElementById('score').textContent,
      birds: document.getElementById('flock').textContent,
      scoreSeen: document.getElementById('score').offsetParent !== null,
    }
  })
  await page.waitForFunction(() => window.japow.game.hud.metres > 1165 || window.japow.game.hud.mode === 2, null, {
    timeout: 60000,
    polling: 'raf',
  })
  await shot('great')
  await page.waitForTimeout(3500)
  await page.evaluate(() => (window.crash = true))
  await page.waitForSelector('#fell', { timeout: 15000 }).catch(() => out.problems.push('no end screen'))
  await page.waitForTimeout(700)
  await shot('end')
  out.end = await page.locator('#fell').innerText()
  out.log = await page.evaluate(() => JSON.parse(localStorage.getItem('japow-course')))
  return out
}
