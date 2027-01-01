// Playwright snippet: checks what the pages send for the stats, on a build served on port 4173 or JAPOW_PORT. It rides
// and falls, quits, rides on a resort, and turns the stats off and on again on the About page. Only Turnstile's key
// for tests leaves this machine. It cannot see what a page sends while it closes, because Playwright lets go of the page first. Put a proxy
// that logs in front of the server for that.
async (page, fresh) => {
  const origin = 'http://127.0.0.1:' + Number(globalThis.JAPOW_PORT ?? 4173)
  const out = { problems: [], seen: {} }
  const expect = (ok, what) => ok || out.problems.push(what)
  const context = fresh ?? await page.context().browser().newContext({ serviceWorkers: 'block' })
  await context.routeWebSocket(/.*/, (socket) => socket.close())
  await context.route('**/*', (route) =>
    [origin, 'https://challenges.cloudflare.com'].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())

  // The page and the server speak TanStack's own JSON, so look for our words in it.
  const sent = []
  context.on('request', (r) => {
    const body = r.method() === 'POST' ? (r.postData() ?? '') : ''
    if (!body.includes('"events"')) return
    // The frame rate comes with the browser, and nothing else here does.
    if (body.includes('"frames"') !== /"Chrome"/.test(body)) out.problems.push('the browser is in the wrong event')
    const found = [...body.matchAll(/"(open|start|end|quit|press|frames|trouble)"/g)].map((m) => m[1])
    sent.push({ names: found, id: body.match(/"([0-9a-f]{32})"/)?.[1], pass: body.includes('"pass.'), request: r })
  })
  const statuses = []
  context.on('response', (r) => sent.some((s) => s.request === r.request()) && statuses.push(r.status()))
  const names = () => sent.flatMap((s) => s.names)

  const p = await context.newPage()
  await p.setViewportSize({ width: 390, height: 844 })
  p.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  const title = () => p.waitForSelector('[data-screen=title]')
  /** The first events of a page wait for its pass. */
  const first = async (n = 1) => {
    for (let i = 0; i < 100 && names().length < n; i++) await p.waitForTimeout(100)
  }
  /** Hold a full lean, which ends any run within seconds. */
  const fall = () => p.evaluate(() => (window.japow.input.take = () => ({ steer: 1, hold: 0, flags: 0 })))

  await p.goto(origin + '/')
  await title()
  await first()
  expect(names().join() === 'open', `the title sent ${names()}`)

  await p.locator('#go').click()
  await p.waitForSelector('[data-screen=riding]')
  const before = sent.length
  await p.waitForTimeout(1500)
  expect(sent.length === before, 'something was sent during the ride')
  await fall()
  await p.waitForSelector('#ending', { timeout: 60000 })
  await p.waitForTimeout(500)
  out.seen.run = names().join()
  expect(out.seen.run === 'open,press,start,end,frames', `a run sent ${out.seen.run}`)

  // Quit the second one from the pause screen.
  sent.length = 0
  await p.waitForTimeout(700)
  await p.locator('#again').click()
  await p.waitForSelector('[data-screen=riding]')
  await p.waitForTimeout(1200)
  await p.keyboard.press('p')
  await p.locator('#paused #leave').click()
  await title()
  await p.waitForTimeout(500)
  out.seen.quit = names().join()
  expect(out.seen.quit === 'press,start,press,quit,frames', `a quit sent ${out.seen.quit}`)

  // A resort, and on to the page with all of them.
  sent.length = 0
  await p.goto(origin + '/rusutsu')
  await p.waitForSelector('[data-screen=above]', { timeout: 60000 })
  await first()
  await p.locator('#drop').click()
  await p.waitForSelector('[data-screen=riding]', { timeout: 30000 })
  await p.waitForTimeout(1500)
  await p.keyboard.press('p')
  await p.locator('#paused #leave').click()
  await p.waitForSelector('#resorts')
  await p.waitForTimeout(500)
  // The ride and the next page go out at the same moment, in either order.
  out.seen.resort = names().sort().join()
  expect(out.seen.resort === 'frames,open,open,press,press,quit,start', `a resort sent ${out.seen.resort}`)
  expect(sent.every((s) => s.pass), 'a page with a pass did not send it')
  const ids = new Set(sent.map((s) => s.id))
  expect(ids.size === 1, `one browser had ${ids.size} IDs`)

  // Practice counts starts and falls. No scores, distances, moves or detailed frame reports leave the page.
  sent.length = 0
  await p.goto(origin + '/?practice&dev')
  await title()
  await first()
  expect(names().join() === 'open', 'Practice visit')
  sent.length = 0
  await p.locator('#setup').click()
  await p.locator('#equipment label').filter({ hasText: 'Powder' }).click()
  await p.locator('#use-setup').click()
  await p.locator('#go').click()
  await p.waitForSelector('[data-screen=riding]')
  await fall()
  await p.waitForSelector('#practice-end', { timeout: 60000 })
  await first(6)
  expect(names().join() === 'press,press,press,start,end,frames', `Practice sent ${names()}`)
  const fitting = sent.map(s => s.request.postData()).join(' ')
  expect(fitting.includes('"setup"') && fitting.includes('"use-setup"'), 'missing setup buttons')
  expect(!/"(?:powder|twin|duck|forward|right|left|stance|foot|equipment)"/i.test(fitting), 'setup choices left Practice')
  for (const { request } of sent) {
    const body = request.postData()
    expect(body.includes('"practice"'), 'wrong Practice page')
    expect(!/"(?:score|metres|moves|packed|report)"/.test(body), 'Practice result left the device')
  }

  // Open the archive through Updates. Only page and control names belong in the counts.
  sent.length = 0
  await p.goto(origin + '/updates')
  await p.waitForSelector('#season-scores')
  await first()
  expect(names().join() === 'open', 'Updates visit')
  await p.keyboard.press('t')
  await p.waitForSelector('#past-scores')
  await p.keyboard.press('a')
  await p.waitForSelector('#about')
  await first(4)
  const updates = sent.map(s => s.request.postData()).join(' ')
  expect(updates.includes('"updates"') && updates.includes('"season-scores"') && updates.includes('"how-to-ride"'), 'missing Updates controls')
  expect(!/"(?:day|name|score|metres)"|\d{4}-\d\d-\d\d/.test(updates), 'archive data in stats')

  // The switch.
  const box = p.locator('#count-me')
  await box.scrollIntoViewIfNeeded()
  expect(await box.isChecked(), 'the switch does not start on')
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [1280, 800]]) {
    await p.setViewportSize({ width, height })
    await box.scrollIntoViewIfNeeded()
    await p.waitForTimeout(150)
    const size = await p.locator('label[for=count-me]').boundingBox()
    expect(size.height >= 44 && size.x >= 0 && size.x + size.width <= width, `the switch does not fit at ${width}`)
    await p.screenshot({ path: `tools/shots/stats-${width}.png` })
  }
  await p.locator('label[for=count-me]').click()
  expect(!(await box.isChecked()), 'the switch did not go off')
  await p.waitForTimeout(250)
  await p.screenshot({ path: 'tools/shots/stats-off.png' })
  const kept = () => p.evaluate(() => localStorage.getItem('japow-stats'))
  expect((await kept()) === 'off', 'the ID is still there')
  sent.length = 0
  await p.reload()
  await p.waitForTimeout(500)
  expect(!(await box.isChecked()), 'a reload turned it on again')
  await p.keyboard.press('u')
  await p.waitForSelector('#updates')
  await p.locator('#season-scores').click()
  await p.waitForSelector('#past-scores')
  await p.locator('#play').click()
  await title()
  await p.locator('#go').click()
  await p.waitForSelector('[data-screen=riding]')
  await fall()
  await p.waitForSelector('#ending', { timeout: 60000 })
  await p.waitForTimeout(500)
  expect(!sent.length, `turned off, it still sent ${names()}`)
  await p.goto(origin + '/about')
  await box.focus()
  await p.keyboard.press('Space')
  expect(await box.isChecked(), 'the keyboard cannot turn it on')
  await p.locator('#play').click()
  await title()
  await first()
  expect(sent.length > 0 && !ids.has(sent.at(-1).id), 'the old ID came back')

  out.seen.statuses = [...new Set(statuses)]
  expect(statuses.length > 0 && statuses.every((s) => s === 200), `the server answered ${out.seen.statuses}`)
  if (!fresh) await context.close()
  return out
}
