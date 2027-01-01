// Playwright snippet: puts runs on the leaderboard of a build served on port 4173, with the local database of
// `bun run db`. It rides the daily mountain, types a name with the game's own keys in it, saves it and finds it on the
// board again after a reload. Then it lies about a score, and rides with the server out of reach.
async (page) => {
  const out = { problems: [], seen: {} }
  const expect = (ok, what) => ok || out.problems.push(what)
  const p = await page.context().newPage()
  let quiet = false
  p.on('pageerror', (e) => out.problems.push('pageerror ' + e.message))
  p.on('console', (m) => m.type() === 'error' && !quiet && out.problems.push('error ' + m.text()))
  const text = (id) => p.locator(id).innerText()
  const shot = (name) => p.screenshot({ path: `tools/shots/board-${name}.png` })
  const screen = () => p.evaluate(() => document.getElementById('app').dataset.screen)
  const open = async () => {
    await p.goto('http://127.0.0.1:4173/')
    await p.waitForSelector('[data-screen=title]')
    await p.waitForTimeout(1200)
  }
  /** Ride to `m` metres on the safe line, then wash out. */
  const run = async (button, m) => {
    await p.evaluate((m) => {
      const { input, game } = window.japow
      input.take = () => {
        const h = game.hud
        const s = Math.max(-0.6, Math.min(0.6, game.aim(h.speed * 0.75, false) * 2.6))
        return { steer: h.metres > m ? 1 : h.skid > 0 ? 0 : h.wear > 0.8 ? s / 2 : s, hold: 0, flags: 0 }
      }
    }, m)
    await p.locator(button).click()
    await p.waitForSelector('#ending', { state: 'detached', timeout: 5000 }).catch(() => {})
    await p.waitForSelector('#ending', { timeout: 60000 })
    await p.waitForTimeout(600)
    return Number((await text('#final')).replace(/\D/g, ''))
  }
  const rows = async () => (await p.locator('#best-runs li').allInnerTexts()).map((r) => r.replace(/\s+/g, ' '))

  try {
    await p.setViewportSize({ width: 390, height: 844 })
    await open()
    await p.evaluate(() => localStorage.clear())
    await p.locator('#top').click()
    await p.waitForSelector('#board')
    await p.waitForTimeout(700)
    await shot('before')
    await p.keyboard.press('Enter')
    await p.waitForTimeout(300)
    expect((await screen()) === 'title', 'Enter on the board started a run')
    expect(!(await p.locator('#board').count()), 'Enter on Back did not close the board')

    // The name has every key that steers, jumps and pauses.
    const name = `wasd p${Math.floor(Math.random() * 1e5)}`.slice(0, 12)
    const score = await run('#daily', 60 + Math.random() * 60)
    out.seen.place = await text('#standing')
    expect(/^\d+\w\w today/.test(out.seen.place), 'the run did not place today')
    await shot('asking')
    await p.locator('#view').click({ position: { x: 200, y: 600 } })
    await p.keyboard.press('Enter')
    await p.waitForTimeout(400)
    expect((await screen()) === 'over', 'a stray tap threw the name away')
    for(let i=0;i<16 && !(await p.locator('#nick:focus').count());i++) await p.keyboard.press('Tab')
    expect(await p.locator('#nick:focus').count()===1,'cannot reach nickname by keyboard')
    await p.keyboard.type('x')
    await p.keyboard.press('Enter')
    await p.waitForTimeout(200)
    out.seen.short = await text('#sign output')
    await p.keyboard.press('Backspace')
    await p.keyboard.type(name)
    expect((await p.locator('#nick').inputValue()) === name, 'the game took some of the letters')
    await p.keyboard.press('Enter')
    await p.waitForSelector('#board', { timeout: 20000 })
    await p.waitForTimeout(700)
    await shot('saved')
    out.seen.mine = (await p.locator('#best-runs [data-mine]').innerText()).replace(/\s+/g, ' ')
    expect(out.seen.mine.includes(name) && out.seen.mine.includes(score.toLocaleString('en')), 'the row is wrong')
    expect(/desktop/.test(out.seen.mine), 'keys did not count as a desktop')
    await p.keyboard.press('Escape')
    await p.waitForTimeout(200)
    expect(!(await p.locator('#sign').count()), 'it asked for the name twice')
    expect(await p.locator('#top:focus').count()===1,'cannot return to the board after saving')

    await open()
    await p.locator('#top').click()
    await p.waitForSelector('#best-runs')
    out.seen.today = await rows()
    expect(out.seen.today.some((r) => r.includes(name)), 'the name was gone after a reload')
    await p.locator('#tab-ever').click()
    out.seen.ever = await rows()
    expect(out.seen.ever.some((r) => r.includes(name)), 'the daily run is not on the season list')
    await p.keyboard.press('3')
    await p.waitForFunction(() => {
      const box = document.querySelector('#past-scores')
      return box && !box.innerText.includes('Fetching')
    })
    const past = await text('#past-scores')
    expect(!past.includes(name) && !past.includes('out of reach'), 'could not read a separate past season')
    await p.keyboard.press('2')
    expect((await rows()).some((r) => r.includes(name)), 'the archive replaced this season')
    await p.locator('#close').click()

    // A page that lies about its score gets the score of its moves.
    await p.evaluate(() => {
      const { game } = window.japow,
        hud = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(game), 'hud').get
      Object.defineProperty(game, 'hud', {
        configurable: true,
        get() {
          const h = hud.call(this)
          return h.mode === 2 ? { ...h, score: h.score + 500000 } : h
        },
      })
    })
    out.seen.lie = await run('#go', 80)
    await p.waitForTimeout(2500)
    await p.locator('#nick').fill('Liar')
    await p.locator('#save').click()
    await p.waitForSelector('#board', { timeout: 20000 })
    await p.waitForTimeout(500)
    out.seen.liar = (await p.locator('#best-runs [data-mine]').innerText().catch(() => 'not on the board')).replace(/\s+/g, ' ')
    expect(!/50\d,\d{3}/.test(out.seen.liar), 'a made-up score got on')

    // Out of reach of the server, the game plays on.
    quiet = true
    await p.route('**/_serverFn/**', (r) => r.abort())
    await open()
    await run('#go', 40)
    expect(!(await p.locator('#sign').count()), 'it asked for a name with no server')
    await p.locator('#top').click()
    await p.waitForTimeout(500)
    out.seen.lost = await text('#board')
    expect(/out of reach/.test(out.seen.lost), 'the board did not say it was out of reach')
    await shot('lost')
    await p.locator('#close').click()
    await p.locator('#again').click()
    await p.waitForTimeout(600)
    expect((await screen()) === 'riding', 'the game did not go on without the server')
  } catch (e) {
    out.problems.push('stopped: ' + String(e).slice(0, 300))
    await shot('stopped').catch(() => {})
  } finally {
    await p.close()
  }
  return out
}
