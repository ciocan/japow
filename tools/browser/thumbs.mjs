// Start on the painted steering control. Watch both hands and the
// board through linked turns with a real drag on the left.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  const cdp = await page.context().newCDPSession(page)
  for (const [width, height, bottom = 20] of [
    [390, 699],
    [390, 844],
    [844, 390],
    [844, 280],
    [1440, 900],
    [320, 568],
    [568, 320],
    [393, 852, 34],
    [430, 767, 34],
    [768, 1024],
    [375, 661],
    [390, 722, 34],
    [360, 630, 34],
    [768, 800],
    [414, 737],
    [1024, 768],
    [920, 830],
  ]) {
    const tag = 'thumbs-' + width + 'x' + height
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/')
    await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
    await page.evaluate(async (bottom) => {
      const { PRACTICE } = await import('/src/engine/module.ts')
      await document.fonts.ready
      document.documentElement.style.setProperty('--bottom', bottom + 'px')
      const { renderer, show, begin, step } = window.japow
      renderer.level = 0
      renderer.resize()
      begin(PRACTICE, 4242)
      show('riding')
      for (let i = 0; i < 154; i++) step(1 / 60)
    }, bottom)
    await page.waitForFunction(
      () =>
        document.querySelector('#app').dataset.screen === 'riding' &&
        +getComputedStyle(document.querySelector('#run-hud')).opacity === 1,
      null,
      { polling: 100 },
    )
    const [x, y, reach] = await page.evaluate(() => {
      const b = document.querySelector('#pads>div>i').getBoundingClientRect()
      if (b.width < 44) throw Error('Missing thumb')
      return [b.left + b.width / 2, b.top + b.height / 2, window.japow.input.reach]
    })
    const touch = (type, dx, dy = 0) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x: x + dx * reach, y: y + dy }],
      })
    await touch('touchStart', 0)
    let prev = -1
    for (const t of [0, 21, 42, 60, 63, 74, 89, 110, 125, 126, 137]) {
      if (t % 63 === 0) await touch('touchMove', t === 63 ? -0.925 : 0.925)
      const z = await page.evaluate(async (delta) => {
        const { riderPixels } = await import('/tools/browser/studio.js')
        const { input, step, game: g, renderer: r } = window.japow
        if (!input.left || input.right) throw Error('Drag missed steering control')
        for (let i = 0; i < delta; i++) step(1 / 60)
        const h = g.hud
        if (!h.groom || h.air || h.tumble || h.grind || h.skid) throw Error('Lost edge')
        const body = riderPixels(g, r)
        const score = []
        for (const key of ['svg', 'i']) {
          for (const el of document.querySelectorAll('#pads>div>' + key)) {
            const b = el.getBoundingClientRect()
            const x = b.left + b.width / 2,
              y = b.top + b.height / 2
            const radius = key === 'i' ? b.width / 2 + 2 : b.width * 0.48
            let distance = Infinity,
              hits = 0
            for (const [a, c] of body) {
              const gap = Math.hypot(a - x, c - y) - radius
              distance = Math.min(distance, gap)
              if (gap < 0) hits++
            }
            score.push({ x, y, radius, distance, hits })
          }
        }
        return { score, count: body.length, lean: h.lean, laid: h.laid }
      }, t - prev)
      prev = t
      const name = tag + '-' + t
      if (t === 42 || t === 110 || t === 74 || t === 60) {
        await page.screenshot({ path: 'tools/shots/' + name + '.png' })
        if ((t === 42 || t === 110) && !(z.laid > 0.8 && z.lean * (t === 42 ? 1 : -1) > 1))
          problems.push(name + ' no apex')
      }
      if (z.score.length !== 4 || z.score.some((s) => s.distance < 3))
        problems.push([name, ...z.score.map((s) => Math.round(s.distance))])
      report.push({ name, t, ...z })
      checked.push(name)
    }
    // A full pull needs 78 pixels below the middle of the pad.
    if (y + 78 > height - bottom) problems.push(tag + ' short pull')
    // Keep steering where it was for the last eleven frames. The
    // gesture recogniser uses elapsed time between real touches.
    await page.waitForTimeout(11000 / 60)
    await touch('touchMove', 0.925, 80)
    const brake = await page.evaluate(() => {
      const { input, step } = window.japow
      step(1 / 60)
      return input.pull
    })
    if (brake !== 3) problems.push(tag + ' lost brake')
    await touch('touchEnd', 0)
  }
  await writeFile('thumbs.json', JSON.stringify(report, null, 2) + '\n')
  return { checked, problems }
}
