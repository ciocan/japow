// Stop on both surveyed hills. Give the same brake to the standard and trial rides.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    report = []
  page.on('pageerror', (err) => problems.push(err.message))
  await mkdir('tools/shots', { recursive: true })
  for (const resort of ['rusutsu', 'hirafu']) {
    await page.goto('http://localhost:4173/' + resort)
    await page.waitForSelector('#app[data-screen=above]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForFunction(() => window.japow.game.hud.speed > 1)
    await page.evaluate(async () => {
      const frame = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = () => 0
      await new Promise((resolve) => frame(() => frame(resolve)))
    })
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [390, 699],
      [844, 280],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      for (const training of [false, true]) {
        const { png, ...summary } = await page.evaluate(async (training) => {
          const { game: g, renderer: r, input, step, U } = window.japow
          const { M, E, GRAB, TRAINING, PRACTICE, RESORT } = await import('/src/engine/module.ts')
          const { gl, canvas } = r
          r.level = 0
          r.resize()
          r.freshTrail = r.freshEye = true
          g.startHill()
          if (training) {
            g.start(1, PRACTICE + TRAINING + RESORT)
            g.fillHill()
          }
          r.hill.scenery.reset()
          const take = input.take
          let margin = 1
          // Measure the clearance from both ends of the deck to the
          // bottom of the picture, from the first push to release.
          const room = (bone, x) => {
            const u = g.uni,
              b = U.rider + 12 * bone
            const [a, y, z] = [0, 4, 8].map((row) => u[b + row] * x + 0.05 * u[b + row + 1] + u[b + row + 3])
            const axis = (k) => u[U.view + k] * a + u[U.view + k + 4] * y + u[U.view + k + 8] * z + u[U.view + k + 12]
            return 0.5 + (0.5 * axis(1)) / axis(3)
          }
          const run = (frames, hold) => {
            input.take = () => ({ steer: 0, hold, flags: hold === 2 ? GRAB : 0 })
            for (let i = 0; i < frames; i++) {
              step(1 / 60)
              margin = Math.min(margin, room(17, 0.78), room(18, -0.78))
              if (g.hud.tumble > 0 || g.hud.score !== 0 || g.events.some(([e]) => e === E.butter || e === E.trick))
                throw Error('Unwanted fall or trick')
            }
          }
          try {
            run(130, 0)
            const speed = g.hud.speed
            run(250, 2)
            const stopped = g.hud.speed,
              p = g.motion()
            const b = U.rider + 16 * 12
            const pitch = Math.abs(g.uni[b] * p[M.nx] + g.uni[b + 4] * p[M.ny] + g.uni[b + 8] * p[M.nz])
            if (stopped >= 0.3 || pitch * 0.52 >= 0.035)
              throw Error('Brake lifted a foot or failed to stop ' + JSON.stringify({ speed, stopped, pitch }))
            r.draw(g, 1 / 60)
            const png = canvas.toDataURL()
            if (gl.isContextLost() || gl.getError() || !g.uni.every(Number.isFinite)) throw Error('Bad view')
            run(120, 0)
            if (g.hud.speed <= 1) throw Error('Did not release')
            if (!(margin >= 0.08)) throw Error('deck touches bottom of picture ' + margin)
            return { png, margin, speed, stopped, pitch, after: g.hud.speed }
          } finally {
            input.take = take
          }
        }, training)
        const label = 'brake-' + resort + '-' + (training ? 'trial' : 'ordinary') + '-' + width + 'x' + height
        await writeFile('tools/shots/' + label + '.png', Buffer.from(png.split(',')[1], 'base64'))
        checked.push(label)
        report.push({ label, ...summary })
      }
    }
  }
  await writeFile('brake.json', JSON.stringify(report, null, 2) + '\n')
  return { checked, problems }
}
