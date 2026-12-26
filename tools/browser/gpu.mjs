// Playwright snippet: GPU cost per frame at phone resolution, by zone and quality level.
// Draws the same frame many times without waiting for the display, so the figure is throughput.
async (page) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow)
  const out = await page.evaluate(async () => {
    const { game, renderer, begin, governor } = window.japow,
      gl = renderer.gl,
      rows = []
    governor.fixed = true
    window.japow.pause(true)
    window.requestAnimationFrame = () => 0
    await new Promise((r) => setTimeout(r, 100))
    begin(3, 4242)
    const px = new Uint8Array(4)
    const cost = (n) => {
      const run = (k) => {
        const t = performance.now()
        for (let i = 0; i < k; i++) {
          renderer.draw(game, 1 / 60)
          gl.flush()
        }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
        return performance.now() - t
      }
      run(20)
      return run(n) / n
    }
    for (const at of [250, 700, 1150, 1650, 2150]) {
      for (let i = 0; i < 20000 && game.hud.metres < at; i++) {
        for (let j = 0; j < 2; j++) {
          const k = game.build(3)
          if (k >= 0) renderer.strip(k, game.stage)
        }
        game.frame(1 / 60, game.guide(), 0, 0, renderer.aspect, 330, 1)
        if (game.hud.mode === 2) begin(3, 4242 + i)
      }
      renderer.freshTrail = true
      const row = { at, size: '', ms: [] }
      for (const level of [0, 2, 4]) {
        renderer.level = level
        renderer.resize()
        row.size += `${renderer.canvas.width}x${renderer.canvas.height} `
        row.ms.push(+cost(150).toFixed(2))
      }
      renderer.level = 0
      renderer.resize()
      rows.push(row)
    }
    // Which pass costs what: draw with each program's output skipped.
    const base = cost(200),
      parts = {}
    const real = { elements: renderer.elements, use: renderer.use, arrays: gl.drawArrays, inst: gl.drawArraysInstanced }
    for (const name of ['strip', 'near', 'patch', 'prop', 'close', 'propD', 'skin', 'skinD', 'rider', 'riderD', 'sky', 'puff', 'flake']) {
      let now = ''
      renderer.use = function (n) {
        now = n
        return real.use.call(this, n)
      }
      renderer.elements = function (...a) {
        if (now !== name) real.elements.apply(this, a)
      }
      gl.drawArrays = function (...a) {
        if (now !== name) real.arrays.apply(gl, a)
      }
      gl.drawArraysInstanced = function (...a) {
        if (now !== name) real.inst.apply(gl, a)
      }
      parts[name] = +(base - cost(200)).toFixed(3)
    }
    Object.assign(renderer, { elements: real.elements, use: real.use })
    delete gl.drawArrays
    delete gl.drawArraysInstanced
    return { rows, base: +base.toFixed(2), saved: parts }
  })
  await cdp.send('Emulation.clearDeviceMetricsOverride')
  return out
}
