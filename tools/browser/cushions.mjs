// Hold the view beside a real passenger. Take away only the light
// blocked by their body. Repeat with the same seat marked empty.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const problems = [],
    checked = []
  page.on('pageerror', (e) => problems.push(e.message))
  for (const name of ['rusutsu', 'hirafu']) {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto('http://localhost:4173/' + name)
    await page.waitForSelector('#app[data-screen="above"]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForSelector('#app[data-screen="riding"]', { timeout: 20000 })
    await page.keyboard.press('p')
    await page.waitForSelector('#app[data-screen="paused"]')
    await page.evaluate(async () => {
      const { renderer: r, game: g, together, U } = window.japow
      const { aim } = await import('/tools/browser/studio.js')
      const { PAIR, QUAD, CABIN } = await import('/src/engine/resort.ts')
      const { HANGER } = await import('/src/engine/layout.gen.ts')
      together.before = together.after = () => {}
      together.others.clear()
      const { gl, canvas } = r
      const original = r.use,
        chairs = g.chairs.bind(g)
      let empty = false,
        open = false,
        n = 0
      r.use = (name) => {
        const u = original(name)
        if (name === 'carrier' && open) {
          const shade = g.uni.slice(U.shade, U.shade + 24)
          for (let k = 3; k < 24; k += 4) shade[k] = 0
          gl.uniform4fv(u.uShade, shade)
        }
        return u
      }
      g.chairs = (...args) => {
        const list = chairs(...args)
        if (empty)
          for (let j = 5; j < list.length; j += HANGER)
            if (list[j] > 0) {
              n++
              list[j] = 0
            }
        return list
      }
      function sit(id) {
        const lift = g.map.lifts[id],
          { line, gauge } = lift
        const a = Math.atan2(line.at(-3) - line[0], line[2] - line.at(-1))
        const x = line[0] + (Math.cos(a) * gauge) / 2,
          z = line[2] + (Math.sin(a) * gauge) / 2
        g.startHill(x - 2 * Math.sin(a), z + 2 * Math.cos(a), a)
        g.setLifts(0, true)
        const hill = r.hill
        hill.scenery.reset()
        const step = (steer, hold, flags) => {
          g.fillHill()
          g.frame(1 / 60, steer, hold, flags, r.aspect, r.quality.far, r.quality.detail)
        }
        let frame = 0
        while (!frame || g.hud.chair < 0) {
          if (frame++ >= 2400) throw Error('Missing chair ' + id)
          const h = g.hud
          const d = Math.atan2(x + 24 * Math.sin(a) - h.x, h.z - z + 24 * Math.cos(a)) - h.dir
          const brake = h.speed > 2.5
          step(Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 2)), brake ? 2 : 0, brake ? 32 : 0)
        }
        for (let i = 0; i < 1140; i++) step(0, 0, 0)
        if (g.hud.lift !== id || g.hud.chair < 0) throw Error('Not on the lift ' + id)
        const trees = hill.scenery.nearby(g.boardX, g.boardZ)
        if (trees) g.plantHill(trees)
        step(0, 0, 0)
        r.freshTrail = r.freshEye = true
      }
      function offset([right, up, ahead]) {
        const u = g.uni,
          c = Math.cos(g.hud.dir),
          s = Math.sin(g.hud.dir)
        return [u[U.shade] + right * c + ahead * s, u[U.shade + 1] + up, u[U.shade + 2] + right * s - ahead * c]
      }
      window.cushion = (cabin) => {
        const id = g.map.lifts.findIndex((l) => (cabin ? l.seat === CABIN : l.seat === PAIR || l.seat === QUAD))
        r.level = 0
        r.resize()
        const { width: w, height: h } = canvas
        sit(id)
        aim(g, U, offset([0.82, 0.24, 0.135]), offset([0.13, -0.066, 0.046]), 0.34, r.aspect)
        const read = (clear) => {
          open = clear
          r.draw(g, 0)
          const px = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
          if (gl.getError() || gl.isContextLost()) throw Error('Missing seat')
          return px
        }
        return [false, true].map((free) => {
          n = 0
          empty = free
          read(true)
          const sky = read(true),
            shade = read(false)
          if (free && !n) throw Error('No empty chair')
          let dark = 0,
            pale = 0
          for (let i = 0; i < sky.length; i += 4) {
            const d = sky[i] + sky[i + 1] + sky[i + 2] - shade[i] - shade[i + 1] - shade[i + 2]
            if (d > 6) dark++
            if (d < -6) pale++
          }
          return { free, dark, pale, png: free ? null : canvas.toDataURL() }
        })
      }
    })
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      for (const cabin of [false, true]) {
        const rows = await page.evaluate((car) => window.cushion(car), cabin)
        for (const { free, dark, pale, png } of rows) {
          const key = ['cushions', name, cabin ? 'car' : 'chair', free ? 'empty' : 'full', width + 'x' + height].join(
            '-',
          )
          if (pale || (free ? dark !== 0 : dark < 500)) problems.push(key + ' dark ' + dark + ' pale ' + pale)
          if (png) await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
          checked.push(key)
        }
      }
    }
  }
  return { checked, problems }
}
