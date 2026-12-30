// Separate airborne snow from the surface. Keep light local in a gate, in the park and on an open stretch.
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
      const { PRACTICE } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      const rows = []
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      const steps = [441, 4860, 13232, 13777, 16579, 16580, 16581, 16635, 16880, 17000]
      g.start(4242, PRACTICE)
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
        const u = g.uni
        const pixels = () => {
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
          const a = new Uint8Array(4 * w * h)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
          if (gl.getError() || gl.isContextLost()) throw Error('lost park')
          return a
        }
        const at = U.sources,
          count = u[at],
          quality = r.quality.flakes,
          puffs = g.draws[D.puffs]
        const cut = (on, cloud, flakes) => {
          u[at] = on ? count : 0
          g.draws[D.puffs] = cloud ? puffs : 0
          r.quality.flakes = flakes ? quality : 0
          return pixels()
        }
        const delta = (a, b) => {
          let changed = 0,
            bright = 0,
            high = 0,
            red = 0,
            green = 0,
            blue = 0,
            top = 0
          for (let j = 0; j < a.length; j += 4) {
            const d = a[j] - b[j]
            if (d >= 3) changed++
            if (d >= 10) bright++
            if (d > 0 && a[j] > 252) top++
            red += d
            green += a[j + 1] - b[j + 1]
            blue += a[j + 2] - b[j + 2]
            high = Math.max(high, d)
          }
          return { changed, bright, high, red, green, blue, top }
        }
        const full = cut(true, true, true),
          png = canvas.toDataURL()
        const still = delta(full, cut(true, true, true))
        const spray = delta(cut(true, true, false), cut(false, true, false))
        const falling = delta(cut(true, false, true), cut(false, false, true))
        const surface = delta(cut(true, false, false), cut(false, false, false))
        g.draws[D.puffs] = puffs
        r.quality.flakes = quality
        u[at] = count
        rows.push({ key: target, night: u[U.sky + 3], count, puffs, spray, falling, surface, still, png })
      }
      // One grain at the origin. Turn the head on the mast, then
      // reverse the view along the same ray. A window has a dark back.
      const { HEAD, PUFF_VS } = await import('/src/engine/shaders.ts')
      if (!r.p.grain) {
        const source = PUFF_VS.split('layout(location = 0)')[0]
        r.add({
          grain: [
            source +
              `
          uniform vec3 grain;
          void main(){
            vLamp=inBeam(grain);
            gl_Position=vec4(corner(),0.0,1.0);
          }`,
            HEAD + 'in vec2 vLamp; out vec4 o; void main(){o=vec4(vLamp,0.0,1.0);}',
          ],
        })
      }
      const u = g.uni,
        at = U.sources
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
      gl.viewport(0, 0, 1, 1)
      gl.disable(gl.BLEND)
      gl.disable(gl.DEPTH_TEST)
      gl.bindVertexArray(r.bare)
      const sample = (light, where, eye) => {
        u.set([1, 0, 0, 0, ...light], at)
        u.set(eye, U.eye)
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
        const z = r.use('grain')
        gl.uniform3fv(z.grain, where)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        const px = new Uint8Array(4)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
        if (gl.getError() || gl.isContextLost()) throw Error('lost lamp')
        return [px[0], px[1]]
      }
      const flood = [11, 8.62, 0, -1, -0.833, -0.554, 0, 8.62]
      const pane = [0, 1.42, -0.8, 0.64, 0, 0, 1, 1.42]
      const spot = [0, 0, 0],
        eye = [-4, -3, 0]
      const backlit = sample(flood, spot, eye),
        near = sample(flood, spot, [4, 3, 0])
      const above = sample(flood, [0, 12, 0], eye)
      flood[4] *= -1
      const rear = sample(flood, spot, eye)
      const front = sample(pane, spot, eye)
      pane[6] *= -1
      const wall = sample(pane, spot, eye)
      rows.push({ key: 'grain', backlit, near, above, rear, front, wall })
      gl.viewport(0, 0, w, h)
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'scatter-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (r.key === 'grain') {
        if (r.backlit[0] || r.near[1] < 16 || r.backlit[1] < r.near[1] * 1.8 || r.above[1] || r.rear[1])
          problems.push(name + ' hood or angle')
        if (r.front[0] < 14 || r.front[1] || r.wall[0]) problems.push(name + ' light through wall')
        continue
      }
      if (r.spray.top > 2 || r.falling.top > 2) problems.push(name + ' clipped')
      if (r.surface.high || r.still.high || r.count > 12) problems.push(name + ' stray light')
      if (r.key === 441 && (r.count || r.falling.red || r.spray.red)) problems.push(name + ' lit in the open')
      if ([13232, 16580, 16880].includes(r.key) && (!r.count || r.falling.changed < 6))
        problems.push(name + ' no lit flakes')
      if ([13232, 16580].includes(r.key) && r.spray.changed < 6) problems.push(name + ' no lit spray')
      if (r.key === 13232 && (r.spray.red < 2 * r.spray.green || r.falling.red < 2 * r.falling.green))
        problems.push(name + ' cold in lantern light')
      if (r.key === 16880 && r.falling.green < 0.46 * r.falling.red) problems.push(name + ' orange floodlights')
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('scatter.json', JSON.stringify(rows))
  return { checked, problems }
}
