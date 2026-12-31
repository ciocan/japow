// Playwright snippet: tries what a stranger would, on a build served on port 4173 or JAPOW_PORT. It repeats the page's
// own requests as if another website had sent them, without saying where they come from, far too big, and far too
// often. It finishes a run without a pass and with made-up ones, and rides with Turnstile out of reach. It uses up the limits for a minute, so run it after the other checks. Never run it against japow.run.
async (page) => {
  const origin = 'http://127.0.0.1:' + Number(globalThis.JAPOW_PORT ?? 4173)
  const out = { problems: [], seen: {} }
  const expect = (ok, what) => ok || out.problems.push(what)
  const context = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } })
  await context.routeWebSocket(/.*/, (socket) => socket.close())
  let turnstile = true
  await context.route('**/*', (route) => {
    const from = new URL(route.request().url()).origin
    return from === origin || (turnstile && from === 'https://challenges.cloudflare.com') ? route.continue() : route.abort()
  })
  const p = await context.newPage()
  const real = {}
  p.on('request', (r) => {
    if (r.method() !== 'POST') return
    const form = r.headers()['content-type']?.startsWith('multipart/')
    if (form) {
      out.seen.finishes = (out.seen.finishes ?? 0) + 1
      real.finish ??= { url: r.url(), type: r.headers()['content-type'], body: r.postDataBuffer() }
      return
    }
    const body = r.postData() ?? ''
    if (body.includes('"events"')) real.count ??= { url: r.url(), body }
    else if (body.includes('"ticket"')) real.begin ??= { url: r.url(), body }
  })
  await p.goto(origin + '/')
  await p.waitForSelector('[data-screen=title]')
  /** Hold a full lean until the run is over. */
  const fall = async () => {
    await p.evaluate(() => (window.japow.input.take = () => ({ steer: 1, hold: 0, flags: 0 })))
    await p.locator('#go').click()
    await p.waitForSelector('#ending', { timeout: 60000 })
  }
  await fall()
  for (let i = 0; i < 100 && !(real.count && real.begin && real.finish); i++) await p.waitForTimeout(100)
  if (!real.count || !real.begin || !real.finish) {
    out.problems.push(`the page only asked for ${Object.keys(real)}`)
    return out
  }
  const { finish } = real
  delete real.finish

  const ours = { 'sec-fetch-site': 'same-origin' }
  const send = (to, headers, data = to.body) =>
    context.request.post(to.url, { headers: { 'content-type': 'application/json', 'x-tsr-serverFn': 'true', ...headers }, data })
  const status = async (...of) => (await send(...of)).status()

  for (const [name, to] of Object.entries(real)) {
    out.seen[name] = {
      ours: await status(to, ours),
      otherSite: await status(to, { 'sec-fetch-site': 'cross-site' }),
      sameSite: await status(to, { 'sec-fetch-site': 'same-site' }),
      otherOrigin: await status(to, { origin: 'https://example.com' }),
      nothing: await status(to, {}),
      tooBig: await status(to, ours, ' '.repeat(500_000) + to.body),
    }
    const { ours: fine, tooBig, ...strangers } = out.seen[name]
    expect(fine === 200, `${name}: our own page got ${fine}`)
    expect(tooBig === 413, `${name}: half a megabyte got ${tooBig}`)
    for (const [who, got] of Object.entries(strangers)) expect(got === 403, `${name}: ${who} got ${got}`)
  }

  // The run again, with everything right but the pass. Its ticket is used, so with a good pass it is `bad`.
  const again = async (change) => {
    const body = Buffer.from(change(finish.body.toString('latin1')), 'latin1'),
      said = await context.request.post(finish.url, { headers: { ...ours, 'content-type': finish.type, 'x-tsr-serverFn': 'true' }, data: body })
    return (await said.text()).match(/"(old|bad|busy|pass)"(?!:)/g)?.at(-1)
  }
  const PASS = /pass\.[0-9a-f]{24}\.\d{13}\.[0-9a-f]{64}/
  expect(PASS.test(finish.body.toString('latin1')), 'the run went out without a pass')
  out.seen.passes = {
    good: await again((b) => b),
    forged: await again((b) => b.replace(PASS, (s) => s.slice(0, -4) + (s.endsWith('0000') ? '1111' : '0000'))),
    empty: await again((b) => b.replace(PASS, '')),
    none: await again((b) => b.replace(/name="pass"/, 'name="nothing"')),
  }
  expect(JSON.stringify(Object.values(out.seen.passes)) === JSON.stringify(['"bad"', '"pass"', '"pass"', '"old"']), 'passes are not checked')

  // With Turnstile blocked the game plays on, says why the run is not ranked, and sends no run.
  turnstile = false
  const before = out.seen.finishes
  await p.reload()
  await p.waitForSelector('[data-screen=title]')
  await fall()
  await p.waitForTimeout(1500)
  expect(out.seen.finishes === before, 'a run went out without a pass')
  out.seen.blocked = (await p.locator('#ending').innerText()).replace(/\s+/g, ' ').slice(0, 200)
  await p.screenshot({ path: 'tools/shots/guard-blocked.png' })
  turnstile = true

  // An error inside a function still comes back as 200, so look for the leaderboard in the answer.
  if (!(await (await send(real.begin, ours)).text()).includes('boards')) {
    out.problems.push('starting a run fails. Has `bun run db` been run?')
    return out
  }
  // It is there until there have been too many.
  const answers = []
  for (let i = 0; i < 8; i++)
    answers.push(...await Promise.all(Array.from({ length: 10 }, async () => (await send(real.begin, ours)).text())))
  const served = answers.filter((a) => a.includes('boards')).length
  out.seen.flood = `${served} of ${answers.length} answered`
  expect(served > 20 && served <= 60, `a flood of ${answers.length} got ${served} answers`)

  // A player on the same network can still ride, and gets no error for it.
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.reload()
  await p.waitForSelector('[data-screen=title]')
  await p.locator('#go').click()
  await p.waitForSelector('[data-screen=riding]')
  await p.waitForTimeout(500)
  expect(!errors.length, `past the limit the page failed: ${errors}`)
  await context.close()
  return out
}
