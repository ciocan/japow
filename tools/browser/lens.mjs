// Start with a wall right behind the lens. Count visible jacket and
// helmet pixels against the rider alone at the same instant.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const problems = [],
    checked = []
  page.on('pageerror', (e) => problems.push(e.message))
  for (const name of ['rusutsu', 'hirafu']) {
    await page.goto('http://localhost:4173/' + name)
    await page.waitForSelector('#app[data-screen="above"]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForSelector('#app[data-screen="riding"]', { timeout: 20000 })
    await page.keyboard.press('p')
    await page.waitForSelector('#app[data-screen="paused"]')
    await page.evaluate(async () => {
      const { renderer: r, together } = window.japow
      const { riderFs, riderVs } = await import('/src/engine/rider.ts')
      const body = riderFs(false).split('  // Cloth is never flat')[0]
      r.add({ outline: [riderVs(false), body + 'o=vec4(1.,piece==0 ? 1.:0.,piece==2 ? 1.:0.,1.);}'] })
      together.before = together.after = () => {}
      together.others.clear()
    })
    for (const [w, h] of [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width: w, height: h })
      await page.evaluate(async (name) => {
        const { renderer: r, game: g, U } = window.japow
        const { masks } = await import('/tools/browser/studio.js')
        const { platform } = await import('/src/engine/resort.ts')
        r.level = 0
        r.resize()
        const { gl, canvas } = r,
          { width, height } = canvas
        const mask = masks(r),
          px = new Uint8Array(width * height * 4)
        function count(clear) {
          gl.enable(gl.DEPTH_TEST)
          gl.disable(gl.BLEND)
          gl.depthMask(true)
          gl.depthFunc(gl.LEQUAL)
          mask.begin()
          if (clear) gl.clear(gl.DEPTH_BUFFER_BIT)
          r.drawRider('outline', g)
          mask.end()
          gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px)
          let coat = 0,
            head = 0,
            edge = 0
          for (let i = 0; i < px.length; i += 4) {
            if (px[i] < 128) continue
            if (px[i + 1] > 127) coat++
            if (px[i + 2] > 127) head++
            if (i < width * 4 || i >= px.length - width * 4 || (i / 4) % width === 0 || (i / 4) % width === width - 1)
              edge++
          }
          return { coat, head, edge }
        }
        // Stand at the first street, the side of a hall, or the hut
        // behind a return wheel. Use the actual camera in all three.
        window.facingOut = (kind) => {
          const house = kind === 'street',
            queue = kind === 'queue',
            hut = queue || kind === 'hut',
            rusu = name === 'rusutsu'
          let x, z, dir, away
          if (house) {
            const { p } = g.map.houses[0],
              dx = p[2] - p[0],
              dz = p[3] - p[1]
            dir = Math.atan2(dz, dx)
            x = (p[0] + p[2]) * 0.5
            z = (p[1] + p[3]) * 0.5
            away = 0.7
          } else {
            const l = g.map.lifts[queue ? 8 : hut ? (rusu ? 3 : 0) : rusu ? 0 : 2]
            const k = hut || rusu ? 0 : 1,
              { line } = l,
              m = l.sheds[k]
            const a = Math.atan2(line.at(-3) - line[0], line[2] - line.at(-1)) + (k ? Math.PI : 0)
            const [u, v] = platform(l, k).hut
            const t = k ? line.length - 3 : 0
            const along = hut ? v : m.long * 0.3,
              sign = queue ? -1 : 1,
              side = hut ? u + sign * 1.75 : m.wide / 2
            dir = a + sign * Math.PI * 0.5
            x = (hut ? line[t] : m.x) + side * Math.cos(a) + along * Math.sin(a)
            z = (hut ? line[t + 2] : m.z) + side * Math.sin(a) - along * Math.cos(a)
            away = hut ? 1.6 : 2
          }
          const dx = Math.sin(dir),
            dz = -Math.cos(dir)
          g.startHill(x + dx * away, z + dz * away, dir)
          g.setLifts(0, true)
          r.hill.scenery.reset()
          // Turn into the next queue and wait for the back foot
          // to come loose. The camera is still next to this hut.
          for (let j = 0; j < (queue ? 151 : 2); j++) {
            const trees = r.hill.scenery.nearby(g.boardX, g.boardZ)
            if (trees) g.plantHill(trees)
            g.fillHill()
            g.frame(1 / 60, queue && j >= 58 && j < 125 ? -0.66 : 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
          }
          if (queue && !g.onFoot) throw Error('Missed the queue')
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
          const png = canvas.toDataURL(),
            seen = count(false),
            full = count(true)
          gl.depthFunc(gl.LESS)
          const u = g.uni,
            eye = (k) => u[U.org + k] + u[U.eye + k]
          const room = (eye(0) - x) * dx + (eye(2) - z) * dz
          if (gl.getError() || gl.isContextLost() || !u.every(Number.isFinite)) throw Error('Missing picture')
          return { room, seen, full, png }
        }
      }, name)
      const views = ['street', 'hall', 'hut']
      if (name === 'rusutsu') views.push('queue')
      for (const kind of views) {
        const { room, seen, full, png } = await page.evaluate((k) => window.facingOut(k), kind)
        const id = 'lens-' + name + '-' + kind + '-' + w + 'x' + h
        if (
          room < 0.25 ||
          full.edge ||
          full.coat < 150 ||
          full.head < 48 ||
          seen.coat < 0.97 * full.coat ||
          seen.head < 0.98 * full.head
        )
          problems.push([id, room, seen, full])
        checked.push(id)
        await writeFile('tools/shots/' + id + '.png', Buffer.from(png.split(',')[1], 'base64'))
      }
    }
  }
  return { checked, problems }
}
