// Look under the eaves for gaps and up at the snow for light leaks.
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
      const { stand } = await import('/tools/browser/stand.js')
      const { r, g, D, U, u, w, h, point, draw, ride, dispose } = stand(),
        rows = []
      // Test a lit face separately. A backlit roof may already be
      // fully in shade. Move one fir into a beam from the front.
      const fir = (shadow) => {
        u.set([0, 0.8, 0.6, 0], U.sky)
        u.set([1 / 30, 0, 0, 0, 0, 0.6 / 30, -0.8 / 60, 0, 0, -0.8 / 30, -0.6 / 60, 0, 0, 0, 0, 1], U.light)
        g.draws.fill(0, D.counts, D.counts + 48)
        g.draws.fill(0, D.shadow, D.shadow + 16)
        g.draws[D.shadow] = Number(shadow)
        g.inst.set([0, 0, 5.75, 1.41, 0.2, 0, 0, 0.2])
        r.draw(g, 0)
        point({ d: 14, height: 2.45, tall: Math.max(5.25, 6.12 / r.aspect) / 14, seed: 3.37 })
        return draw(5, 0, shadow)
      }
      const clear = fir(false).px
      const cast = fir(true)
      let shade = 0,
        lit = 0
      for (let j = 0; j < clear.length; j += 4) {
        const y = ((Math.floor(j / (4 * w)) + 0.5 - h / 2) * 2 * Math.max(5.25, 6.12 / r.aspect)) / h + 2.45
        if (y < 3.68 || clear[j] < 130) continue
        lit++
        if (clear[j] - cast.px[j] > 15) shade++
      }
      rows.push({ key: 'sun', shade, lit, png: cast.png })
      for (const [hour, metres] of [
        ['morning', 40],
        ['night', 1080],
      ]) {
        ride(metres)
        const half = Math.max(5.25, 6.12 / r.aspect)
        for (const [side, yaw] of [0, 0.49, Math.PI / 2, Math.PI, 4.71, -0.63].entries()) {
          const shoot = (glow, seed = 0.31) => {
            point({ yaw, d: 14, height: 2.45, tall: half / 14, glow, seed: 3 + seed })
            return draw(5, 0, glow > 0)
          }
          const none = shoot(0).px
          const { px, png } = shoot(0.2)
          const other = shoot(0.2, 0.82).px
          let cap = 0,
            leak = 0,
            warm = 0,
            hole = 0,
            above = 0,
            panes = 0,
            shine = 0,
            timber = 0,
            slats = 0,
            step = 0,
            odd = 0
          for (let j = 0; j < px.length; j += 4) {
            const x = Math.abs(((((j / 4) % w) + 0.5 - w / 2) * 2 * half) / h)
            const y = ((Math.floor(j / (4 * w)) + 0.5 - h / 2) * 2 * half) / h + 2.45
            if ((side === 2 || side === 4) && x < 2.8 && y > 2.6 && y < 6.12 - 0.96 * x) {
              above++
              if (px[j] + px[j + 1] + px[j + 2] === 0) hole++
            }
            if (px[j] + px[j + 1] + px[j + 2] === 0) continue
            if (y > 3.64) {
              cap++
              leak = Math.max(leak, Math.abs(px[j] - none[j]))
              if ((side === 0 || side === 3) && px[j] > px[j + 2] + 9) warm++
            }
            if (y < 2.15 && y > 0.38 && x < 3.26) {
              panes++
              if (Math.abs(px[j] - other[j]) > 5) odd++
              if (px[j] > 150 && px[j] > px[j + 2] + 45) shine++
              if (px[j] < 108) timber++
              if (x < 0.63) {
                step++
                if (px[j] < 112) slats++
              }
            }
          }
          rows.push({
            key: hour + '-' + side,
            hour,
            side,
            night: u[U.sky + 3],
            cap,
            warm,
            leak,
            hole,
            above,
            panes,
            shine,
            timber,
            step,
            slats,
            odd,
            png,
          })
        }
      }
      if (w === 1440 && h === 900) {
        // Three frames of the right-hand roof in moonlight. Draw with
        // trees, then with only their shadows.
        const { PRACTICE } = await import('/src/engine/module.ts')
        g.start(4242, PRACTICE)
        for (let i = 0; ; i++) {
          const k = g.build(64)
          if (k === -2) break
          if (k >= 0) r.strip(k, g.stage)
          if (i > 5000) throw Error('short mountain')
        }
        const { gl, canvas } = r
        const batch = r.batches
        const render = (trees) => {
          r.batches = (pass, first, end) => {
            if (pass === 'propD' || trees) return batch.call(r, pass, first, end)
            for (let j = first; j < end; j += 4) {
              const kind = Math.floor(g.picture[j] / 3)
              if (![0, 1, 8].includes(kind)) batch.call(r, pass, j, j + 4)
            }
          }
          try {
            r.freshTrail = r.freshEye = true
            r.draw(g, 0)
          } finally {
            r.batches = batch
          }
          const px = new Uint8Array(4 * 95 * 93)
          gl.readPixels(1293, h - 394, 95, 93, gl.RGBA, gl.UNSIGNED_BYTE, px)
          if (gl.getError() || gl.isContextLost()) throw Error('lost shadow')
          return px
        }
        for (let i = 0; i < 13890; i++) {
          const k = g.prepare()
          if (k >= 0) r.strip(k, g.stage)
          const steer = i ? Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)) : 0
          g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
          if (i < 13887) continue
          render(true)
          const png = canvas.toDataURL()
          const shaded = render(false)
          let jagged = 0
          for (let y = 0; y < 93; y++)
            for (let x = 1; x < 94; x++) {
              const j = 4 * (y * 95 + x) + 2
              // A tooth is a sharp change in slope across a single pixel.
              if (Math.abs(2 * shaded[j] - shaded[j - 4] - shaded[j + 4]) > 11) jagged++
            }
          rows.push({ key: 'slope-' + i, jagged, png })
        }
      }
      dispose()
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'farm-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if ('shade' in r) {
        if (!r.lit || r.shade < 0.005 * r.lit || r.shade > 0.68 * r.lit) problems.push(name + ' no shade from fir')
      } else if ('jagged' in r) {
        if (r.jagged > 145) problems.push(name + ' jagged shadow')
      } else if (r.cap < 200 || r.leak > 4) problems.push(name + ' light through roof')
      if ([2, 4].includes(r.side) && (r.above < 30 || r.hole > 0)) problems.push(name + ' open gable')
      if (r.hour === 'night') {
        if (r.night < 0.89 || r.warm > 0.015 * r.cap) problems.push(name + ' lost snow in moonlight')
        if (r.side === 0 && (r.shine < 0.07 * r.panes || r.timber < 0.34 * r.panes || r.slats < 0.56 * r.step))
          problems.push(name + ' lost door or window')
        if (r.side === 0 && r.odd < 0.07 * r.panes) problems.push(name + ' identical windows')
        if (r.side === 3 && r.shine > 0.01 * r.panes) problems.push(name + ' back wall glows')
      }
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('farm.json', JSON.stringify(rows))
  return { checked, problems }
}
