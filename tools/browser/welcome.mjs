// The orbit behind the title should keep the moving rider clear of every
// label and control, even on the two different practice openings.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    data = []
  const sizes = [
    [390, 844],
    [844, 390],
    [390, 699],
    [844, 280],
    [1440, 900],
    [320, 568],
    [568, 320],
    [393, 852, 16, 59, 34],
    [852, 393, 59, 14, 21],
    [1280, 720],
    [640, 480],
    [820, 470],
    [1024, 768],
    [390, 590],
    [780, 440],
    [1180, 820],
  ]
  const input = await page.context().newCDPSession(page)
  page.on('pageerror', (err) => problems.push(err.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    localStorage.setItem('japow-records-2', JSON.stringify({ best: 123456, far: 90, runs: 6 }))
    const raf = window.requestAnimationFrame
    window.requestAnimationFrame = () => 1
    window.resumeBrowser = () => {
      window.requestAnimationFrame = raf
    }
  })
  await page.exposeFunction('saveTitleShot', (key) =>
    page.screenshot({ path: 'tools/shots/' + key + '.png' }).then(() => {}),
  )
  for (const [name, mode, index] of [
    ['ordinary', 0, -1],
    ['practice', 160, 0],
    ['bank', 416, 1],
    ['rail', 672, 2],
  ]) {
    if (index <= 0) {
      await page.goto('http://localhost:4173/' + (index === 0 ? '?practice' : ''))
      await page.waitForFunction(
        () =>
          window.japow &&
          document.querySelector('#app').dataset.screen === 'title' &&
          Number(getComputedStyle(document.querySelector('#title')).opacity) === 1,
        null,
        { polling: 100, timeout: 15000 },
      )
      await page.evaluate(async () => {
        window.resumeBrowser()
        await document.fonts.ready
      })
      if (index === 0) await page.waitForSelector('#setup')
      else await page.waitForSelector('#best')
    } else {
      await page.locator('#opening').selectOption({ index })
      await page.waitForFunction(
        () =>
          !document.querySelector('#white').hasAttribute('data-on') &&
          Number(getComputedStyle(document.querySelector('#white')).opacity) === 0,
        null,
        { polling: 100, timeout: 6000 },
      )
    }
    for (const [width, height, side = 16, top = 14, bottom = 20] of sizes) {
      await input.send('Emulation.setTouchEmulationEnabled', { enabled: width !== 1280 })
      await page.setViewportSize({ width, height })
      const images = await page.evaluate(
        async ({ side, top, bottom, mode, name }) => {
          for (const [key, value] of Object.entries({ side, top, bottom }))
            document.documentElement.style.setProperty('--' + key, value + 'px')
          const { game: g, renderer: r } = window.japow
          r.level = 0
          r.resize()
          const { canvas, gl } = r,
            w = canvas.width,
            h = canvas.height
          const boxes = []
          for (const el of document.querySelectorAll(
            '#logo,#title li,#unranked,#best,#go,#fox-go,#fox-today,#friends-link,#daily,#real,#setup,#opening,#practice-link,#updates-link,#about-link,#top,#sound,#full',
          )) {
            const b = el.getBoundingClientRect()
            if (!b.width || !b.height) continue
            const { left, right, top, bottom } = b
            if (el.matches('button,select,a') && (b.height < 44 || b.width < 44))
              throw Error('Small target ' + el.id + ' ' + innerWidth)
            boxes.push({ id: el.id || 'hint', left, right, top: el.id === 'go' ? top - 13 : top, bottom })
          }
          if (!boxes.some((b) => b.id === 'go') || !boxes.some((b) => b.id === 'logo')) throw Error('Missing title')
          const { RULES } = await import('/src/engine/mode.ts')
          g.start(4242, mode || RULES.play.flag)
          for (let i = 0; ; i++) {
            const k = g.build(64)
            if (k === -2) break
            if (k >= 0) r.strip(k, g.stage)
            if (i > 5000) throw Error('Incomplete start')
          }
          r.freshTrail = r.freshEye = true
          const pixels = () => {
            r.draw(g, 0)
            const buf = new Uint8Array(w * h * 4)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
            return buf
          }
          const result = []
          const picks = [1, 76, 175, 270, 515, 887, 1478]
          for (let i = 1; i <= picks.at(-1); i++) {
            const k = g.prepare()
            if (k >= 0) r.strip(k, g.stage)
            g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
            if (!picks.includes(i)) continue
            const shown = pixels(),
              draw = r.drawRider
            let bare
            try {
              r.drawRider = (pass, game) => {
                if (pass !== 'rider') draw.call(r, pass, game)
              }
              bare = pixels()
            } finally {
              r.drawRider = draw
            }
            r.draw(g, 0)
            if (gl.getError() || gl.isContextLost() || g.hud.mode !== 0) throw Error('Not on the title')
            const key = ['welcome', name, i, innerWidth + 'x' + innerHeight].join('-')
            const hits = {},
              bounds = [innerWidth, innerHeight, 0, 0]
            let count = 0
            for (let j = 0; j < bare.length; j += 4) {
              if (
                Math.abs(shown[j] - bare[j]) +
                  Math.abs(shown[j + 1] - bare[j + 1]) +
                  Math.abs(shown[j + 2] - bare[j + 2]) <=
                12
              )
                continue
              count++
              const k = j / 4,
                x = (((k % w) + 0.5) * innerWidth) / w,
                y = ((h - 0.5 - Math.floor(k / w)) * innerHeight) / h
              bounds[0] = Math.min(bounds[0], x)
              bounds[1] = Math.min(bounds[1], y)
              bounds[2] = Math.max(bounds[2], x)
              bounds[3] = Math.max(bounds[3], y)
              for (const b of boxes)
                if (b.left - 3 < x && b.right + 3 > x && b.top - 3 < y && b.bottom + 3 > y)
                  hits[b.id] = (hits[b.id] || 0) + 1
            }
            result.push({ key, count, bounds, hits, boxes })
            await window.saveTitleShot(key)
          }
          return result
        },
        { side, top, bottom, mode, name },
      )
      for (const row of images) {
        const { key, count, hits, boxes } = row
        checked.push(key)
        data.push(row)
        if (count < 100) problems.push(key + ' missing rider')
        for (const [id, n] of Object.entries(hits)) problems.push(key + ' ' + id + ' over ' + n)
        for (const [i, b] of boxes.entries()) {
          if (b.left < 0 || b.right > width + 1 || b.top < 0 || b.bottom > height + 1)
            problems.push(key + ' ' + b.id + ' outside')
          for (const c of boxes.slice(0, i)) {
            if (b.left < c.right && b.right > c.left && b.top < c.bottom && b.bottom > c.top)
              problems.push(key + ' ' + b.id + ' over ' + c.id)
          }
        }
      }
    }
  }
  await writeFile('welcome.json', JSON.stringify(data, null, 2))
  return { checked, problems }
}
