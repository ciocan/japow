// Hold the gate square on. Look for daylight between each support
// and the curved beam. The sight line in the middle must stay open.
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
    const frames = await page.evaluate(async () => {
      const { renderer: r, game: g, U, D } = window.japow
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
      u[U.eye + 3] = 0
      const instance = gl.createBuffer()
      const camera = (yaw, d, detail, height, tall, glow = 0, to = height) => {
        aim(g, U, [0, height, d], [0, to, 0], tall, r.aspect)
        u[U.basis + 11] = detail
        gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.slope + 4)
        gl.bindBuffer(gl.ARRAY_BUFFER, instance)
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([0, 0, 0, 1, yaw, glow, 0, 2 + yaw - Math.floor(yaw)]),
          gl.STREAM_DRAW,
        )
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
        if (gl.getError() || gl.isContextLost()) throw Error('lost object')
        return { px, png: save ? canvas.toDataURL() : null }
      }
      for (const [lod, d] of [10, 24, 90].entries()) {
        const half = Math.max(3.55, 4.17 / r.aspect)
        u[U.eye + 3] = 0
        camera(0, d, 1, 2.65, half / d)
        const { px, png } = draw(3, lod, true)
        const sample = (x, y) => {
          const a = Math.floor(w / 2 + (x * h) / (2 * half))
          const b = Math.floor(h / 2 + ((y - 2.65) * h) / (2 * half))
          const i = (b * w + a) * 4
          return Math.max(px[i], px[i + 1], px[i + 2])
        }
        let missed = 0,
          blocked = 0
        for (const x of [-2.6, 0, 2.6]) {
          for (let j = 0; j <= 60; j++) if (sample(x, 3.98 + j * 0.02) < 6) missed++
        }
        for (let i = -16; i <= 16; i++) for (let j = 1; j <= 23; j++) if (sample(i * 0.1, j * 0.1) > 0) blocked++
        // The gate stays still. Its folded paper moves with the wind.
        u[U.eye + 3] = 1.21
        camera(0, d, 1, 2.65, half / d)
        const other = draw(3, lod, false).px
        let rigid = 0,
          paper = 0
        for (let i = 0; i < px.length; i += 4) {
          if (px[i] === other[i] && px[i + 1] === other[i + 1] && px[i + 2] === other[i + 2]) continue
          const x = ((((i / 4) % w) - w / 2) * 2 * half) / h
          const y = ((Math.floor(i / (4 * w)) - h / 2) * 2 * half) / h + 2.65
          if (y > 3.9 || y < 2.8) rigid++
          if (Math.abs(x) < 1.7 && y > 2.9 && y < 3.64) paper++
        }
        // Look along the hem at five phases of the gust. Check for
        // daylight between the pole and the pennant at each height.
        let loose = 0
        for (const t of [0, 0.38, 0.69, 1.14, 1.48]) {
          u[U.eye + 3] = t
          const front = Math.max(0.42, 0.39 / r.aspect)
          camera(1.09, d, 1, 2.15, front / d)
          const flag = draw(6, lod, false).px
          for (let j = -15; j <= 15; j++) {
            const row = Math.floor(h / 2 + (j * 0.01 * h) / (2 * front))
            const from = Math.floor(w / 2 - (h * 0.09) / (2 * front))
            const end = Math.floor(w / 2 + (h * 0.16) / (2 * front))
            let filled = false,
              gap = false
            for (let a = from; a < end; a++) {
              if (flag[(row * w + a) * 4] > 0) {
                if (gap) {
                  loose++
                  break
                }
                filled = true
              } else if (filled) gap = true
            }
            if (!filled) loose++
          }
        }
        rows.push({ lod, d, missed, blocked, rigid, paper, loose, png })
      }
      for (const [d, yaw, pitch, glow] of [
        ['below', 0.42, 0.82, 0.35],
        ['back', 3.84, 0.99, 0.35],
        ['night', -0.09, 1.3, 1.6],
      ]) {
        if (d === 'night') {
          let lit = false
          for (let i = 0; g.hud.metres < 1080 || g.hud.air || g.hud.tumble; i++) {
            const k = g.prepare()
            if (k >= 0) r.strip(k, g.stage)
            g.frame(
              1 / 60,
              Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)),
              0,
              0,
              r.aspect,
              r.quality.far,
              r.quality.detail,
            )
            if (!lit) {
              let count = 0
              for (let k = 0; k < 9; k++) count += g.draws[D.counts + k]
              const n = g.draws[D.counts + 9] + g.draws[D.counts + 10] + g.draws[D.counts + 11]
              for (let j = count; j < count + n; j++) {
                if (g.inst[j * 8 + 7] < 2 || g.inst[j * 8 + 7] >= 3) throw Error('missing lanterns')
                if (g.inst[j * 8 + 5] > 0) lit = true
              }
            }
            if (i > 5200) throw Error('short run')
          }
          if (!lit) throw Error('no lit gate along the ride')
          u[U.light + 12] = 10
          u[U.shade + 4] = 500
        }
        camera(yaw, 3.8, 1, pitch, Math.max(0.52, 0.92 / r.aspect), glow, 4.24)
        const { px, png } = draw(3, 0, true)
        let visible = 0,
          hot = 0
        for (let i = 0; i < px.length; i += 4) {
          if (px[i] || px[i + 1] || px[i + 2]) visible++
          if (px[i] > 250) hot++
        }
        rows.push({ d, yaw, pitch, glow, visible, hot, night: u[U.sky + 3], png })
      }
      // The lanterns light the wood beside them more strongly than
      // the foot of the same post. Use the actual light of the night run.
      const half = Math.max(3.55, 4.17 / r.aspect)
      camera(0, 10, 1, 2.65, half / 10, 1.6)
      const { px, png } = draw(3, 0, true)
      const red = (x, y) => {
        const col = Math.floor(w / 2 + (x * h) / (2 * half))
        const row = Math.floor(h / 2 + ((y - 2.65) * h) / (2 * half))
        return px[(row * w + col) * 4]
      }
      const foot = red(-2.6, 1.21),
        side = red(-2.58, 3.42),
        lamp = red(-1.99, 3.42)
      rows.push({ d: 'light', foot, side, lamp, night: u[U.sky + 3], png })
      gl.deleteBuffer(instance)
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'torii-' + r.d + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (r.d === 'light' && (r.night < 0.9 || r.side - r.foot < 18 || r.lamp - r.side < 36))
        problems.push(name + ' flat light')
      if ('visible' in r && r.visible < width * height * 0.012) problems.push(name + ' empty frame')
      if ('lod' in r && (r.blocked || r.missed || r.rigid || r.paper < 2 || r.loose))
        problems.push(name + ' loose support, flag, still paper or blocked path')
      await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('torii.json', JSON.stringify(rows))
  return { checked, problems }
}
