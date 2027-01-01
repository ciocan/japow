// Compare the same rays through each cloud layer and through both.
// Leave out the mountain and hold the stars still when checking drift.
async (page) => {
  const { writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const rows = await page.evaluate(async () => {
    const { SKY_VS, skyFs } = await import('/src/engine/shaders.ts')
    const { renderer: r, game: g, U } = window.japow
    const { gl } = r
    r.level = 0
    r.resize()
    const u = g.uni
    const raw = skyFs(true).replace('finish(c)', 'develop(c)').replace('sin(eye.w *', 'sin(37.0 *')
    const lower = /c = mix\(c, *puff,.*?;/
    const low = raw.replace(/c = mix\(c, *thread,.*?;/, '')
    const high = raw.replace(lower, '')
    const bare = low.replace(lower, '')
    const flat = raw.replace('uv + sunward', 'uv')
    if (raw === low || raw === high || raw === flat || raw.includes('finish(c)')) throw Error('missing cloud layer')
    r.add({
      both: [SKY_VS, raw],
      low: [SKY_VS, low],
      high: [SKY_VS, high],
      bare: [SKY_VS, bare],
      flat: [SKY_VS, flat],
    })
    const w = 256,
      h = 144
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, w, h)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(r.bare)
    function look(name, t, cover) {
      u[U.eye + 3] = t
      u[U.sky + 7] = cover
      gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
      const z = r.use(name)
      gl.uniform2f(z.uSize, w, h)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      const px = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
      if (gl.getError() || gl.isContextLost()) throw Error('lost sky')
      return px
    }
    function change(a, b) {
      let sum = 0,
        peak = 0,
        count = 0
      for (let i = 0; i < a.length; i += 4) {
        const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
        sum += d
        peak = Math.max(peak, d)
        if (d >= 2) count++
      }
      return { mean: sum / (w * h), peak, area: count / (w * h) }
    }
    const reports = []
    // Keep the sun at its actual elevation. Look towards it and to either side.
    for (const [name, az, el, sky] of [
      ['blue', -0.62, 0.4, [0, 3.4, 3.05, 2.5, 0.12, 0.055, 0.165, 0.56, 0, 0.42, 0.62, 0.92]],
      ['day', 0.45, 0.42, [0, 2.75, 2.42, 2.02, 0.5, 0.12, 0.26, 0.58, 0.35, 0.66, 0.75, 0.88]],
      ['storm', 0.1, 0.55, [0, 0.75, 0.8, 0.88, 1, 0.36, 0.44, 0.56, 1, 0.66, 0.73, 0.82]],
      ['dawn', 0.62, 0.15, [0, 3.3, 1.5, 1.08, 0.38, 0.15, 0.19, 0.48, 0.12, 0.96, 0.6, 0.66]],
      ['dusk', -0.7, 0.13, [0.55, 1.15, 0.72, 0.92, 0.3, 0.045, 0.075, 0.25, 0.08, 0.46, 0.3, 0.42]],
      ['night', 0.42, 0.5, [1, 0.27, 0.38, 0.66, 0.25, 0.01, 0.021, 0.065, 0.3, 0.05, 0.085, 0.19]],
    ]) {
      u.set([Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el), ...sky, 0], U.sky)
      for (const turn of [-1.4, 0, 1.4]) {
        const c = Math.cos(az + turn),
          s = Math.sin(az + turn),
          x = Math.cos(0.43),
          y = Math.sin(0.43)
        u.set([c, 0, s, 0.4, -y * s, x, c * y, w / h, s * x, y, -c * x], U.basis)
        const cloud = sky[4],
          time = 37
        const view = look('both', time, cloud)
        const clear = look('bare', time, 0)
        // Break up a solid deck and fill a clear sky to see each layer move.
        const high = look('high', time, 0.5)
        const low = look('low', time, 0.5)
        const both = look('both', time, 0.5)
        reports.push({
          name,
          turn,
          still: change(view, look('both', time, cloud)),
          bank: change(view, look('high', time, cloud)),
          clear: change(clear, look('both', time, 0)),
          overcast: change(clear, look('both', time, 1)),
          high: change(both, low),
          low: change(both, high),
          edge: change(both, look('flat', time, 0.5)),
          highDrift: change(high, look('high', time + 15, 0.5)),
          lowDrift: change(low, look('low', time + 15, 0.5)),
          tick: change(view, look('both', time + 1 / 60, cloud)),
          drift: change(view, look('both', time + 15, cloud)),
        })
      }
    }
    return reports
  })
  for (const r of rows) {
    const key = r.name + '-' + r.turn
    if (r.still.peak || r.clear.peak > 1) problems.push([key, 'pause or clear sky'])
    if (r.name === 'blue' && r.bank.peak > 1) problems.push([key, 'low bank in a clear sky'])
    if (r.high.area < 0.01 || r.low.area < 0.01 || r.overcast.area < 0.25) problems.push([key, 'lost clouds'])
    if (r.edge.peak < 2 || r.edge.mean < 0.05) problems.push([key, 'lost the sunlit edges'])
    if (r.highDrift.mean < 0.05 || r.lowDrift.mean < 0.05) problems.push([key, 'still layer'])
    if (r.tick.mean > 0.4 || r.drift.mean <= r.tick.mean + 0.01) problems.push([key, 'drift'])
    checked.push(key)
  }
  await writeFile('clouds.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
