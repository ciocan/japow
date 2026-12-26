// Playwright snippet: draws 20,000 frames back to back (over five minutes of riding) across
// several runs, then checks for leaks, GL errors and detail settings that never settle.
async (page) => {
  const problems = []
  page.on('pageerror', (e) => problems.push('pageerror ' + e.message))
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow)
  const out = await page.evaluate(async () => {
    const { game, renderer, begin, pause, governor } = window.japow,
      gl = renderer.gl
    governor.fixed = true
    window.requestAnimationFrame = () => 0
    await new Promise((r) => setTimeout(r, 60))
    const memory = () => game.e.memory.buffer.byteLength,
      start = memory(),
      t = performance.now()
    let runs = 1,
      zones = new Set(),
      errors = 0
    begin(3, 7)
    for (let i = 0; i < 20000; i++) {
      for (let j = 0; j < 2; j++) {
        const k = game.build(3)
        if (k >= 0) renderer.strip(k, game.stage)
      }
      const wild = i % 4000 > 3000
      game.frame(
        1 / 60,
        wild ? Math.sin(i * 0.05) : game.guide(),
        1,
        i % 170 === 0 ? 1 | [2, 4, 8, 16][i % 4] : 0,
        renderer.aspect,
        330,
        1,
      )
      renderer.draw(game, 1 / 60)
      zones.add(game.hud.zone)
      if (i === 14000) {
        begin(3, i)
        runs++
      }
      if (i % 500 === 0) {
        if (gl.getError()) errors++
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    return {
      seconds: +((performance.now() - t) / 1000).toFixed(1),
      runs,
      zones: zones.size,
      errors,
      wasmGrowth: memory() - start,
      lost: gl.isContextLost(),
    }
  })
  return { ...out, problems }
}
