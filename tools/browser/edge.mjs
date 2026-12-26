// Playwright snippet: plays the greybox of docs/greybox.md with one real touch, the way a left thumb would.
// It checks the warning, the save, both falls on snow, the question that `?edge=ask` puts, and the log.
async (page) => {
  const out = { problems: [], seen: {} }
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) out.problems.push(m.type() + ' ' + m.text())
  })
  await page.setViewportSize({ width: 390, height: 844 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true })
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  const shot = (name) => page.screenshot({ path: `tools/shots/edge-${name}.png` })
  const touch = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y: 640 }] })
  const hud = () => page.evaluate(() => ({ ...window.japow.game.hud }))
  const until = (test, what, ms = 9000) =>
    page.waitForFunction(test, null, { timeout: ms, polling: 'raf' }).catch(() => out.problems.push('never ' + what))
  const wide = 90,
    mid = 120

  /** Drop in, wait out the safe start, then lean all the way over until the board skids. */
  async function toSkid(go) {
    await page.locator(go).click()
    await until(() => window.japow.game.hud.mode === 1 && window.japow.game.hud.clock > 4.5, 'rode for 4.5 s')
    const h = await hud(),
      side = h.u > 0 ? -1 : 1
    await touch('touchStart', mid)
    await touch('touchMove', mid + side * wide)
    await until(() => window.japow.game.hud.wear > 0.75, 'wore the edge')
    return side
  }
  const ended = (id) => page.waitForSelector(id, { timeout: 9000 }).catch(() => out.problems.push('no ' + id))

  await page.goto('http://localhost:4173/?edge')
  await page.evaluate(() => localStorage.removeItem('japow-edge'))
  await page.waitForSelector('[data-screen=title]')
  await page.waitForTimeout(700)
  await shot('title')

  // Hold on: worn, skidding, washed out.
  await toSkid('#go')
  await shot('worn')
  await until(() => window.japow.game.hud.skid > 0.12, 'skidded')
  await shot('skid')
  await ended('#fell')
  await touch('touchEnd')
  await page.waitForTimeout(600)
  out.seen.wash = await page.locator('#fell').innerText()
  await shot('washed')

  // Ease off: saved. Then hold a skid and yank: an edge catch.
  let side = await toSkid('#again')
  await until(() => window.japow.game.hud.skid > 0.02, 'skidded')
  await touch('touchMove', mid + side * (wide - 50))
  await until(() => window.japow.game.hud.saves === 1, 'saved it')
  await touch('touchEnd')
  await page.waitForTimeout(1200)
  if ((await hud()).mode === 1) {
    const h = await hud()
    side = h.u > 0 ? -1 : 1
    await touch('touchStart', mid)
    await touch('touchMove', mid + side * wide)
    // Sooner than this nobody can have seen the skid, and a swap counts as a save.
    await until(() => window.japow.game.hud.skid > 0.14, 'skidded again')
    await touch('touchMove', mid - side * wide)
  } else out.problems.push('fell after the save')
  await ended('#fell')
  await touch('touchEnd')
  await page.waitForTimeout(600)
  out.seen.edge = await page.locator('#fell').innerText()
  if (!out.seen.edge.startsWith('Caught an edge')) out.problems.push('a yank in a skid did not catch an edge')

  // The same, but the page asks first.
  await page.goto('http://localhost:4173/?edge=ask')
  await page.waitForSelector('[data-screen=title]')
  await page.waitForTimeout(700)
  await toSkid('#go')
  await ended('#fell')
  await touch('touchEnd')
  await page.waitForTimeout(600)
  out.seen.asked = await page.locator('#fell').innerText()
  await shot('ask')
  await page.locator('[data-said="1"]').click()
  out.seen.told = await page.locator('#fell').innerText()
  out.log = await page.evaluate(() => JSON.parse(localStorage.getItem('japow-edge')))
  out.normal = await page.evaluate(() => ({
    best: localStorage.getItem('japow-best'),
    gates: localStorage.getItem('japow-gates'),
  }))
  return out
}
