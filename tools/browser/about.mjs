// Playwright snippet: opens the About page from the title, reads it at five sizes and goes back to the game.
async (page) => {
  const out = { problems: [], seen: {} }
  const expect = (ok, what) => ok || out.problems.push(what)
  const asked = []
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => m.type() === 'error' && out.problems.push('error ' + m.text()))
  page.on('request', (r) => r.resourceType() === 'fetch' && asked.push(r.url()))
  const was = page.viewportSize()

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://localhost:4173/')
  await page.waitForSelector('[data-screen=title]')
  expect(
    await page.evaluate(() => getComputedStyle(document.body).overflowY === 'hidden'),
    'the game scrolls under your thumbs',
  )
  asked.length = 0
  await page.locator('#about-link').click()
  await page.waitForSelector('#about')
  await page.waitForTimeout(500)
  out.seen.title = await page.title()
  expect(out.seen.title === 'About Japow', 'the page has the wrong title')
  expect(!asked.some((url) => url.includes('.wasm')), 'reading about the game downloads the game')
  const head = await page.evaluate(() => ({
    canonical: [...document.querySelectorAll('link[rel=canonical]')].map((l) => l.href),
    viewport: [...document.querySelectorAll('meta[name=viewport]')].map((m) => m.content),
    about: document.querySelectorAll('meta[name=description]').length,
  }))
  expect(head.canonical.join() === 'https://japow.run/about', `canonical is ${head.canonical}`)
  expect(head.viewport.length === 1 && !head.viewport[0].includes('user-scalable'), 'the reader cannot zoom in')
  expect(head.about === 1, 'there are two descriptions')

  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(150)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(wide <= 0, `${wide}px too wide at ${width}`)
    await page.evaluate(() => scrollTo(0, 1e6))
    await page.waitForTimeout(100)
    const seen = await page.evaluate(() => {
      const r = document.getElementById('play').getBoundingClientRect()
      return scrollY > 0 && r.top >= 0 && r.bottom <= innerHeight
    })
    expect(seen, `cannot scroll to the end at ${width}x${height}`)
    await page.evaluate(() => scrollTo(0, 0))
    await page.screenshot({ path: `tools/shots/about-${width}.png`, fullPage: true })
  }

  await page.setViewportSize({ width: 390, height: 844 })
  out.seen.repo = await page.locator('#repo').getAttribute('href')
  await page.locator('#back').click()
  await page.waitForSelector('[data-screen=title]')
  await page.locator('#go').click()
  await page.waitForFunction(() => window.japow.game.hud.mode === 1)
  if (was) await page.setViewportSize(was)
  return out
}
