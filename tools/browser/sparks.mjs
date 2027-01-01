// Separate the sparks from the snow and measure them on and beside the rider.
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
      const { PRACTICE, TRAINING, RUN } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      const rows = []
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      const { riderFs, riderVs } = await import('/src/engine/rider.ts')
      const { masks } = await import('/tools/browser/studio.js')
      if (!r.p.silhouette) {
        const body = riderFs(false).split('  // Cloth is never flat')[0]
        const mask = body + 'o=vec4(1.0, piece>=4?1.0:0.0,0.0,1.0);}'
        r.add({ silhouette: [riderVs(false), mask] })
      }
      const ids = masks(r)
      const read = () => {
        const b = new Uint8Array(4 * w * h)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b)
        if (gl.getError() || gl.isContextLost()) throw Error('lost sparks')
        return b
      }
      // A gate in sunlight, a bird, the fox, a gate and a bird together,
      // and the same part of the track under lights.
      for (const [mode, beats] of [
        [PRACTICE, [270, 1780, 1931, 4209, 16576]],
        [TRAINING | RUN | PRACTICE, [3601, 3823]],
      ]) {
        const steps = beats.flatMap((i) => [0, 2, 4, 8, 11, 15, 21, 32, 55].map((d) => i + d))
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
          const puffs = g.draws[D.puffs]
          let n = 0,
            sparks = 0
          const save = g.puffs.slice(0, puffs * 12)
          const draw = () => {
            r.freshTrail = r.freshEye = true
            r.draw(g, 0)
            return read()
          }
          const normal = draw()
          const png = canvas.toDataURL()
          for (let j = 0; j < puffs; j++) {
            if (save[12 * j + 6] === 2) {
              sparks++
              continue
            }
            if (n !== j) g.puffs.set(save.subarray(12 * j, 12 * j + 12), 12 * n)
            n++
          }
          g.draws[D.puffs] = n
          const clear = draw()
          g.puffs.set(save)
          g.draws[D.puffs] = puffs
          gl.enable(gl.DEPTH_TEST)
          gl.disable(gl.BLEND)
          gl.depthFunc(gl.LEQUAL)
          ids.begin()
          r.drawRider('silhouette', g)
          ids.end()
          const mask = read()
          gl.depthFunc(gl.LESS)
          const repeat = draw()
          let warm = 0,
            signal = 0,
            all = 0,
            area = 0,
            deck = 0,
            on = 0,
            boots = 0,
            bright = 0,
            off = 0,
            around = 0,
            hot = 0,
            peak = 0,
            delta = 0,
            red = 0,
            blue = 0,
            stale = 0
          for (let j = 0; j < mask.length; j += 4) {
            if (mask[j] > 191) area++
            if (mask[j + 1] > 191) deck++
            if (normal[j] !== repeat[j] || normal[j + 1] !== repeat[j + 1] || normal[j + 2] !== repeat[j + 2]) stale++
            const d = normal[j] - clear[j]
            const diff = Math.max(
              Math.abs(d),
              Math.abs(normal[j + 1] - clear[j + 1]),
              Math.abs(normal[j + 2] - clear[j + 2]),
            )
            const hue = d - normal[j + 2] + clear[j + 2]
            if (mask[j] <= 191 && hue > 0) {
              warm += hue
              if (hue > 15) signal++
            }
            all += Math.abs(d) + Math.abs(normal[j + 2] - clear[j + 2])
            if (diff < 3) continue
            if (normal[j] > 252 && d > 0) hot++
            red += d
            blue += normal[j + 2] - clear[j + 2]
            if (mask[j] > 191) {
              on += diff >= 24
              boots += mask[j + 1] > 191 && diff >= 24
              bright += diff >= 104
              peak = Math.max(peak, diff)
              delta += diff
            } else {
              off += diff >= 18
              around += diff >= 44
            }
          }
          rows.push({
            key: target,
            sparks,
            area,
            deck,
            on,
            boots,
            bright,
            off,
            around,
            hot,
            peak,
            delta,
            red,
            blue,
            stale,
            warm,
            signal,
            all,
            png,
          })
        }
      }
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'sparks-' + r.key + '-' + width + 'x' + height
      checked.push(name)
      rows.push({ name, ...r })
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
      if (r.area < 400 || r.deck < 20 || r.stale || r.hot > 1)
        problems.push(name + ' silhouette, movement or clipped white')
      // Compare both the area and the brightness of the change. A few
      // bright pixels can hide a hand even when the coat stays dark.
      if (r.on > 0.045 * r.area || r.bright > 0.008 * r.area || r.delta > 4 * r.area || r.boots > 0.035 * r.deck)
        problems.push(name + ' lost the rider')
    }
    // Require a visible response within four ticks at the gate.
    // A spark can warm white snow without making it brighter.
    for (let j = 0; j < frames.length; j += 9) {
      const event = frames.slice(j, j + 9)
      const start = event[0].key
      const gate = [270, 16576, 3601, 3823].includes(start)
      const peak = Math.max(...event.map((f) => f.warm / f.area))
      const lit = event.filter((f) => f.signal >= 6 && f.warm > 0.3 * f.area)
      if (peak < 0.5 || lit.length < 2) problems.push('no warm light ' + start + ' ' + width)
      if (gate && (!lit.length || lit[0].key > start + 4)) problems.push('late gate ' + start + ' ' + width)
      if (start === 3823 && event[0].sparks !== 24) problems.push('great gate ' + width)
    }
  }
  await writeFile('sparks.json', JSON.stringify(rows))
  return { checked, problems }
}
