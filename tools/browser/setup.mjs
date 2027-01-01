// Open the fitting screen from practice and use the actual buttons.
// Keep the opening independent of both boots and board. Check a retry.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    seen = []
  page.on('pageerror', (e) => problems.push(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') problems.push(e.text())
  })
  // Check offline fitting here. stats.mjs repeats a choice with visits on.
  await page.addInitScript(() => localStorage.setItem('japow-stats', 'off'))
  page.on('request', (r) => {
    if (r.method() === 'POST' || /resort\.wasm|_serverFn|\/api\//.test(r.url())) problems.push('online in practice')
  })
  const expect = (ok, what) => {
    if (!ok) problems.push(what)
  }
  await mkdir('tools/shots', { recursive: true })
  const sizes = [
    [320, 568],
    [360, 625],
    [568, 320],
    [390, 699],
    [844, 280],
    [390, 844],
    [844, 390],
    [1440, 900],
  ]
  const shot = async (name) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(140)
      const key = 'setup-' + name + '-' + width + 'x' + height
      const bad = await page.evaluate(() => {
        const errors = []
        const dialog = document.getElementById('equipment')
        if (
          !dialog.open ||
          dialog.scrollHeight > dialog.clientHeight + 1 ||
          dialog.scrollWidth > dialog.clientWidth + 1
        )
          errors.push('overflow ' + [dialog.scrollWidth, dialog.scrollHeight])
        const taken = []
        for (const e of dialog.querySelectorAll('label,button,#spec,h2,svg[viewBox^="-"]')) {
          const rect = e.getBoundingClientRect()
          if (
            rect.top < 0 ||
            rect.left < 0 ||
            rect.bottom > innerHeight + 1 ||
            rect.right > innerWidth + 1 ||
            !rect.width
          )
            errors.push('outside ' + e.tagName)
          if (e.matches('button,label') && (rect.width < 44 || rect.height < 44)) errors.push('small ' + e.textContent)
          for (const [other, q] of taken)
            if (
              rect.left < q.right - 0.5 &&
              rect.right > q.left + 0.5 &&
              rect.bottom > q.top + 0.5 &&
              rect.top < q.bottom - 0.5
            )
              errors.push('overlap ' + e.tagName + ' ' + other)
          taken.push([e.tagName, rect])
        }
        if (!dialog.contains(document.activeElement)) errors.push('focus escaped')
        return errors
      })
      problems.push(...bad.map((x) => key + ' ' + x))
      await page.screenshot({ path: 'tools/shots/' + key + '.png' })
      checked.push(key)
    }
  }
  const button = page.locator('#setup')
  const panel = page.locator('#equipment[open]')
  const tick = async (name) => page.locator('#equipment label').filter({ hasText: name }).tap()
  const summary = async () => page.locator('#spec').textContent()
  const title = async () => page.waitForSelector('#app[data-screen=title] #setup')
  const riding = async () =>
    page.waitForFunction(() => window.japow.game.hud.mode === 1 && window.japow.game.hud.metres > 5)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://localhost:4173/?practice')
  await title()
  await page.waitForTimeout(480)
  const { POWDER_BOARD, RIGHT_FOOT, FORWARD_STANCE, DIRECTIONAL_FLEX, BANK_LINE, RAIL_LINE, RUN, TRAINING, RIDING } =
    await page.evaluate(async () => {
      const m = await import('/src/engine/module.ts'),
        { POWDER_BOARD } = await import('/src/engine/mode.ts')
      const { game } = window.japow
      window.log = []
      const start = game.start.bind(game)
      game.start = (seed, mode) => {
        window.log.push(mode)
        start(seed, mode)
      }
      return {
        POWDER_BOARD,
        DIRECTIONAL_FLEX: m.DIRECTIONAL_FLEX,
        RIGHT_FOOT: m.RIGHT_FOOT,
        FORWARD_STANCE: m.FORWARD_STANCE,
        BANK_LINE: m.BANK_LINE,
        RAIL_LINE: m.RAIL_LINE,
        RUN: m.RUN,
        TRAINING: m.TRAINING,
        RIDING: m.RIDING,
      }
    })
  const before = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  await button.tap()
  await panel.waitFor()
  await shot('twin')
  await page.locator('#equipment [value="Twin"]').focus()
  await page.keyboard.press('ArrowRight')
  expect((await summary()).includes('18 mm'), 'key did not turn the board')
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  expect((await button.textContent()).includes('Twin'), 'Escape saved a draft')
  await button.press('Enter')
  await panel.waitFor()
  expect((await summary()).includes('Centred'), 'did not reset')
  await tick('Right')
  await page.locator('#cancel-setup').tap()
  expect((await button.getAttribute('aria-label')).includes('Left'), 'Cancel changed feet')
  let i = 0
  for (const powder of [false, true])
    for (const forward of [false, true])
      for (const right of [false, true]) {
        const open = i % 3,
          line = [0, BANK_LINE, RAIL_LINE][open]
        await page.setViewportSize(i % 2 ? { width: 844, height: 390 } : { width: 390, height: 844 })
        await page.locator('#opening').selectOption({ index: open })
        await button.tap()
        await tick(powder ? 'Powder' : 'Twin')
        await tick(forward ? 'Forward' : 'Duck')
        await tick(right ? 'Right' : 'Left')
        if (powder && forward && right) await shot('powder')
        await page.locator('#use-setup').tap()
        await panel.waitFor({ state: 'hidden' })
        const fit = (powder ? POWDER_BOARD : 0) + (forward ? FORWARD_STANCE : 0) + (right ? RIGHT_FOOT : 0)
        const expected = fit + line + RUN + TRAINING + RIDING
        await page.locator('#go').tap()
        await riding()
        const sample = await page.evaluate(() => {
          const { renderer: r, game: g } = window.japow
          return {
            flags: window.log.at(-1),
            gl: r.gl.getError(),
            equipped: r.fitted,
            ready: g.uni.every(Number.isFinite),
          }
        })
        seen.push(sample)
        expect(
          sample.flags === expected && sample.gl === 0 && sample.ready,
          'wrong ride ' + i + ' ' + JSON.stringify(sample),
        )
        expect(sample.equipped === (fit & ~DIRECTIONAL_FLEX), 'wrong kit ' + i)
        await page.locator('#pause').tap()
        if (i === 7) {
          await page.locator('#retry').tap()
          await riding()
          expect((await page.evaluate(() => window.log.at(-1))) === expected, 'retry changed kit')
          await page.keyboard.press('p')
        }
        await page.locator('#leave').tap()
        await title()
        expect((await page.locator('#opening').inputValue()) === String(open), 'changed opening')
        expect((await button.textContent()).includes(powder ? 'Powder' : 'Twin'), 'forgot kit')
        i++
      }
  expect(before === (await page.evaluate(() => JSON.stringify({ ...localStorage }))), 'records changed')
  await writeFile('tools/shots/setup.json', JSON.stringify(seen))
  return { checked, problems }
}
