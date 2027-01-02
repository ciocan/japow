// Six separate profiles on the local server. Run with bun dev and the Rust server on its usual port.
async (page) => {
  const origin = 'http://localhost:' + (globalThis.JAPOW_PORT ?? 4173)
  const client = await fetch(origin + '/@vite/client')
  if (!client.ok || !client.headers.get('content-type')?.includes('javascript'))
    throw Error('Use bun dev for this test.')
  const checked = [],
    problems = [],
    pages = [page]
  const check = (v, why) => {
    if (!v) throw Error(why)
  }
  const browser = page.context().browser()
  const sizes = [
    [390, 844],
    [844, 390],
    [1440, 900],
    [320, 568],
    [375, 667],
    [568, 320],
  ]
  const shot = async (p, tag) => {
    await p.evaluate(() => document.fonts.ready)
    await p.screenshot({ path: 'friends-' + tag + '.png' })
    checked.push(tag)
  }
  const layout = async (p, tag) => {
    await p.waitForFunction(() => document.querySelector('.group-sheet'))
    const fits = await p.evaluate(async () => {
      await document.fonts.ready
      const layer = document.querySelector('.group-layer')
      const box = document.querySelector('.group-sheet').getBoundingClientRect()
      const controls = Array.from(layer.querySelectorAll('button, a, select, input'))
      return (
        controls.every((c) => {
          const r = c.getBoundingClientRect()
          return r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
        }) &&
        layer.scrollHeight <= layer.clientHeight + 1 &&
        layer.scrollWidth <= layer.clientWidth + 1 &&
        box.left >= 0 &&
        box.right <= innerWidth + 1 &&
        box.bottom <= innerHeight + 1
      )
    })
    if (!fits) problems.push('Overflow in ' + tag)
    await shot(p, tag)
  }
  const fullGroup = async (riders, stage) => {
    await Promise.all(riders.map((p, i) => layout(p, stage + '-' + sizes[i][0])))
    // The host has a picker instead of the name of the line.
    const host = riders[0]
    await host.setViewportSize({ width: 320, height: 568 })
    await layout(host, stage + '-host-320')
    await host.setViewportSize({ width: sizes[0][0], height: sizes[0][1] })
  }
  const arrange = async (p, i) => {
    const [width, height] = sizes[i % sizes.length]
    await p.setViewportSize({ width, height })
    await p.addInitScript(() => {
      localStorage.setItem('japow-stats', 'off')
      localStorage.setItem('japow-jacket', '0')
    })
    p.on('pageerror', () => problems.push('Page error on ' + i))
    p.on('console', (m) => {
      if (m.type() === 'error') problems.push('Console error on ' + i)
    })
    p.on('request', (r) => {
      const u = new URL(r.url())
      // The title reads its own leaderboard. Inside the group, no page may submit or request a score.
      if (new URL(p.url()).pathname === '/friends' && u.pathname.includes('/_serverFn/'))
        problems.push('Request for public scores')
      if (link && (u.pathname + u.search).includes(new URL(link).hash.slice(1)))
        problems.push('Invitation left the socket')
    })
    p.on('websocket', (s) => {
      const u = new URL(s.url())
      if (u.pathname.startsWith('/ws/') && s.url() !== 'ws://localhost:' + (globalThis.JAPOW_PORT ?? 4173) + '/ws/fox')
        problems.push('Unexpected socket')
    })
    p.setDefaultTimeout(45000)
  }
  const guests = ['Kai', 'Haru', 'Nao', 'Ren', 'Aoi', 'Sora', 'Mai']
  let link = ''
  const guest = async (i) => {
    const p = await browser.newPage({ hasTouch: i % 3 === 0, serviceWorkers: 'block' })
    pages.push(p)
    await arrange(p, i)
    await p.goto(link)
    await p.waitForSelector('#group-join')
    if (i === 1) {
      await layout(p, 'join')
      // This tab has been open since before a change to the turns. Reloading gets the new draw.
      await p.evaluate(() => {
        window.__FOX_BUILD__ = window.__FOX_BUILD__ === '111111111111' ? '222222222222' : '111111111111'
      })
      await p.keyboard.press('Enter')
      await p.waitForSelector('#group-reload')
      await count(page, 1)
      await layout(p, 'reload')
      await p.keyboard.press('Enter')
      await p.waitForSelector('#group-join')
      check(p.url() === link, 'Reload lost the invitation')
    }
    await p.fill('#group-name', guests[i])
    await p.keyboard.press('Enter')
    return p
  }
  // A press near the top must stay on the button until release.
  const pressTop = async (p, selector) => {
    const button = p.locator(selector)
    const box = await button.boundingBox()
    const x = box.x + box.width / 2
    const y = box.y + 1
    await p.mouse.move(x, y)
    await p.mouse.down()
    const hit = await button.evaluate(async (b, [x, y]) => {
      await Promise.all(b.getAnimations().map((a) => a.finished))
      return b.contains(document.elementFromPoint(x, y))
    }, [x, y])
    await p.mouse.up()
    check(hit, 'Missed the top of ' + selector)
  }
  const loaded = (p) => p.waitForSelector('#group-ready:enabled')
  const count = (p, n) => p.waitForFunction((n) => document.querySelectorAll('#group-riders li').length === n, n)
  const riding = (p) => p.waitForSelector('#app[data-screen=riding]', { timeout: 30000 })
  const first = (p) =>
    p.evaluate(() => {
      const { game, together, renderer } = window.japow
      const l = document.getElementById('fox-flock').dataset
      if (!together?.live.on || !game.way.on || !game.uni.every(Number.isFinite) || renderer.gl.getError()) return null
      return {
        course: l.course,
        path: l.path,
        jumps: game.foxJumps.join(),
        distance: game.way.long,
        x: game.hud.x,
        z: game.hud.z,
      }
    })
  const line = async (players, id) => {
    const choices = await Promise.all(players.map(first))
    const a = choices[0]
    check(a && a.course === id && a.jumps.split(',').length === 5, 'Wrong start for ' + id)
    check(
      choices.every((c) => JSON.stringify(c) === JSON.stringify(a)),
      'Different turns or jumps on ' + id,
    )
    return JSON.stringify(a)
  }
  const run = async (players, round) => {
    const host = players[0]
    for (const p of players.slice(1)) await p.keyboard.press('Enter')
    await host.click('#group-ready')
    await host.waitForSelector('#group-start:enabled')
    if (round === 'six') await fullGroup(players, 'wait')
    await host.click('#group-start')
    await Promise.all(players.map((p) => p.waitForSelector('#group-count')))
    if (round === 'six') await shot(host, 'count')
    await Promise.all(players.map(riding))
    await Promise.all(
      players.map((p) =>
        p.waitForFunction(
          (n) => {
            const others = window.japow?.together?.others.all
            return (
              others && others.size === n && [...others.values()].every((o) => o.here && o.parts.every(Number.isFinite))
            )
          },
          players.length - 1,
          { timeout: 15000 },
        ),
      ),
    )
    // The first two boards can still overlap when the first positions arrive.
    // Wait for an actual picture with a visible friend.
    await Promise.any(
      players.map((p) =>
        p.waitForFunction(() => window.japow.renderer.crowd.drawn.some((d) => d.seen), null, { timeout: 15000 }),
      ),
    )
    const views = await Promise.all(
      players.map((p) =>
        p.evaluate(() => {
          const { renderer, together } = window.japow
          const colours = [...together.others.all.values()].map((o) => o.colour)
          return [new Set(colours).size, renderer.gl.getError()]
        }),
      ),
    )
    check(
      views.every(([colours, gl]) => colours === players.length - 1 && gl === 0),
      'Missing jacket or bad picture',
    )
    if (round === 'six') await Promise.all(players.slice(0, 3).map((p, i) => shot(p, 'ride-' + sizes[i][0])))
  }
  // Finishing a restore should use the existing group socket. The run must not restart.
  const reset = async (p) => {
    const restored = await p.evaluate(async () => {
      const { renderer, game, together } = window.japow
      const { canvas, gl } = renderer
      const device = gl.getExtension('WEBGL_lose_context')
      if (!device) throw Error('Cannot simulate a graphics reset')
      const lost = new Promise((done) => canvas.addEventListener('webglcontextlost', done, { once: true }))
      device.loseContext()
      await lost
      const { clock, score } = game.hud
      await new Promise((resolve) => setTimeout(resolve, 200))
      const back = new Promise((done) => canvas.addEventListener('webglcontextrestored', done, { once: true }))
      device.restoreContext()
      await back
      const current = window.japow.together
      return (
        current.live === together.live &&
        current.others === renderer.crowd.others &&
        current.live.on &&
        !gl.isContextLost() &&
        !gl.getError() &&
        game.way.on &&
        game.hud.clock === clock &&
        game.hud.score === score
      )
    })
    check(restored, 'Restoring the picture lost the group or the ride')
  }
  // Put the second rider between the board and the camera, then just to one side.
  const sight = async (p) =>
    p.evaluate(() => {
      const { game, together, renderer, U } = window.japow
      const f = game.uni,
        h = game.hud
      const [friend] = together.others.all.values()
      const previous = friend.at.slice()
      const x = f[U.org] + f[U.eye],
        y = f[U.org + 1] + f[U.eye + 1],
        z = f[U.org + 2] + f[U.eye + 2]
      const dx = h.x - x,
        dz = h.z - z
      const set = (side) => {
        const s = side / Math.hypot(dx, dz)
        friend.at[0] = x + 0.73 * dx - dz * s
        friend.at[1] = y + 0.73 * (h.y + 0.85 - y) - 0.86
        friend.at[2] = z + 0.73 * dz + dx * s
        friend.moved()
        together.clearView(h)
        renderer.draw(game, 0)
      }
      try {
        set(0)
        if (friend.opacity !== 0 || renderer.crowd.drawn.length !== 0) return false
        set(0.85)
        return friend.opacity > 0 && friend.opacity < 1 && renderer.crowd.blend && renderer.gl.getError() === 0
      } finally {
        friend.at.splice(0, 3, ...previous)
        friend.moved()
        together.clearView(h)
      }
    })
  // Step the actual game along the fox's turns. Each page reports only its own finish.
  const finish = (p) =>
    p.evaluate(() => {
      const { game, input, step } = window.japow
      input.take = () => {
        const h = game.hud,
          f = game.way.fox
        const angle = Math.atan2(f.x - h.x, h.z - f.z) - h.dir
        const turn = Math.atan2(Math.sin(angle), Math.cos(angle))
        return { steer: Math.max(-1, Math.min(1, turn * 2.2)), hold: 0, flags: 0 }
      }
      for (let i = 0; i < 60 * 360 && game.way.on && !game.way.home; i++) step(1 / 60)
      if (!game.way.home) throw Error('Did not finish')
      return game.hud.score
    })
  const exit = async (p) => {
    await p.click('#group-leave')
    await p.waitForSelector('#group-create')
  }
  try {
    await arrange(page, 0)
    await page.goto(origin + '/')
    await page.waitForSelector('#app[data-screen=title]')
    await page.waitForTimeout(500)
    await shot(page, 'title')
    await page.tap('#friends-link')
    await page.waitForSelector('#group-create')
    await layout(page, 'create')
    await page.fill('#group-name', 'K')
    await page.tap('#group-create')
    await page.waitForSelector('#group-entry [role=alert]')
    await page.fill('#group-name', guests[0])
    // Hold the first map request open while the host changes mountains.
    let release
    const blocked = new Promise((resolve) => (release = resolve))
    const loading = page.waitForRequest('**/resorts/rusutsu.bin')
    await page.route(
      '**/resorts/rusutsu.bin',
      async (r) => {
        await blocked
        await r.continue().catch(() => {})
      },
      { times: 1 },
    )
    await page.tap('#group-create')
    await loading
    const old = await page.evaluateHandle(() => document.getElementById('view').getContext('webgl2'))
    try {
      await page.selectOption('#group-pick', '17')
      await page.waitForFunction(() => document.querySelector('#fox-flock')?.dataset.course === 'king')
      await loaded(page)
      check(await old.evaluate((gl) => gl.isContextLost()), 'The abandoned mountain still owns the graphics')
    } finally {
      release()
      await old.dispose()
    }
    await page.selectOption('#group-pick', '2')
    await page.waitForFunction(() => document.querySelector('#fox-flock')?.dataset.course === 'white')
    await loaded(page)
    link = page.url()
    check(link.startsWith(origin + '/friends#') && /^[0-9a-f]{32}$/.test(new URL(link).hash.slice(1)), 'Bad link')
    await pressTop(page, '#group-ready')
    await page.waitForSelector('#group-ready[aria-pressed=true]')
    await reset(page)
    await page.waitForSelector('#group-ready[aria-pressed=false]:enabled')
    await layout(page, 'host')
    const riders = [page]
    for (let i = 1; i < 6; i++) {
      const p = await guest(i)
      await loaded(p)
      riders.push(p)
    }
    await count(page, 6)
    const extra = await guest(6)
    await extra.waitForSelector('#group-back')
    check((await extra.locator('output').innerText()).includes('six'), 'Seventh rider entered')
    await layout(extra, 'full')
    await extra.close()
    const before = await line(riders, 'white')
    await run(riders, 'six')
    // Closing just the socket simulates a change of network. The board keeps moving.
    await riders[2].evaluate(() => window.japow.together.live.socket.close())
    await riders[2].waitForFunction(() => document.querySelector('#group-live')?.innerText.includes('Reconnecting'))
    await riders[2].waitForFunction(() => window.japow?.together.others.all.size === 5)
    check(await riders[2].evaluate(() => window.japow.game.way.on), 'The reconnect lost the ride')
    await riders[3].keyboard.press('o')
    await riding(riders[3])
    await riders[3].keyboard.press('Escape')
    await riders[3].waitForSelector('#paused')
    check((await riders[3].locator('#above,#retry,#fox-ghost-toggle').count()) === 0, 'A way back to solo')
    await shot(riders[3], 'pause')
    await riders[3].click('#resume')
    await riding(riders[3])
    const score = await finish(page)
    await page.waitForSelector('#group-score [data-status=finished]')
    await layout(page, 'watch')
    const scores = [score, ...(await Promise.all(riders.slice(1).map(finish)))]
    await Promise.all(riders.map((p) => p.waitForSelector('#group-again')))
    const sorted = scores.sort((a, b) => b - a).join()
    for (const p of riders) {
      const seen = await p
        .locator('#group-riders strong')
        .evaluateAll((ns) => ns.map((n) => Number(n.textContent.replace(/,/g, ''))).join())
      check(seen === sorted, 'Finishes differ')
      check(
        await p.evaluate(() => !Object.keys(localStorage).some((k) => k.includes('fox'))),
        'A group wrote a solo score',
      )
    }
    await fullGroup(riders, 'results')
    await Promise.all(riders.map((p, i) => (i ? p.click('#group-again') : pressTop(p, '#group-again'))))
    await Promise.all(riders.map(loaded))
    check(before === (await line(riders, 'white')), 'A repeat moved the turns or jumps')
    await shot(page, 'repeat')
    // Four people leave, including the host. The next host picks the other resort.
    for (const i of [0, 5, 4, 3]) await exit(riders[i])
    const two = riders.slice(1, 3)
    const host = two[0]
    await count(host, 2)
    await host.selectOption('#group-pick', '17')
    await host.waitForFunction(() => document.querySelector('#fox-flock')?.dataset.course === 'king')
    await Promise.all(two.map(loaded))
    await line(two, 'king')
    await layout(host, 'hirafu')
    await run(two, 'two')
    check(await sight(host), 'A friend covered the board')
    await reset(host)
    await host.waitForSelector('#paused')
    await host.click('#resume')
    await riding(host)
    await host.waitForFunction(() => [...window.japow.together.others.all.values()].some((r) => r.here))
    const late = await guest(6)
    await late.waitForSelector('#group-score [data-status=next]')
    check((await late.locator('#app').count()) === 0, 'A late arrival could start')
    await layout(late, 'late')
    await Promise.all(two.map(finish))
    await late.waitForSelector('#group-next')
    await late.keyboard.press('n')
    await host.click('#group-next')
    await two[1].click('#group-again')
    await Promise.all([late, ...two].map(loaded))
    const after = await first(late)
    check(after && after.course !== 'king', 'The vote did not change the line')
    await layout(late, 'next')
    await Promise.all([late, ...two].map(exit))
    if (problems.length) throw Error(problems.join(', '))
    return { checked, problems }
  } finally {
    await Promise.all(
      pages
        .slice(1)
        .filter((p) => !p.isClosed())
        .map((p) => p.close()),
    )
  }
}
