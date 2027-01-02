// Reach each screen through the same links, buttons and names as a
// player. Use only the keyboard, including in the real map and dialogs.
async (page) => {
  const { mkdir } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = []
  const expect = (ok, where) => {
    if (!ok) problems.push(where)
  }
  const press = (key) => page.keyboard.press(key)
  const wait = (selector) => page.waitForSelector(selector, { timeout: 15000 })
  const focused = () =>
    page.evaluate(
      () =>
        document.activeElement?.id || document.activeElement?.getAttribute('name') || document.activeElement?.tagName,
    )
  const is = (selector) => page.evaluate((q) => document.activeElement?.matches(q), selector)
  const go = async (q, back = false) => {
    const seen = []
    for (let i = 0; i < 32; i++) {
      if (await is(q)) return
      await press(back ? 'Shift+Tab' : 'Tab')
      seen.push(await focused())
    }
    throw Error('Cannot reach ' + q + ' from ' + seen.slice(0, 12).join(','))
  }
  const screen = (value) => wait('[data-screen=' + value + ']')
  const active = async (q, key = 'Enter') => {
    await go(q)
    await press(key)
  }
  const shot = async (id) => {
    await page.waitForTimeout(380)
    const { width, height } = page.viewportSize()
    const label = 'keys-' + id + '-' + width + 'x' + height
    await page.screenshot({ path: 'tools/shots/' + label + '.png' })
    checked.push(label)
  }
  const sizes = [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]
  const all = async (id) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => document.activeElement?.scrollIntoView({ block: 'nearest' }))
      await shot(id)
    }
  }
  const mapViews = async (label) => {
    for (const [width, height] of [[320, 568], [568, 320], [390, 699], [844, 280], ...sizes]) {
      await page.setViewportSize({ width, height })
      await shot(label)
      const hits = await page.evaluate(() => {
        const choice = document.querySelector('#places').getBoundingClientRect()
        const clashes = []
        if (choice.left < 8 || choice.top < 8 || choice.right > innerWidth - 8 || choice.bottom > innerHeight - 8)
          clashes.push('outline')
        for (const e of document.querySelectorAll('#back,#first h1,#nick,#drop,#names>div')) {
          if (!e.offsetWidth || (!e.textContent && !e.id) || !Number(getComputedStyle(e).opacity)) continue
          const box = e.getBoundingClientRect()
          if (
            choice.left - 10 < box.right &&
            choice.right + 10 > box.left &&
            choice.top - 10 < box.bottom &&
            choice.bottom + 10 > box.top
          )
            clashes.push(e.id || 'map label')
        }
        return clashes
      })
      for (const hit of hits) expect(false, [label, width, height, hit].join(' '))
    }
  }
  const title = async () => {
    await screen('title')
    await page.waitForFunction(() => window.japow && getComputedStyle(document.getElementById('title')).opacity === '1')
  }
  const open = async (path) => {
    await page.goto('http://localhost:4173/' + path)
    await title()
  }
  const fullscreen = () => page.evaluate(() => !!document.fullscreenElement)
  const dial = async (sel) => {
    await wait(sel)
    expect(await page.evaluate((q) => document.activeElement?.closest(q) !== null, sel), 'focus on ' + sel)
  }
  const inventory = async (q, items) => {
    const missing = new Set(items.split(' '))
    for (let i = 0; i < 22; i++) {
      await press('Tab')
      const a = await page.evaluate((q) => {
        const target = document.activeElement,
          s = getComputedStyle(target),
          r = target.getBoundingClientRect()
        return {
          id: target.id,
          valid: !!target.closest(q),
          show:
            s.visibility === 'visible' &&
            Number(s.opacity) > 0 &&
            s.outlineStyle !== 'none' &&
            r.width >= 1 &&
            r.height >= 1 &&
            r.left >= 0 &&
            r.right <= innerWidth + 0.5 &&
            r.top >= 0 &&
            r.bottom <= innerHeight + 0.5,
        }
      }, q)
      if (!a.id) continue
      expect(a.valid && a.show, q + ' cannot see focus on ' + a.id)
      missing.delete(a.id)
      if (!missing.size) return
    }
    expect(false, 'Tab missed ' + [...missing].join(', '))
  }
  page.on('pageerror', (e) => problems.push(e.message))
  const cdp = await page.context().newCDPSession(page)
  const touch = (enabled) => cdp.send('Emulation.setTouchEmulationEnabled', { enabled })
  await touch(false)
  const sound = () => page.getAttribute('#sound', 'aria-pressed')
  await open('')
  await inventory('#app', 'top about-link updates-link practice-link go daily real full sound')
  await go('#go')
  await all('title')
  await active('#top')
  await dial('#board')
  expect(await page.evaluate(() => document.querySelector('#board').matches(':modal')), 'board is not modal')
  const before = await sound()
  await press('m')
  await press('f')
  expect((await sound()) === before && !(await fullscreen()), 'key behind board')
  await go('#tab-today')
  await press('ArrowRight')
  expect(await is('#tab-ever[aria-selected="true"]'), 'right tab')
  await press('Home')
  expect(await is('#tab-today[aria-selected="true"]'), 'first tab')
  await press('End')
  expect(await is('#tab-fox[aria-selected="true"]'), 'last tab')
  await press('ArrowRight')
  expect(await is('#tab-today[aria-selected="true"]'), 'wrap to today')
  await press('ArrowLeft')
  expect(await is('#tab-fox[aria-selected="true"]'), 'wrap to the Daily fox run')
  await press('ArrowLeft')
  expect(await is('#tab-past[aria-selected="true"]'), 'archive')
  await press('ArrowLeft')
  expect(await is('#tab-ever[aria-selected="true"]'), 'back to current season')
  await press('ArrowLeft')
  expect(await is('#tab-today[aria-selected="true"]'), 'left tab')
  await all('board')
  await press('Escape')
  await page.waitForSelector('#board', { state: 'detached' })
  expect(await is('#top'), 'board focus not returned')
  await active('#top')
  await dial('#board')
  await active('#close', 'Space')
  await page.waitForSelector('#board', { state: 'detached' })
  await active('#sound', 'Space')
  expect((await sound()) !== before, 'sound button')
  await press('m')
  expect((await sound()) === before, 'sound key')
  await go('#full')
  await press('Enter')
  await page.waitForFunction(() => document.fullscreenElement !== null, null, { timeout: 2500 })
  await press('f')
  await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 2500 })
  await active('#about-link')
  await wait('#about')
  await go('#play')
  await shot('about')
  await press('Enter')
  await title()
  await active('#practice-link')
  await title()
  await wait('#setup')
  await go('#opening')
  await press('End')
  await page.waitForFunction(() => document.querySelector('#opening').value === '2')
  await press('Home')
  await page.waitForFunction(() => document.querySelector('#opening').value === '0')
  await press('ArrowDown')
  expect((await page.inputValue('#opening')) === '1', 'Side bank by arrow')
  await press('ArrowUp')
  expect((await page.inputValue('#opening')) === '0', 'Full mountain by arrow')
  await active('#setup')
  await dial('#equipment')
  await press('Escape')
  await page.waitForSelector('#equipment', { state: 'hidden' })
  expect(await is('#setup'), 'cancel setup focus')
  await active('#setup')
  await dial('#equipment')
  for (const name of ['powder', 'right', 'forward']) {
    await go('input[name="' + name + '"]')
    await press('ArrowRight')
    expect(await is('input[name="' + name + '"]:checked'), 'setup ' + name)
  }
  expect(
    (await page.locator('#equipment input:checked').evaluateAll((a) => a.map((e) => e.value).join(','))) ===
      'Powder,Right,Forward',
    'wrong draft',
  )
  await all('setup')
  await active('#use-setup', 'Space')
  await page.waitForFunction(() =>
    document.querySelector('#setup').getAttribute('aria-label')?.includes('Powder, Right foot first, Forward'),
  )
  await page.waitForTimeout(600)
  await active('#go', 'Space')
  await screen('riding')
  await press('p')
  await screen('paused')
  await inventory('#app', 'retry resume leave sound')
  await go('#retry')
  await all('pause')
  await press('Enter')
  await screen('riding')
  await press('Escape')
  await screen('paused')
  await active('#resume', 'Space')
  await screen('riding')
  await press('p')
  await screen('paused')
  await press('h')
  await title()
  await active('#practice-link')
  await title()
  await wait('#daily')
  // Observe the frames produced by real key presses. No simulated buttons.
  const collect = () =>
    page.evaluate(async () => {
      const { game } = window.japow
      const { M } = await import('/src/engine/module.ts')
      window.moves = []
      const original = game.frame.bind(game)
      game.frame = (...args) => {
        original(...args)
        if (document.getElementById('app').dataset.screen !== 'riding') return
        const [, steer, hold, flags] = args,
          p = game.motion()
        window.moves.push({
          steer,
          hold,
          flags,
          air: game.hud.air,
          centre: p[M.centre],
          spin: p[M.spin_rate],
          brake: p[M.brake],
        })
      }
    })
  await collect()
  await active('#daily')
  await screen('riding')
  await page.waitForFunction(() => window.moves.length >= 12)
  await press('Alt+j')
  await page.waitForFunction(() => window.moves.length >= 15)
  expect(await page.evaluate(() => !window.moves.some((m) => m.flags === 9)), 'Alt started a spin')
  await press('j')
  await page.waitForFunction(() => window.moves.some((m) => m.air > 0 && m.spin < -1), null, { timeout: 3500 })
  expect(await page.evaluate(() => window.moves.filter((m) => m.flags === 9).length === 1), 'daily spin')
  await press('p')
  await screen('paused')
  expect((await page.innerText('#guide')).includes('J, L'), 'key guide')
  await go('#resume')
  await press('i')
  await page.keyboard.down('ArrowLeft')
  await press('Enter')
  await screen('riding')
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(100)
  expect(await page.evaluate(() => window.moves.slice(-4).every((m) => m.steer === 0 && !m.flags)), 'menu keys leaked')
  await page.keyboard.down('ArrowRight')
  await screen('over')
  await page.keyboard.up('ArrowRight')
  await page.waitForTimeout(730)
  await inventory('#app', 'share other again leave top')
  await page.evaluate(() => {
    // Test the share action without opening a native sheet or writing to the system clipboard.
    Object.defineProperty(navigator, 'share', {
      value: async ({ text }) => {
        window.copied = !!text
      },
      configurable: true,
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.copied = !!text
        },
      },
      configurable: true,
    })
  })
  await active('#share', 'Space')
  await page.waitForFunction(() => window.copied, null, { timeout: 1500 })
  await go('#again')
  await all('over')
  await active('#other')
  await screen('riding')
  await page.evaluate(() => {
    window.moves = []
  })
  await page.waitForFunction(() => window.moves.length > 6)
  await page.keyboard.down('ArrowDown')
  await page.waitForFunction(() => window.moves.some((m) => m.centre < -0.18), null, { timeout: 2400 })
  await page.keyboard.up('ArrowDown')
  await page.keyboard.down('b')
  await page.waitForFunction(() => window.moves.some((m) => m.brake > 0), null, { timeout: 2400 })
  await page.keyboard.up('b')
  await press('p')
  await screen('paused')
  await active('#leave')
  await title()
  await active('#real')
  await wait('#ride-rusutsu')
  await go('#ride-grand-hirafu')
  await all('resorts')
  await press('Enter')
  await screen('above')
  await press('Shift+Tab')
  await wait('#names [data-on]')
  expect((await page.textContent('#names [data-on]')) === 'King No.4 Single', 'shortcut to King No.4')
  expect(await is('#places'), 'missing keyboard choice')
  await mapViews('choice')
  await press('Home')
  const choice = () => page.textContent('#names [data-on]')
  const first = await choice()
  await press('ArrowDown')
  expect((await choice()) !== first, 'next name')
  await press('ArrowUp')
  expect((await choice()) === first, 'previous name')
  await press('End')
  expect((await choice()) === 'King No.4 Single', 'last name')
  await press('Enter')
  await screen('riding')
  await page.waitForSelector('#skip', { timeout: 35000 })
  await go('#skip')
  await shot('chair')
  await press('Enter')
  await page.waitForFunction(() => window.japow.game.hud.chair < 0)
  await go('#map')
  await press('Space')
  expect((await page.locator('#app').getAttribute('data-screen')) === 'riding', 'map key')
  await active('#above')
  await screen('above')
  await go('#places')
  await mapViews('return')
  await go('#back')
  await press('Space')
  await screen('riding')
  await press('o')
  await screen('above')
  await press('ArrowRight')
  await press('=')
  await press('-')
  await press('w')
  await shot('ring')
  await press('Enter')
  await screen('riding')
  await press('p')
  await screen('paused')
  await active('#leave')
  await wait('#ride-rusutsu')
  await active('#ride-rusutsu')
  await screen('above')
  await go('#nick')
  const heard = await sound()
  // Type movement keys and shortcuts without sending a name.
  await page.keyboard.type('Wasd mo p')
  await press('ArrowLeft')
  expect((await sound()) === heard, 'typing changed sound')
  expect((await page.inputValue('#nick')) === 'Wasd mo p', 'name field')
  expect(!(await page.locator('#names [data-on]').count()), 'typing chose a run')
  await press('End')
  for (let i = 0; i < 9; i++) await press('Backspace')
  await press('Enter')
  await screen('above')
  await active('#drop')
  await screen('riding')
  await press('p')
  await screen('paused')
  await press('h')
  await wait('#ride-rusutsu')
  await active('#back')
  await title()
  // A keyboard also works on a touch device. Do not lose the
  // question after a fall when the user tries to pick an answer.
  await touch(true)
  await open('?edge=ask')
  await press('Space')
  await screen('riding')
  await press('p')
  await screen('paused')
  expect((await page.innerText('#guide')).includes('I, K'), 'keyboard on a touch screen')
  await go('#resume')
  await press('Space')
  await screen('riding')
  await page.waitForFunction(() => window.japow.game.hud.clock > 3, {}, { timeout: 13000 })
  await page.keyboard.down('ArrowLeft')
  await screen('over')
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(650)
  await press('Enter')
  await press('Space')
  expect((await page.locator('#fell [data-said]').count()) > 0, 'skipped question')
  await go('[data-said]')
  await shot('answer')
  await press('Space')
  await wait('#again')
  await active('#again')
  await screen('riding')
  await press('p')
  await screen('paused')
  await press('h')
  await title()
  await touch(false)
  for (const path of ['?old', '?edge', '?edge=course', '?edge=run']) {
    await open(path)
    await collect()
    await active('#go')
    await screen('riding')
    await page.waitForFunction(() => window.moves.length >= 12)
    await press('l')
    await page.waitForFunction(() => window.moves.some((m) => m.air > 0 && m.spin > 1), null, { timeout: 3500 })
    expect(await page.evaluate(() => window.moves.some((m) => m.flags === 17)), path + ' missed spin')
    await press('Escape')
    await screen('paused')
    await active('#leave')
    await title()
    await shot(path.slice(1).replace('=', '-'))
  }
  // A browser with no Fullscreen API explains how to open the game
  // from its icon. Verify that dialog with a keyboard too.
  await cdp.send('Network.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
  })
  await open('')
  await active('#full')
  await dial('#from-icon')
  const muted = await sound()
  await press('m')
  expect((await sound()) === muted, 'sound behind Full screen')
  await all('icon')
  await press('Escape')
  await page.waitForSelector('#from-icon', { state: 'detached' })
  expect(await is('#full'), 'full screen focus not returned')
  await active('#full')
  await dial('#from-icon')
  await press('Enter')
  await page.waitForSelector('#from-icon', { state: 'detached' })
  expect(await is('#full'), 'full screen Back focus not returned')
  return { checked, problems }
}
