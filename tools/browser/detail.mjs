// Miss a refresh every three frames until the fourth size works.
// A new canvas size must have a picture before the callback returns.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'devicePixelRatio', { value: 3 })
    const pending = new Map()
    let handle = 0
    window.requestAnimationFrame = (draw) => {
      pending.set(++handle, draw)
      return handle
    }
    window.cancelAnimationFrame = (id) => pending.delete(id)
    window.tick = (now) => {
      const callbacks = Array.from(pending.values())
      pending.clear()
      for (const draw of callbacks) draw(now)
    }
  })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/?practice')
    await page.waitForFunction(() => !!window.japow, null, { polling: 100 })
    await page.evaluate(() => window.japow.ride())
    await page.waitForFunction(() => document.getElementById('app').dataset.screen === 'riding', null, { polling: 100 })
    const pictures = await page.evaluate(() => {
      const { renderer: r } = window.japow
      const { gl, canvas } = r
      let now = performance.now(),
        painted = -1
      const draw = r.draw.bind(r)
      r.draw = (...args) => {
        draw(...args)
        painted = r.level
      }
      const rows = []
      for (let i = 0; i < 270 && rows.length < 4; i++) {
        const last = r.level
        now += (1000 / 60) * (last < 3 && i % 3 === 0 ? 2 : 1)
        painted = -1
        window.tick(now)
        if (i !== 0 && last === r.level) continue
        const { width: w, height: h } = canvas
        const line = new Uint8Array(4 * w)
        gl.readPixels(0, Math.floor(h / 2), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, line)
        const bright = line.filter((v, k) => k % 4 === 1 && v > 0).length
        rows.push({ level: r.level, painted, bright, w, h, frame: i, error: gl.getError(), png: canvas.toDataURL() })
      }
      return rows
    })
    let previous = Infinity
    const size = width + 'x' + height
    for (const [index, picture] of pictures.entries()) {
      const { level, painted, bright, w, h, frame, error, png } = picture
      const name = 'detail-' + size + '-' + index
      if (level !== index || painted !== level || frame > 160 || w * h >= previous || bright < w / 2 || error)
        problems.push(
          name +
            ' at frame ' +
            frame +
            ' size ' +
            w +
            'x' +
            h +
            ' level ' +
            level +
            ' painted ' +
            painted +
            ' lit ' +
            bright +
            ' error ' +
            error,
        )
      await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
      previous = w * h
      checked.push(name)
    }
    if (pictures.length !== 4) problems.push(size + ' missed the fourth size')
  }
  return { checked, problems }
}
