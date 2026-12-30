// Keep a chase view. Then fix the camera over the horizon for the
// ridge, the cloud and the last moments of sunlight.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const rows = [],
    problems = [],
    checked = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const frames = await page.evaluate(async () => {
      const { renderer: r, game: g, U } = window.japow
      const { TRAINING, RUN, PRACTICE } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      g.start(4242, TRAINING | RUN | PRACTICE)
      for (let j = 0; ; j++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (j > 5000) throw Error('short mountain')
      }
      const step = (steer) => {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      }
      step(0)
      const u = g.uni,
        shots = []
      const tall = 0.25
      const sky = () => {
        u.set([1, 0, 0, tall, 0, 1, 0, w / h, 0, 0.065, -1, 0], U.basis)
        gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.slope + 4)
        gl.bindFramebuffer(gl.FRAMEBUFFER, r.film.target)
        gl.disable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.bindVertexArray(r.bare)
        r.use('sky')
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        r.present()
        const b = new Uint8Array(4 * w * h)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b)
        if (gl.getError() || gl.isContextLost()) throw Error('lost horizon')
        return b
      }
      const light = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
      for (const d of [35, 262, 546, 780, 1080, 2090]) {
        for (let i = 0; g.hud.metres < d || g.hud.air || g.hud.tumble; i++) {
          step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
          if (i > 4000) throw Error('short run')
        }
        const stock = u.slice()
        r.freshTrail = r.freshEye = true
        r.draw(g, 0)
        const chase = canvas.toDataURL()
        const a = sky()
        const png = canvas.toDataURL()
        u[U.eye + 3] += 120
        const later = sky()
        u[U.eye + 3] = stock[U.eye + 3]
        let drift = 0,
          ridge = 0,
          slope = 0,
          slopeN = 0,
          tree = 0,
          treeN = 0,
          seam = 0
        for (let y = 1; y < h; y++) {
          const up = ((y + 0.5) / h - 0.5) * 2 * tall + 0.065
          let row = 0
          for (let x = 1; x < w; x++) {
            const along = ((x + 0.5 - w * 0.5) * 2 * tall) / h
            const j = (w * y + x) * 4
            const l = light(a, j)
            if (Math.abs(along - 0.055) < 0.094 && up > 0.093 && up < 0.139) {
              slope += l
              ridge += Math.abs(l - light(a, j - 4))
              slopeN++
            }
            if (Math.abs(along - 0.055) < 0.22 && up > 0.004 && up < 0.036) {
              drift += Math.abs(l - light(later, j))
              tree += l
              treeN++
            }
            if (Math.abs(up + 0.02) < 0.006) row += Math.abs(l - light(a, j - 4 * w))
          }
          seam = Math.max(seam, row / (w - 1))
        }
        // At the instant of the handover there is no direct light.
        // Moving the new light into place must not flash a second moon.
        u.set([0, 0, 0, 0.5, 0, 0, 0], U.sky)
        const hinge = (x) => {
          const a = Math.hypot(x, 0.05, 1)
          u.set([x / a, 0.05 / a, -1 / a], U.sky)
          return sky()
        }
        const from = hinge(-0.08),
          to = hinge(0.08)
        let jump = 0
        for (let j = 0; j < from.length; j += 4) jump = Math.max(jump, Math.abs(light(from, j) - light(to, j)))
        shots.push({
          d,
          w,
          h,
          png,
          chase,
          ridge: ridge / slopeN,
          slope: slope / slopeN,
          tree: tree / treeN,
          drift: drift / treeN,
          seam,
          jump,
          snow: stock[U.sky + 11],
          night: stock[U.sky + 3],
        })
        u.set(stock)
      }
      return shots
    })
    for (const { png, chase, ...row } of frames) {
      const name = 'horizon-' + row.d + '-' + width + 'x' + height
      rows.push({ name, ...row })
      checked.push(name)
      for (const [suffix, shot] of [
        ['', png],
        ['-ride', chase],
      ])
        await writeFile('tools/shots/' + name + suffix + '.png', Buffer.from(shot.split(',')[1], 'base64'))
      if (!row.night && row.snow < 0.2 && row.drift > 0.5) problems.push(name + ' moving foothills')
      if (row.jump > 1) problems.push(name + ' flash at dusk')
      if (row.seam > 4) problems.push(name + ' line across the sky')
      if (row.snow < 0.2 && !row.night && !(row.slope > row.tree + 12 && row.ridge > 1))
        problems.push(name + ' lost the gullies or the tree line')
    }
  }
  await writeFile('horizon.json', JSON.stringify(rows))
  return { checked, problems }
}
