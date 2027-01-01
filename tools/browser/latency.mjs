// Time trusted browser input through the real Blood move, draw submission
// and next animation callback. None of these is a display timestamp.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = [],
    samples = []
  page.on('pageerror', (e) => problems.push(e.message))
  const cdp = await page.context().newCDPSession(page)
  try {
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      for (const kind of ['touch', 'key']) {
        const label = width + 'x' + height + '-' + kind
        await page.goto('http://localhost:4173/?practice')
        await page.waitForSelector('#app[data-screen=title]')
        if (kind === 'touch') await page.locator('#go').tap()
        else await page.keyboard.press('Enter')
        await page.waitForSelector('#app[data-screen=riding]')
        await page.waitForFunction(() => window.japow.game.hud.clock > 0.6 && window.japow.input.active)
        const [x, y, reach] = await page.evaluate((kind) => {
          const { game, input, renderer, U } = window.japow
          const board = U.rider + 16 * 12
          const pose = () => game.uni.slice(board, board + 12)
          const { gl } = renderer
          const take = input.take.bind(input),
            advance = game.frame.bind(game),
            draw = renderer.draw.bind(renderer)
          const clock = () => performance.now()
          let prev = 0,
            waiting = null,
            taken = null,
            deck = null
          const box = document.querySelector('#pads>div>i').getBoundingClientRect()
          const x = box.x + box.width / 2
          if (kind === 'touch' && box.width < 44) throw Error('Missing thumb')
          window.latency = []
          // Keep both clocks. A touch may have waited in the browser queue.
          const mark = (e, sign) => {
            if (!e.isTrusted || waiting || taken || !sign) throw Error('Unmatched input')
            waiting = { stamp: e.timeStamp, event: clock(), sign }
          }
          if (kind === 'touch')
            window.addEventListener(
              'pointermove',
              (e) => {
                if (e.pointerType === 'touch' && input.left) mark(e, Math.sign(e.clientX - x))
              },
              true,
            )
          else
            window.addEventListener(
              'keydown',
              (e) => {
                if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') mark(e, e.key === 'ArrowLeft' ? -1 : 1)
              },
              true,
            )
          input.take = (dt) => {
            const c = take(dt)
            if (waiting) {
              deck = pose()
              taken = {
                ...waiting,
                read: clock(),
                dt,
                before: prev,
                after: c.steer,
                clock: game.hud.clock,
                lean: game.hud.lean,
              }
              waiting = null
            }
            prev = c.steer
            return c
          }
          game.frame = (dt, steer, ...rest) => {
            if (taken) {
              if (taken.dt !== dt || taken.after !== steer || taken.step !== undefined)
                throw Error('Input did not reach the ride')
              taken.step = clock()
            }
            advance(dt, steer, ...rest)
            if (taken) taken.moved = clock()
          }
          renderer.draw = (g, dt) => {
            const start = clock()
            draw(g, dt)
            if (!taken) return
            const end = clock()
            const row = taken
            taken = null
            const shift = Math.hypot(...pose().map((n, i) => n - deck[i]))
            Object.assign(row, {
              start,
              end,
              shift,
              level: renderer.level,
              draws: renderer.calls,
              clockAfter: g.hud.clock,
              leanAfter: g.hud.lean,
              width: gl.drawingBufferWidth,
              height: gl.drawingBufferHeight,
            })
            requestAnimationFrame(() => window.latency.push({ ...row, next: clock() }))
          }
          return [x, box.y + box.height / 2, input.reach]
        }, kind)
        const touch = (type, sign) =>
          cdp.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x: x + sign * reach * 0.78, y }],
          })
        if (kind === 'touch') await touch('touchStart', 0)
        for (let i = 0; i < 12; i++) {
          const sign = i % 2 === 0 ? 1 : -1
          const key = sign < 0 ? 'ArrowLeft' : 'ArrowRight'
          if (kind === 'touch') await touch('touchMove', sign)
          else await page.keyboard.down(key)
          await page.waitForFunction((i) => window.latency.length > i, i, { timeout: 5000 })
          if (kind === 'key') await page.keyboard.up(key)
        }
        if (kind === 'touch') await touch('touchEnd', 0)
        const rows = await page.evaluate(() => window.latency)
        if (rows.length !== 12) throw Error('Lost input ' + label)
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i]
          const {
            stamp,
            event,
            sign,
            read,
            step,
            moved,
            start,
            end,
            next,
            before,
            after,
            clock,
            clockAfter,
            draws,
            lean,
            leanAfter,
          } = row
          const moments = [stamp, event, read, step, moved, start, end, next]
          const tag = label + '-' + (i + 1)
          if (!moments.every((t, k) => Number.isFinite(t) && (!k || moments[k - 1] <= t))) problems.push('Clock ' + tag)
          if (
            ![lean, leanAfter, after, before].every(Number.isFinite) ||
            sign !== (i % 2 === 0 ? 1 : -1) ||
            (after - before) * sign <= 0 ||
            clockAfter <= clock ||
            draws <= 0
          )
            problems.push('No steering ' + tag)
          // The next pose responds immediately. Inertia can carry the rider
          // farther over the old edge while the new input slows the roll.
          if (!(row.shift > 0 && Number.isFinite(row.shift)) || lean === leanAfter)
            problems.push('Unchanged board ' + tag)
          samples.push({ tag, ...row })
          checked.push(tag)
        }
      }
    }
  } finally {
    await cdp.detach()
  }
  await mkdir('tools/shots', { recursive: true })
  await writeFile('tools/shots/latency.json', JSON.stringify(samples, null, 2))
  return { checked, problems }
}
