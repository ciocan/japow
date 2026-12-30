// Sample the snow below the lamps and both sides of the base. Draw
// the same patch with its light off. Compare pixels after exposure.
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
      const { PRACTICE, TRAINING, RUN, PIC } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      const rows = []
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      for (const [mode, steps] of [
        [TRAINING | RUN | PRACTICE, [3068, 3088, 3140, 3436, 3572, 3604, 3612]],
        [PRACTICE, [4860, 5156, 13060, 13184, 13232, 13320, 13600, 13777, 13888]],
      ]) {
        g.start(4242, mode)
        for (let j = 0; ; j++) {
          const k = g.build(64)
          if (k === -2) break
          if (k >= 0) r.strip(k, g.stage)
          if (j > 5000) throw Error('short mountain')
        }
        let i = 0
        for (const target of steps) {
          for (; i <= target; i++) {
            const k = g.prepare()
            if (k >= 0) r.strip(k, g.stage)
            const steer = i ? Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)) : 0
            g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
          }
          const p = g.patch,
            u = g.uni,
            points = []
          let low = 0,
            high = 0
          for (let j = 4096; j < p.length; j += 4) {
            low = Math.min(low, p[j])
            high = Math.max(high, p[j])
          }
          for (let k = 0, at = 0; k < 15; k++) {
            for (let j = 0; j < g.draws[D.counts + k]; j++, at += 8) {
              const kind = Math.floor(k / 3)
              if (kind < 3) continue
              const x = g.inst[at],
                z = g.inst[at + 2],
                scale = g.inst[at + 3]
              const row = Math.round((u[U.patch + 2] - z) * 2)
              if (row < 0 || row >= 32) continue
              const col = Math.round((x - p[row * 128 + 4098]) * 2)
              const offset = kind === 3 ? Math.round(scale * 1.987 * 2) : 2
              if (col < offset || col + offset >= 32) continue
              const mid = 4096 + 128 * row + 4 * col
              points.push({ kind, scale, under: p[mid], left: p[mid - offset * 4], right: p[mid + offset * 4] })
            }
          }
          const pixels = () => {
            r.freshTrail = r.freshEye = true
            r.draw(g, 0)
            const px = new Uint8Array(4 * w * h)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
            if (gl.getError() || gl.isContextLost()) throw Error('lost light')
            return px
          }
          const lit = pixels(),
            png = canvas.toDataURL(),
            glow = g.picture[PIC.glow]
          // Check direct light separately from the colour of the snow.
          // Turn each source through half a turn to expose flat shading.
          const at = U.lamp
          const beams = Array.from(u.subarray(at, at + 8))
          u.fill(0, at, at + 8)
          const ambient = pixels()
          u.set(beams, at)
          for (const i of [0, 2, 4, 6]) u[at + i] *= -1
          const reversed = pixels()
          u.set(beams, at)
          const coat = { count: 0, turn: 0, added: [0, 0, 0], max: [0, 0, 0], tops: 0 }
          for (let j = 0; j < lit.length; j += 4) {
            if (lit[j] - ambient[j] >= 5) coat.count++
            if (Math.abs(lit[j] - reversed[j]) >= 5) coat.turn++
            if (lit[j] >= 253 && ambient[j] < 253) coat.tops++
            for (let c = 0; c < 3; c++) {
              coat.added[c] += lit[j + c] - ambient[j + c]
              coat.max[c] = Math.max(coat.max[c], lit[j + c] - ambient[j + c])
            }
          }
          const keep = p.slice()
          for (let j = 4096; j < p.length; j += 4) p[j] = 0
          const unlit = pixels()
          p.set(keep)
          let seen = 0,
            total = 0
          for (let j = 0; j < lit.length; j += 4) {
            const delta = lit[j] - unlit[j]
            if (delta >= 7) seen++
            total += delta
          }
          rows.push({
            key: target,
            mode,
            night: u[U.sky + 3],
            low,
            high,
            points,
            glow,
            coat,
            beams,
            seen,
            total,
            w,
            h,
            png,
          })
        }
      }
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'pools-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      const [red, green, blue] = r.coat.max
      if (r.key === 4860 && (r.beams[7] <= 0.05 || blue < 0.36 * red || green < 0.64 * red))
        problems.push(name + ' no floodlight on coat')
      if ([3068, 3604, 13232, 13777].includes(r.key) && (r.beams[3] <= 0.015 || red < 1.6 * green))
        problems.push(name + ' no lantern on coat')
      if ([4860, 3068, 3604, 13232].includes(r.key) && r.coat.count < 8) problems.push(name + ' no side light on coat')
      if ([3068, 3604, 13184, 13777, 5156].includes(r.key) && r.coat.turn < 140) problems.push(name + ' coat is flat')
      if (r.key === 3436 && (r.beams[3] > 0.005 || r.beams[7] > 0.005 || r.glow > 0.005 || r.coat.count > 0))
        problems.push(name + ' lit in the dark')
      if (r.coat.tops > r.coat.count * 0.01 + 1) problems.push(name + ' highlights clip')
      if (r.key === 4860 && (r.low > -0.3 || r.high > 0)) problems.push(name + ' stray warmth')
      if (r.key === 3436 && (r.high > 0.01 || r.seen > 0.001 * r.w * r.h)) problems.push(name + ' stray lamp')
      if ([4860, 5156, 3068, 3604, 13320, 13777].includes(r.key) && r.seen < r.w * r.h * 0.001)
        problems.push(name + ' no pool')
      if ([3068, 3088, 3604, 3612].includes(r.key)) {
        const pair = r.points.find((p) => p.kind === 3)
        if (!pair || pair.under > 0.5 || Math.abs(pair.under - (pair.left + pair.right) / 2) > 0.11)
          problems.push(name + ' gate lit from the centre')
      }
      if ([13184, 13232].includes(r.key)) {
        const lamp = r.points.find((p) => p.kind === 4)
        if (!lamp || lamp.under >= Math.max(lamp.left, lamp.right)) problems.push(name + ' no shade at the base')
      }
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('pools.json', JSON.stringify(rows))
  return { checked, problems }
}
