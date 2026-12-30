// Compare the bypass and both returns on fixed survey profiles. Never send these poses to a socket.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  for (const name of ['rusutsu', 'hirafu']) {
    await page.goto('http://localhost:4173/' + name)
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
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      const lines = await page.evaluate(async (name) => {
        const { game: g, renderer: r } = window.japow
        const { profile, crossBank } = await import('/tests/side-bank.ts')
        const { Recorder } = await import('/src/engine/recording.ts')
        const { gl, canvas } = r,
          site = profile(name, r.hill.map),
          tape = new Recorder(g)
        r.level = 0
        r.resize()
        return [0, 7, 14].map((width) => {
          const frames = []
          r.freshTrail = r.freshEye = true
          const targets = width === 14 ? [-16, 0, 14] : [0]
          const result = crossBank(g, r.hill.scenery, tape, site, width, r.aspect, (d) => {
            if (frames.length === targets.length || d < targets[frames.length]) return
            r.draw(g, 1 / 60)
            if (!r.tris || !r.calls || !g.uni.every(Number.isFinite) || gl.isContextLost() || gl.getError())
              throw Error('Missing view')
            frames.push(canvas.toDataURL())
          })
          if (
            !result.reached ||
            result.down ||
            result.clear < 2.5 ||
            Math.abs(result.exit) >= 2 ||
            result.air ||
            result.moves.length < 180 ||
            tape.moves ||
            frames.length !== targets.length
          )
            throw Error('Could not return from the bank')
          return { width, result, frames }
        })
      }, name)
      for (const { width: line, result, frames } of lines) {
        const label = 'banks-' + name + '-' + line + '-' + width + 'x' + height
        report.push({ label, ...result })
        for (const [i, png] of frames.entries()) {
          const key = label + '-' + i
          await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
          checked.push(key)
        }
      }
    }
  }
  await writeFile('banks.json', JSON.stringify(report) + '\n')
  return { problems, checked }
}
