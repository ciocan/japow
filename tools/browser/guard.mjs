// Playwright snippet: tries what a stranger would, on a build served on port 4173 or JAPOW_PORT. It repeats the page's
// own requests as if another website had sent them, without saying where they come from, far too big, and far too
// often. It uses up the limits for a minute, so run it after the other checks. Never run it against japow.run.
async (page) => {
  const origin = 'http://127.0.0.1:' + Number(globalThis.JAPOW_PORT ?? 4173)
  const out = { problems: [], seen: {} }
  const expect = (ok, what) => ok || out.problems.push(what)
  const context = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } })
  await context.routeWebSocket(/.*/, (socket) => socket.close())
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const p = await context.newPage()
  const real = {}
  p.on('request', (r) => {
    if (r.method() !== 'POST') return
    const body = r.postData() ?? ''
    if (body.includes('"events"')) real.count ??= { url: r.url(), body }
    else if (body.includes('"ticket"')) real.begin ??= { url: r.url(), body }
  })
  await p.goto(origin + '/')
  await p.waitForSelector('[data-screen=title]')
  await p.waitForTimeout(800)
  if (!real.count || !real.begin) {
    out.problems.push('the page did not ask for what this repeats')
    return out
  }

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
