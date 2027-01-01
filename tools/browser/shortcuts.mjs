// Exercise single keys from the screen where each action appears. No clicks or mouse movement.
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
  const is = (selector) => page.evaluate((q) => document.activeElement?.matches(q), selector)
  const screen = (value) => wait('[data-screen=' + value + ']')
  const shot = async (id) => {
    await page.waitForTimeout(380)
    const { width, height } = page.viewportSize()
    const label = 'shortcuts-' + id + '-' + width + 'x' + height
    await page.screenshot({ path: 'tools/shots/' + label + '.png' })
    checked.push(label)
  }
  const views = async (id, small = false) => {
    if (id !== 'ask') await touch(false)
    const sizes = [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]
    if (small) sizes.unshift([320, 568], [568, 320], [844, 280])
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await shot(id)
    }
  }
  const title = async () => {
    await screen('title')
    await page.waitForFunction(() => window.japow && getComputedStyle(document.getElementById('title')).opacity === '1')
  }
  const use = async (key, selector) => {
    await press(key)
    await wait(selector)
  }
  const hints = async (hints) => {
    const keys = await page.evaluate(() =>
      [...document.querySelectorAll('[data-key]')]
        .filter((a) => !a.closest('[inert]') && a.getClientRects().length)
        .map((a) => a.getAttribute('aria-keyshortcuts')),
    )
    for (const k of hints.split(' ')) expect(keys.includes(k), 'missing shortcut ' + k)
    expect(new Set(keys).size === keys.length, 'duplicate shortcuts')
  }
  page.on('pageerror', (e) => problems.push(e.message))
  const cdp = await page.context().newCDPSession(page)
  const touch = (enabled) => cdp.send('Emulation.setTouchEmulationEnabled', { enabled })
  await touch(false)
  await page.goto('http://localhost:4173/')
  await title()
  await hints('P T A U Enter D R M F')
  await page.evaluate(() => {
    for (const prop of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey', 'isComposing', 'repeat']) {
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'r', [prop]: true }),
      )
    }
  })
  await views('start', true)
  await title()
  await use('t', '#board[open]')
  await use('2', '#tab-ever[aria-selected=true]')
  expect(await is('#tab-ever'), 'leaderboard shortcut focus')
  await use('3', '#tab-past[aria-selected=true]')
  expect(await is('#tab-past'), 'archive shortcut focus')
  await views('archive', true)
  await use('1', '#tab-today[aria-selected=true]')
  await views('board')
  for (const k of ['p', 'a', 'u', 'd', 'r']) await press(k)
  await wait('#board[open]')
  await press('Escape')
  await page.waitForSelector('#board', { state: 'detached' })
  expect(await is('#top'), 'back from leaderboard')
  await use('p', '#unranked')
  await title()
  await wait('#setup')
  await hints('Escape A U Enter E O')
  await views('practice', true)
  await use('e', '#equipment[open]')
  await press('p')
  await press('a')
  await wait('#equipment[open]')
  await views('equipment')
  await press('Escape')
  await page.waitForSelector('#equipment[open]', { state: 'detached' })
  await use('e', '#equipment[open]')
  await press('Tab')
  await press('ArrowRight')
  await press('u')
  await page.waitForSelector('#equipment[open]', { state: 'detached' })
  expect(await is('#setup'), 'back from board setup')
  await press('o')
  expect(await is('#opening'), 'opening key')
  await press('ArrowDown')
  expect(await page.locator('#opening').evaluate((e) => e.selectedIndex === 1), 'opening option')
  await press('Tab')
  await press('Escape')
  await wait('#real')
  await title()
  await use('a', '#about')
  await hints('Escape U R Enter')
  await views('about')
  await use('Escape', '#real')
  await title()
  await use('a', '#about')
  await use('r', '#resorts')
  await hints('Escape 1 2')
  await page.locator('#ride-rusutsu').scrollIntoViewIfNeeded()
  await views('resorts')
  await use('Escape', '#real')
  await title()
  await use('r', '#resorts')
  await use('2', '#first #drop')
  await screen('above')
  await hints('Escape Enter N')
  await views('first')
  await press('n')
  expect(await is('#nick'), 'nickname key')
  await page.keyboard.type('parstdn')
  expect((await page.inputValue('#nick')) === 'parstdn', 'nickname shortcuts')
  for (let i = 0; i < 7; i++) await press('Backspace')
  await press('Enter')
  await screen('above')
  await use('Escape', '#resorts')
  await use('1', '#first #drop')
  await screen('above')
  await press('Enter')
  await screen('riding')
  await press('o')
  await screen('above')
  await press('Escape')
  await screen('riding')
  await press('p')
  await screen('paused')
  await use('h', '#resorts')
  await use('Escape', '#real')
  await title()
  await use('p', '#setup')
  await title()
  await press('Enter')
  await screen('riding')
  await press('p')
  await screen('paused')
  await views('paused')
  await press('r')
  await screen('riding')
  await press('Escape')
  await screen('paused')
  await use('h', '#unranked')
  await title()
  await use('Escape', '#real')
  await title()
  await press('d')
  await screen('riding')
  await page.waitForFunction(() => window.japow.game.hud.clock > 3, {}, { timeout: 13000 })
  await page.keyboard.down('ArrowLeft')
  await screen('over')
  await page.keyboard.up('ArrowLeft')
  await page.waitForTimeout(730)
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
  await press('s')
  await page.waitForFunction(() => window.copied, null, { timeout: 1500 })
  await views('ending')
  await press('d')
  await screen('riding')
  await press('p')
  await screen('paused')
  await press('h')
  await title()
  await touch(true)
  await page.goto('http://localhost:4173/?edge=ask')
  await title()
  await press('Enter')
  await screen('riding')
  await page.waitForFunction(() => window.japow.game.hud.clock > 3, {}, { timeout: 13000 })
  await page.keyboard.down('ArrowLeft')
  await screen('over')
  await page.keyboard.up('ArrowLeft')
  await views('ask')
  await use('2', '#again')
  await press('Enter')
  await screen('riding')
  return { checked, problems }
}
