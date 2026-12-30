// Match the exact approaches saved by turns.ts. Draw the same instant again without
// the rider's colour pass. The pixels that change show how much of the rider is visible.
async (page) => {
  const { readFile, mkdir, writeFile } = await import('node:fs/promises')
  const trials = JSON.parse(await readFile('../turn-inputs.json', 'utf8'))
  const problems = [],
    checked = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?edge=run')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    for (const [name, id] of [
      ['short', 14],
      ['long', 17],
      ['powder', 11],
    ]) {
      const trial = trials[id]
      if (trial.seed !== 4242 || trial.turn !== 0.85 || (trial.m === 262) !== (name === 'powder'))
        throw Error('Wrong recording')
      const shots = await page.evaluate(({ hz, hold, exit, input, seed }) => {
        const { game: g, renderer: r, U } = window.japow
        const { gl, canvas } = r
        r.level = 0
        r.resize()
        const { width: w, height: h } = canvas
        const pixels = () => {
          const px = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
          return px
        }
        const dt = 1 / hz,
          take = []
        const build = (n) => {
          const k = g.build(n)
          if (k >= 0) r.strip(k, g.stage)
          return k
        }
        g.start(seed, 35)
        for (let i = 0; build(64) !== -2; i++) if (i > 5000) throw Error('Unfinished mountain')
        r.freshTrail = r.freshEye = true
        const step = (steer) => g.frame(dt, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        step(0)
        const begin = input.length - hold - exit
        let reversed = false
        for (let i = 0; i < input.length; i++) {
          build(3)
          build(3)
          step(input[i])
          const stepNo = i - begin
          const atHold = stepNo === hold - 1
          if (!atHold && (stepNo < hold || reversed || g.hud.lean >= 0)) continue
          if (!atHold) reversed = true
          if (g.hud.skid || g.hud.air || g.hud.tumble > 0) throw Error('Lost the line')
          // Reset snow and camera history on both passes, including on the original build.
          const draw = () => {
            new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
            r.freshTrail = r.freshEye = true
            r.draw(g, dt)
          }
          draw()
          const shown = pixels(),
            png = canvas.toDataURL()
          const { tris, calls } = r
          r.draw(g, 0)
          if (canvas.toDataURL() !== png) throw Error('Paused frame changed')
          const rider = r.drawRider
          try {
            r.drawRider = (pass, game) => {
              if (pass !== 'rider') rider.call(r, pass, game)
            }
            draw()
          } finally {
            r.drawRider = rider
          }
          if (gl.isContextLost() || gl.getError() || !g.uni.every(Number.isFinite)) throw Error('Invalid frame')
          const hidden = pixels()
          let x0 = w,
            y0 = h,
            x1 = 0,
            y1 = 0,
            count = 0,
            difference = 0
          for (let j = 0; j < shown.length; j += 4) {
            const diff = Math.max(
              Math.abs(shown[j] - hidden[j]),
              Math.abs(shown[j + 1] - hidden[j + 1]),
              Math.abs(shown[j + 2] - hidden[j + 2]),
            )
            if (diff < 4) continue
            const x = (j / 4) % w,
              y = h - 1 - Math.floor(j / (4 * w))
            x0 = Math.min(x, x0)
            x1 = Math.max(x, x1)
            y0 = Math.min(y, y0)
            y1 = Math.max(y, y1)
            difference += diff
            count++
          }
          if (count < w * h * 0.0005 || count > w * h * 0.4) throw Error('Missing rider or mismatched views')
          const u = g.uni
          take.push({
            event: atHold ? 'apex' : 'change',
            step: stepNo,
            lean: g.hud.lean,
            groom: g.hud.groom,
            seed,
            hz,
            w,
            h,
            count,
            box: [x0, y0, x1, y1],
            contrast: difference / count,
            tris,
            calls,
            detail: r.quality.detail,
            board: [3, 7, 11].map((j, k) => u[U.rider + 16 * 12 + j] + u[U.org + k]),
            eye: [...u.subarray(U.eye, U.eye + 3)],
            sky: [...u.subarray(U.sky, U.sky + 16)],
            png,
          })
        }
        if (take.length !== 2) throw Error('Missing change of edge')
        return take
      }, trial)
      for (const { png, ...shot } of shots) {
        const label = `look-${name}-${shot.event}-${width}x${height}`
        await writeFile('tools/shots/' + label + '.png', Buffer.from(png.split(',')[1], 'base64'))
        checked.push(label)
        report.push({ label, id, ...shot })
      }
    }
  }
  await writeFile('look.json', JSON.stringify(report, null, 2) + '\n')
  return { problems, checked }
}
