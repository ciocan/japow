// Take every suggestion, including the ones that load another map. Reload both maps to read the ghosts from disk.
async (page) => {
  const checked = [], problems = []
  const base = 'http://localhost:4173'
  const check = (ok, message) => {
    if (!ok) throw Error(message)
  }
  const screen = (value) => page.waitForFunction(
    (v) => document.getElementById('app')?.dataset.screen === v, value, { timeout: 60000 })
  const shot = async (label) => {
    await page.screenshot({path: 'foxtour-' + label + '.png'})
    checked.push(label)
  }
  page.on('pageerror', e => problems.push(e.message))
  page.on('response', r => {
    const url = new URL(r.url())
    if (url.origin === base && r.status() >= 400) problems.push('Failed local request')
    if (url.pathname.startsWith('/resorts/checks/') || url.searchParams.has('line'))
      problems.push('The page requested a check file or sent a line')
  })
  const ride = async () => {
    await screen('riding')
    await page.waitForFunction(() => getComputedStyle(document.getElementById('white')).opacity === '0')
    await page.waitForFunction(() => document.getElementById('fox-flock')?.dataset.course)
    return page.evaluate(() => {
      const row = document.getElementById('fox-flock').dataset
      return { resort: location.pathname, id: row.course, day: row.day, ready: window.japow.game.way.on }
    })
  }
  const finish = () => page.evaluate(() => {
    const { game, input, renderer, step } = window.japow
    input.take = () => {
      const h = game.hud, f = game.way.fox
      const angle = Math.atan2(f.x - h.x, h.z - f.z) - h.dir
      const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
      return { steer: Math.max(-1, Math.min(1, turn * 2.2)), hold: 0, flags: 0 }
    }
    for (let i = 0; i < 60 * 360 && game.way.on && !game.way.home; i++) step(1 / 60)
    if (!game.way.home || game.hud.score <= 0) throw Error('Missed the finish')
    for (let i = 0; i < 620; i++) step(1 / 60)
    renderer.draw(game, 1 / 60)
  })

  await page.setViewportSize({width: 390, height: 844})
  await page.goto(base + '/')
  await screen('title')
  await page.locator('#fox-go').tap()
  let now = await ride(), changes = 0
  const tried = new Set()
  for (let i = 0; i < 32; i++) {
    check(!tried.has(now.id) && now.ready && !now.day, 'Repeated a line or started a different mode')
    tried.add(now.id)
    await finish()
    await screen('count')
    await page.waitForFunction(() => getComputedStyle(document.getElementById('fox-home')).opacity === '1')
    const next = await page.locator('#again span').first().innerText()
    if ([1, 15, 31].includes(i)) await shot('after-' + (i + 1))
    const previous = now
    if (next.includes('Grand Hirafu') || next.includes('Rusutsu')) {
      await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}), page.locator('#again').tap()])
    } else await page.keyboard.press('Enter')
    now = await ride()
    if (i < 31 && now.resort !== previous.resort) changes++
    if (i === 0) check(changes === 1, 'Show both mountains on the first two runs')
    const title = await page.locator('.fox-arrival').textContent()
    check(title.trim() === next.split(' · ')[0], 'The new line does not match the suggestion')
  }
  check(changes > 0 && changes < 24, 'A full tour loaded ' + changes + ' more maps')
  console.log(tried.size + ' lines finished, ' + changes + ' changes of resort')
  for (const [resort, count, woods] of [['rusutsu', 17, 11], ['hirafu', 15, 9]]) {
    await page.goto(base + '/' + resort + '?fox')
    await screen('above')
    await page.waitForSelector('#fox-lines')
    const list = page.locator('#fox-lines label')
    const marked = await page.locator('#fox-lines [aria-label="Finished"]').count()
    const cards = await list.allTextContents()
    check(cards.filter(t => /(2[0-9]|30)% in trees/.test(t)).length === woods, 'Missing the share of a line in the trees')
    check(marked === count && cards.length === count && cards.every(t => t.includes('Best ')), 'Missing finishes or bests')
    const progress = await page.locator('#fox-panel').innerText()
    check(progress.includes('32 of 32') && progress.includes(count + '/' + count), 'Wrong count on this map')
    for (let j = count - 1; j >= 0; j--) {
      await list.nth(j).click()
      await page.waitForFunction(k => document.querySelectorAll('#fox-lines input')[k].checked, j)
      check(await page.locator('#fox-race').isVisible(), 'A finished line is missing its ghost')
    }
    await page.waitForTimeout(1400)
    await shot(resort + '-all')
    await page.keyboard.press('g')
    await ride()
    check(await page.evaluate(() => window.japow.renderer.ghost.on), 'Ghost did not start')
    await shot(resort + '-ghost')
  }
  return { checked, problems }
}
