// Looking through the wake, a cloud centred on the rider should
// disappear. Faint overlapping sheets can stain the snow in a packed
// colour buffer. Keep the powder visible just outside that line.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const problems = [],
    checked = []
  page.on('pageerror', (error) => problems.push(error.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/?practice')
    await page.waitForFunction(() => window.japow, null, { polling: 100 })
    const frames = await page.evaluate(() => {
      const { renderer: r, game: g, begin, U, D } = window.japow
      begin(3)
      r.level = 0
      r.resize()
      for (let i = 0; i < 110; i++) {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        g.frame(1 / 60, 0, 0, 0, r.aspect, 330, 1)
      }
      const { gl, canvas } = r
      const { width: w, height: h } = canvas
      const read = () => {
        r.draw(g, 0)
        const px = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
        if (gl.isContextLost() || gl.getError()) throw Error('Missing picture')
        return px
      }
      g.draws[D.puffs] = 0
      r.freshTrail = r.freshEye = true
      read()
      const bare = read(),
        frames = []
      for (const kind of [0, 3, 4, 5])
        for (const name of ['clear', 'free', 'thin']) {
          const toSide = name !== 'clear'
          const count = 30
          for (let j = 0; j < count; j++) {
            const p = g.puffs,
              u = g.uni,
              at = j * 12
            for (let k = 0; k < 3; k++) {
              const eye = u[U.eye + k],
                body = u[U.shade + 4 + k]
              p[at + k] = eye + (body - eye) * (0.64 + (0.17 * j) / count) + (toSide ? 1.12 : 0) * u[U.basis + k]
            }
            // Even off to one side the last wisps must fade without
            // staining the track as the light is rounded on every blend.
            const density = name === 'thin' ? 0.004 : 1
            p.set([0.65, 0.32 + (0.33 * j) / count, (j + 0.5) / count, kind, density, 1, -1, 0, 0], at + 3)
          }
          g.draws[D.puffs] = count
          const px = read()
          let n = 0,
            faint = 0
          for (let j = 0; j < px.length; j += 4) {
            const diff = Math.abs(px[j] - bare[j]) + Math.abs(px[j + 1] - bare[j + 1]) + Math.abs(px[j + 2] - bare[j + 2])
            if (diff > 0) faint++
            if (diff > 12) n++
          }
          frames.push({
            name: name + '-' + kind,
            faint,
            n,
            visible: name === 'free',
            png: kind === 3 ? canvas.toDataURL() : null,
          })
        }
      return frames
    })
    for (const { name, faint, n, visible, png } of frames) {
      const key = 'veil-' + name + '-' + width + 'x' + height
      if (visible ? n < 100 : faint !== 0) problems.push(key + ' changed ' + faint + ' visible ' + n)
      if (png) await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
      checked.push(key)
    }
  }
  return { checked, problems }
}
