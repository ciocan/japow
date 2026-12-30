// Photograph both models at the exact distance where they trade places.
// A dry, pale sky with no shadow casters isolates the change in the crown.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const rows = [],
    checked = [],
    problems = []
  await mkdir('tools/shots', { recursive: true })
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
    const frames = await page.evaluate(async (width) => {
      const { renderer: r, game: g, U } = window.japow
      const { TRAINING, RUN, PRACTICE } = await import('/src/engine/module.ts')
      const { aim } = await import('/tools/browser/studio.js')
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
      g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      r.draw(g, 0)
      const u = g.uni,
        rows = []
      u[U.light + 12] = 10
      u[U.shade + 4] = 500
      const instance = gl.createBuffer()
      const camera = (yaw, d, detail, height, tall, glow = 0) => {
        aim(g, U, [0, height, Math.sqrt(d * d - height * height)], [0, height, 0], tall, r.aspect)
        u[U.basis + 11] = detail
        gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.slope + 4)
        gl.bindBuffer(gl.ARRAY_BUFFER, instance)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, yaw, glow, 0, yaw % 1]), gl.STREAM_DRAW)
      }
      const draw = (kind, lod, save) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, r.film.target)
        gl.enable(gl.DEPTH_TEST)
        gl.depthMask(true)
        gl.disable(gl.BLEND)
        gl.clearColor(0, 0, 0, 1)
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
        const loc = r.use(lod === 0 ? 'close' : 'prop')
        gl.uniform1f(loc.uFlap, 0)
        gl.uniform1f(loc.uTilt, 0)
        r.standing(instance, kind * 3 + lod, 0, 1)
        r.present()
        const px = new Uint8Array(4 * w * h)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
        if (gl.getError() || gl.isContextLost()) throw Error('lost tree')
        return { px, png: save ? canvas.toDataURL() : null }
      }
      const compare = (a, b) => {
        let cover = 0,
          lost = 0,
          diff = 0,
          large = 0
        for (let i = 0; i < a.length; i += 4) {
          const x = Math.max(a[i], a[i + 1], a[i + 2]),
            y = Math.max(b[i], b[i + 1], b[i + 2])
          const step = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
          if (x < 8 && y < 8) continue
          cover++
          if (x < 8 || y < 8) lost++
          if (step > 30) large++
          diff += step
        }
        return { cover, lost, large, error: diff / cover }
      }
      for (const [kind, label, height] of [
        [0, 'fir', 4.4],
        [1, 'birch', 4.3],
        [8, 'rime', 3.0],
      ]) {
        for (const detail of [1, 0.5]) {
          for (const [i, yaw] of [0.27, 1.56, 4.78].entries()) {
            for (const [lod, reach] of [18, 80].entries()) {
              const d = detail * reach
              const tall = Math.max(0.54, 7 / d, 3.8 / (d * r.aspect))
              camera(yaw, d, detail, height, tall)
              const keep = detail === 1 && i === 0
              const a = draw(kind, lod, keep),
                b = draw(kind, lod + 1, keep)
              // Sweep only the level of detail. Keep the tree, eye
              // and light still so a single bad frame stands out.
              let steps
              if (width === 390 && keep) {
                const first = a.px
                let prev = first
                const motion = []
                for (let j = 1; j <= 48; j++) {
                  camera(yaw, d, 1 + (0.9 * j) / 48, height, tall)
                  const next = draw(kind, lod, false).px
                  motion.push(compare(next, prev).error)
                  prev = next
                }
                steps = { all: compare(first, prev).error, peak: Math.max(...motion), motion }
              }
              rows.push({ label, detail, i, yaw, d, lod, png: a.png, other: b.png, steps, ...compare(a.px, b.px) })
            }
          }
        }
      }
      gl.deleteBuffer(instance)
      return rows
    }, width)
    for (const { png, other, ...row } of frames) {
      const name = ['grove', width + 'x' + height, row.label, row.d, row.i].join('-')
      checked.push(name)
      rows.push({ name, ...row })
      if (png)
        for (const [part, image] of [
          ['near', png],
          ['far', other],
        ])
          await writeFile('tools/shots/' + name + '-' + part + '.png', Buffer.from(image.split(',')[1], 'base64'))
      if (width === 390 && row.detail === 1 && row.i === 0) {
        const { peak, all, motion } = row.steps
        if (motion.length !== 48 || !(all > 4 && peak < 0.37 * all && peak < motion.reduce((a, b) => a + b, 0) * 0.07))
          problems.push(name + ' changed in one step')
      }
      if (row.cover < 12 || row.lost > row.cover * 0.015 || row.large > row.cover * 0.024 || !(row.error < 2.8))
        problems.push(name + ' changed at the handover')
    }
  }
  await writeFile('grove.json', JSON.stringify(rows))
  return { checked, problems }
}
