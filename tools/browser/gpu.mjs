// Playwright snippet: drawing throughput at phone resolution, by zone and quality level.
// Includes Blood, WebGL submission and waiting for the last pixel. It does not isolate GPU time.
async (page) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
  await page.goto('http://localhost:' + (globalThis.JAPOW_PORT ?? 4173) + '/?old')
  await page.waitForFunction(() => window.japow && document.querySelector('#app[data-screen=title]'))
  const compare = (samples) => {
    const { game, renderer, begin } = window.japow,
      gl = renderer.gl,
      rows = []
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const driver = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
    if (!driver || /software|swiftshader|llvmpipe|softpipe/i.test(driver)) return { skipped: 'No hardware renderer identified' }
    // Work synchronously so animation callbacks cannot move the camera between passes.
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
        const elapsed = performance.now() - t
        if (gl.isContextLost() || gl.getError()) throw new Error('WebGL failed during the drawing check')
        return elapsed
      }
      run(Math.min(n, 20))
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
      if (game.hud.metres < at) throw new Error('The ride never reached ' + at + ' metres')
      renderer.freshTrail = true
      const row = { at, size: '', ms: [] }
      for (const level of [0, 2, 4]) {
        renderer.level = level
        renderer.resize()
        row.size += `${renderer.canvas.width}x${renderer.canvas.height} `
        row.ms.push(+cost(samples ?? 150).toFixed(2))
      }
      renderer.level = 0
      renderer.resize()
      rows.push(row)
    }
    // Skipping one program at a time estimates its contribution to total draw time.
    // The difference includes driver overhead and can be negative with measurement noise.
    const parts = {}
    const use = renderer.use
    const methods = ['drawElements', 'drawElementsInstanced', 'drawArrays', 'drawArraysInstanced']
    let now = '', skip = null
    const used = new Set()
    renderer.use = (name) => {
      now = name
      return use(name)
    }
    for (const method of methods) {
      const draw = gl[method]
      gl[method] = function (...args) {
        if (skip === null) used.add(now)
        if (now !== skip) draw.apply(gl, args)
      }
    }
    try {
      renderer.draw(game, 1 / 60)
      skip = ''
      const base = cost(samples ?? 200)
      for (const name of used) {
        skip = name
        parts[name] = +(base - cost(samples ?? 200)).toFixed(3)
      }
      return { rows, base: +base.toFixed(2), saved: parts }
    } finally {
      renderer.use = use
      for (const method of methods) delete gl[method]
    }
  }
  try {
    return await page.evaluate(compare, globalThis.JAPOW_GPU_SAMPLES)
  } finally {
    await cdp.send('Emulation.clearDeviceMetricsOverride')
  }
}
