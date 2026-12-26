// Playwright snippet: rides steps 2 and 3 of docs/greybox.md on the page. A bot holds the thumb, since what is checked here is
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
  for (const step of ['course', 'run']) {
    await page.goto(`http://localhost:4173/?edge=${step}`)
    await page.evaluate((k) => localStorage.removeItem(k), `japow-${step}`)
    await page.waitForSelector('[data-screen=title]')
    await page.waitForTimeout(600)
    if (step === 'run') await shot('run-title')
    await page.evaluate(() => {
      const { input, game } = window.japow
      let flipped = false
      input.take = () => {
        const h = game.hud,
          s = Math.max(-1, Math.min(1, game.aim(h.speed * 0.6, true) * 3.4)),
          eased = h.wear > 0.85 ? Math.max(-0.5, Math.min(0.5, s)) : s
        // One flip off each kicker.
        const flip = h.air > 0 && !flipped && h.chunk === 4 && h.metres % 60 > 26 && h.metres % 60 < 36
        flipped = h.air > 0 && (flipped || flip)
        return { steer: window.crash ? 1 : h.skid > 0 ? 0 : eased, hold: 0, flags: flip ? 2 : 0 }
      }
    })
    await page.locator('#go').click()
    await page.waitForFunction(() => window.japow.game.hud.mode === 1)
    // A picture as each new kind of chunk comes up.
    const seen = new Set()
    const t0 = Date.now()
    while (Date.now() - t0 < 55000) {
      const h = await page.evaluate(() => ({ ...window.japow.game.hud }))
      if (h.mode === 2 || h.metres > 1230) break
      if (!seen.has(h.chunk) && h.metres % 60 > 16) {
        seen.add(h.chunk)
        await shot(`${step}-chunk${h.chunk}`)
      }
      await page.waitForTimeout(60)
    }
    out[step] = await page.evaluate(() => {
      const h = window.japow.game.hud
      return {
        metres: Math.round(h.metres),
        score: Math.round(h.score),
        shown: document.getElementById('run-score').textContent,
        birds: document.getElementById('run-times').textContent,
        chunks: null,
      }
    })
    out[step].chunks = [...seen]
    await page.evaluate(() => (window.crash = true))
    await page.waitForSelector('#fell', { timeout: 15000 }).catch(() => out.problems.push('no end screen in ' + step))
    await page.waitForTimeout(700)
    await shot(`${step}-end`)
    out[step].end = await page.locator('#fell').innerText()
    out[step].log = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), `japow-${step}`)
  }
  return out
}
