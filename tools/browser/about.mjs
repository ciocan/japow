// Playwright snippet: opens the About page from the title, reads it at five sizes, checks its links and goes back to
// the game.
async (page) => {
  const out = { problems: [], seen: {} }
  const expect = (ok, what) => ok || out.problems.push(what)
  const asked = []
  page.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /webgl/i.test(m.text())) out.problems.push(`${m.type()} ${m.text()}`)
  })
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
  await page.evaluate(() => (window.same = true))
  await page.locator('#about-link').click()
  await page.waitForSelector('#about')
  await page.waitForTimeout(500)
  out.seen.title = await page.title()
  expect(out.seen.title === 'About Japow', 'the page has the wrong title')
  expect(new URL(page.url()).pathname === '/about', `the address became ${page.url()}`)
  expect(await page.evaluate(() => window.same), 'the link loaded the whole page again')
  expect(!asked.some((url) => url.includes('.wasm')), 'reading about the game downloads the game')
  const head = await page.evaluate(() => ({
    canonical: [...document.querySelectorAll('link[rel=canonical]')].map((l) => l.href),
    viewport: [...document.querySelectorAll('meta[name=viewport]')].map((m) => m.content),
    about: document.querySelectorAll('meta[name=description]').length,
    current: document.querySelectorAll('#about [aria-current]').length,
  }))
  expect(!head.current, 'a link to the game says it is the current page')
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

  // A reader who starts before the scripts arrive, reloads, or comes back from GitHub keeps their place.
  await page.setViewportSize({ width: 390, height: 844 })
  const place = async (what) => {
    await page.waitForLoadState('load')
    await page.waitForTimeout(700)
    const y = await page.evaluate(() => Math.round(scrollY))
    expect(Math.abs(y - 1200) < 100, `${what} moved the reader from 1200 to ${y}`)
  }
  const about = page.url()
  // Hold back the scripts until the reader has already scrolled.
  let release
  const scripts = new Promise((resolve) => {
    release = resolve
  })
  const local = 'http://localhost:4173/**'
  const wait = async (route) => {
    if (route.request().resourceType() === 'script') await scripts
    await route.continue()
  }
  await page.route(local, wait)
  await page.goto(about, { waitUntil: 'commit' })
  await page.waitForFunction(() => document.documentElement.scrollHeight > 2500)
  await page.evaluate(async () => {
    await document.fonts.ready
    scrollTo(0, 1200)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  })
  release()
  await place('loading')
  await page.unroute(local, wait)
  await page.keyboard.press('r')
  await page.waitForSelector('#resorts')
  await page.goBack()
  await page.waitForSelector('#about')
  await place('the first visit to Resorts')
  await page.evaluate(() => scrollTo(0, 1200))
  await page.waitForTimeout(1500) // the browser takes a moment to note the place
  await page.reload()
  await place('a reload')
  await page.goto('about:blank')
  await page.goBack()
  await place('coming back')

  out.seen.repo = await page.locator('#repo').getAttribute('href')
  const links = await page.evaluate(() =>
    [...document.querySelectorAll('#about a')].map((a) => ({
      href: a.href,
      away: a.origin !== location.origin,
      tab: a.target === '_blank',
    })),
  )
  out.seen.away = links.filter((l) => l.away).length
  for (const l of links) expect(l.away === l.tab, `${l.href} opens in ${l.tab ? 'a new' : 'the same'} tab`)
  // To the game and back, without loading the page again.
  const ready = () => page.waitForFunction(() => window.japow?.renderer.canvas.isConnected)
  await page.evaluate(() => scrollTo(0, 1200))
  await page.waitForTimeout(200)
  await page.locator('#back').evaluate((a) => a.click())
  await page.waitForSelector('[data-screen=title]')
  await ready()
  const game = await page.evaluate(() => ({
    y: scrollY,
    zoom: [...document.querySelectorAll('meta[name=viewport]')].map((m) => m.content).join('|'),
    title: document.title,
  }))
  expect(!game.y && game.title.startsWith('Japow, '), `the game came back as ${JSON.stringify(game)}`)
  expect(/^[^|]*user-scalable=no[^|]*$/.test(game.zoom), 'two thumbs can zoom the game')
  await page.goBack()
  await page.waitForSelector('#about')
  await place('going back from the game')
  // A browser keeps 16 pictures going at most, so each game has to give its own back.
  for (let i = 0; i < 20; i++) {
    await page.locator('#play').evaluate((a) => a.click())
    await page.waitForSelector('[data-screen=title]')
    await ready()
    const gl = await page.evaluateHandle(() => window.japow.renderer.gl)
    await page.locator('#about-link').click()
    await page.waitForSelector('#about')
    const lost = await gl.evaluate(async (gl) => {
      for (let i = 0; i < 20 && !gl.isContextLost(); i++) await new Promise((r) => setTimeout(r, 25))
      return gl.isContextLost()
    })
    if (!lost) {
      out.problems.push(`round ${i}: the game kept the graphics`)
      break
    }
  }
  expect(await page.evaluate(() => scrollY === 0), 'a new visit does not start at the top')
  await page.locator('#back').click()
  await page.waitForSelector('[data-screen=title]')
  await ready()
  await page.locator('#go').click()
  await page.waitForFunction(() => window.japow.game.hud.mode === 1)
  await page.waitForTimeout(500)
  const riding = await page.evaluate(() => ({
    sound: window.japow.sound.ctx?.state,
    metres: window.japow.game.hud.metres,
    lost: window.japow.renderer.gl.isContextLost(),
  }))
  expect(riding.sound === 'running' && riding.metres > 0 && !riding.lost, `no ride: ${JSON.stringify(riding)}`)
  if (was) await page.setViewportSize(was)
  return out
}
