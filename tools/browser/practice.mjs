// Play from the real title, with the old records on the phone and no ticket in practice.
async (page) => {
  const problems = [],
    checked = []
  const expect = (ok, why) => {
    if (!ok) problems.push(why)
  }
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text())
  })
  const title = () => page.waitForSelector('#app[data-screen=title] #go')
  const rows = [
    [320, 568],
    [360, 625],
    [568, 320],
    [390, 699],
    [844, 280],
    [390, 844],
    [844, 390],
    [1440, 900],
  ]
  const shot = async (label, ids, [width, height]) => {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(120)
    const errors = await page.evaluate((ids) => {
      const bad = [],
        seen = []
      for (const id of ids.split(' ')) {
        const el = document.getElementById(id)
        if (!el || getComputedStyle(el).visibility !== 'visible') {
          bad.push('missing ' + id)
          continue
        }
        // The score's line spans the whole viewport. Only its text can cover a button.
        const letters = document.createRange()
        letters.selectNodeContents(el)
        const r = id === 'run-score' ? letters.getBoundingClientRect() : el.getBoundingClientRect()
        if (
          !r.width ||
          !r.height ||
          r.top < -1 ||
          r.left < -1 ||
          r.bottom > innerHeight + 1 ||
          r.right > innerWidth + 1
        )
          bad.push('outside ' + id)
        for (const [other, q] of seen) {
          if (r.left < q.right - 0.5 && r.right > q.left + 0.5 && r.top < q.bottom - 0.5 && r.bottom > q.top + 0.5)
            bad.push(id + ' covers ' + other)
        }
        seen.push([id, r])
      }
      const { renderer: r, game } = window.japow
      if (!r.tris || r.gl.isContextLost() || r.gl.getError() || !game.uni.every(Number.isFinite)) bad.push('bad frame')
      return bad
    }, ids)
    const name = label + '-' + width + 'x' + height
    problems.push(...errors.map((e) => name + ' ' + e))
    await page.screenshot({ path: 'tools/shots/practice-' + name + '.png' })
    checked.push(name)
  }
  const sizes = async (label, ids, list = rows) => {
    for (const size of list) await shot(label, ids, size)
  }
  const origin = 'http://localhost:4173'
  // With the visit counter off, Practice can run without making a single server request.
  await page.addInitScript(() => localStorage.setItem('japow-stats', 'off'))
  await page.goto(origin)
  await title()
  await page.evaluate(() =>
    localStorage.setItem(
      'japow-records-2',
      JSON.stringify({ best: 45, far: 23, runs: 6, day: '2026-03-16', dayBest: 90 }),
    ),
  )
  await page.reload()
  await title()
  const records = () => page.evaluate(() => JSON.stringify({ ...localStorage }))
  const initial = await records()
  await page.waitForTimeout(470)
  expect((await page.locator('#setup').count()) === 0, 'equipment in ordinary run')
  await sizes('in', 'practice-link updates-link about-link top sound go real daily best')
  await page.setViewportSize({ width: 390, height: 844 })
  let local = false
  page.on('request', (r) => {
    if (r.isNavigationRequest()) local = new URL(r.url()).searchParams.has('practice')
    if (local && (r.method() === 'POST' || /_serverFn|resort\.wasm|\/api\//.test(r.url())))
      problems.push('online in practice')
  })
  await page.locator('#practice-link').tap()
  await page.waitForURL(origin + '/?practice')
  await title()
  expect(local && (await page.locator('#daily,#top,#real,#best').count()) === 0, 'ranked choices')
  await page.waitForTimeout(500)
  await page.evaluate(() => document.getElementById('opening').focus())
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  expect(await page.isVisible('#unranked'), 'menu keys reached the ride')
  await page.locator('#opening').selectOption({ label: 'Side bank' })
  await page.waitForTimeout(700)
  expect(
    await page.evaluate(() => document.querySelector('#opening option:checked').textContent === 'Side bank'),
    'choose bank',
  )
  await sizes('top', 'practice-link updates-link about-link sound go opening setup unranked')
  await page.evaluate(() => {
    const { game } = window.japow
    window.starts = []
    const start = game.start.bind(game)
    game.start = (seed, mode) => {
      window.starts.push([seed, mode])
      start(seed, mode)
    }
  })
  const riding = () =>
    page.waitForFunction(
      () => window.japow.game.hud.mode === 1 && window.japow.game.hud.metres > 5 && document.getElementById('practice'),
    )
  await page.locator('#go').tap()
  await riding()
  await page.waitForTimeout(500)
  await sizes('ride', 'practice pause sound run-speed run-score', rows.slice(-3))
  await page.locator('#pause').tap()
  await page.waitForSelector('#retry')
  const held = await page.evaluate(() => {
    const { game, renderer, U } = window.japow
    const draw = renderer.draw.bind(renderer)
    window.pausedDraws = 0
    renderer.draw = (g, dt) => {
      draw(g, dt)
      if (dt !== 0 || Math.abs(g.uni[U.basis + 7] - renderer.aspect) > 1e-5) return
      // Read before WebGL discards the frame.
      const gl = renderer.gl,
        pixel = new Uint8Array(4)
      gl.readPixels(gl.drawingBufferWidth >> 2, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      if (pixel[0] + pixel[1] + pixel[2] > 0) window.pausedDraws++
    }
    return game.hud.clock
  })
  await sizes('pause', 'guide leave retry sound resume', rows.slice(4))
  const frozen = await page.evaluate(() => [window.japow.game.hud.clock, window.pausedDraws])
  expect(frozen[0] === held && frozen[1] >= rows.length - 4, 'did not redraw the paused view')
  await page.locator('#resume').tap()
  await riding()
  await page.keyboard.press('p')
  await page.locator('#retry').click()
  await riding()
  await page.keyboard.down('ArrowRight')
  await page.waitForSelector('#practice-end', { timeout: 15000 })
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(620)
  expect(!!(await page.textContent('#practice-end h2')), 'missing fall')
  expect((await page.textContent('#practice-end')).includes('km/h'), 'missing speed')
  expect((await page.locator('#ending,#fell,#top').count()) === 0, 'ranked ending')
  await sizes('fall', 'leave sound again')
  await page.keyboard.press('Enter')
  await riding()
  const starts = await page.evaluate(() => window.starts)
  expect(
    starts.length === 3 &&
      starts.every(([seed, mode]) => seed === starts[0][0] && mode & 128 && mode & 256 && (mode & 7) === 1),
    'start changed',
  )
  await page.keyboard.press('p')
  await page.locator('#leave').tap()
  await title()
  expect((await records()) === initial, 'records changed')
  await page.locator('#practice-link').click()
  await page.waitForURL(origin + '/')
  await title()
  expect((await page.textContent('#best')).includes('45'), 'lost best')
  await page.locator('#go').tap()
  await page.waitForSelector('[data-screen=riding]')
  await page.waitForFunction(() => window.japow.game.hud.metres > 5)
  expect((await page.locator('#practice').count()) === 0, 'practice in regular run')
  return { problems, checked }
}
