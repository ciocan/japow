// A dark coat in a stand of trees. Compare the jacket with the view
// behind it and a fixed grey card with itself as the sun comes out.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = [],
    rows = []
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
      const { renderer: r, game: g, U } = window.japow
      const { gl, canvas } = r
      const { JACKETS } = await import('/src/engine/jackets.ts')
      const { riderFs, riderVs } = await import('/src/engine/rider.ts')
      const { HEAD, LIGHT, SKY_VS, solidFs, propVs } = await import('/src/engine/shaders.ts')
      const { aim, masks } = await import('/tools/browser/studio.js')
      const { PRACTICE, PIC } = await import('/src/engine/module.ts')
      r.jacket = JACKETS[1].flat()
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      if (!r.p.dark) {
        const body = riderFs(false).split('  // Cloth is never flat')[0]
        const mask = body + 'if (piece!=0) discard; o=vec4(1.0, s.col.r<0.09?1.0:0.0, 0.0,1.0);}'
        const card = HEAD + LIGHT + 'out vec4 o; void main(){o=vec4(develop(vec3(0.18)),1.0);}'
        const trees = (near) => [
          propVs(false),
          solidFs(false, near).replace(/  o = vec4\(finish.*;/, '  o = vec4(1.0);'),
        ]
        r.add({ tree: trees(false), closeTree: trees(true), dark: [riderVs(false), mask], card: [SKY_VS, card] })
      }
      g.start(4242, PRACTICE)
      for (let j = 0; ; j++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (j > 5000) throw Error('short mountain')
      }
      const step = (steer) => {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      }
      const read = () => {
        const b = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b)
        return b
      }
      const light = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
      const ids = masks(r)
      const capture = () => {
        r.freshTrail = r.freshEye = true
        r.draw(g, 0)
        const full = read(),
          png = canvas.toDataURL()
        gl.enable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.depthFunc(gl.LEQUAL)
        ids.begin()
        r.drawRider('dark', g)
        ids.end()
        const mask = read()
        gl.depthFunc(gl.LESS)
        const normal = r.drawRider
        r.drawRider = (name, game) => {
          if (name !== 'rider') normal.call(r, name, game)
        }
        try {
          r.draw(g, 0)
        } finally {
          r.drawRider = normal
        }
        const empty = read()
        // Keep only firs and birches where they passed the depth test.
        ids.begin()
        gl.disable(gl.BLEND)
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LEQUAL)
        for (let j = g.picture[PIC.shadow]; j < g.picture[PIC.solid]; j += 4)
          if (g.picture[j] < 6) r.batches(j < g.picture[PIC.close] ? 'closeTree' : 'tree', j, j + 4)
        ids.end()
        const tree = read()
        gl.depthFunc(gl.LESS)
        let n = 0,
          body = 0,
          dark = 0,
          brightness = 0,
          delta = 0,
          trees = 0,
          edge = 0
        for (let i = 0; i < mask.length; i += 4) {
          if (mask[i] < 252) continue
          n++
          const fg = light(full, i),
            bg = light(empty, i)
          const gap = Math.abs(fg - bg)
          body += gap
          if (mask[i + 1] > 252) {
            dark++
            brightness += fg
            delta += gap
            if (tree[i] === 255 && bg < 118) {
              trees++
              edge += gap
            }
          }
        }
        gl.disable(gl.BLEND)
        gl.disable(gl.DEPTH_TEST)
        gl.bindVertexArray(r.bare)
        r.use('card')
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const sample = new Uint8Array(4)
        gl.readPixels(w >> 1, h >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample)
        if (!dark || gl.getError() || gl.isContextLost()) throw Error('lost jacket')
        return {
          png,
          n,
          body: body / n,
          dark,
          brightness: brightness / dark,
          delta: delta / dark,
          trees,
          edge: trees ? edge / trees : null,
          card: [...sample],
        }
      }
      const shots = []
      // Stand at the side of four turns where a stand of shaded trees
      // fills the frame behind the jacket. Use the chase lens for the exit.
      const side = {
        1643: [-2.3821, 0.1003, 1.374],
        3975: [2.7165, 0.1389, 0.4131],
        4664: [-2.2855, 0.5352, 1.4429],
        8056: [-2.6683, 0.0698, 0.6641],
      }
      const a = U.slope
      step(0)
      for (let i = 0; i <= 8056; i++) {
        step(Math.min(0.96, Math.max(-0.96, g.guide())))
        const offset = side[i]
        if (!offset && (i < 6050 || i > 6110)) continue
        const u = g.uni
        const shot = {
          i,
          side: !!offset,
          sun: u[a + 3],
          open: u[U.bounce + 3],
          floor: [...u.subarray(U.bounce, U.bounce + 3)],
          light: [...u.subarray(U.sky, U.sky + 16)],
          metres: g.hud.metres,
        }
        if (offset) {
          // The side lens can see beyond the chase frustum. Widen
          // only the cull on a paused frame, then restore it below.
          g.frame(0, 0, 0, 0, 4, r.quality.far, r.quality.detail)
          const B = U.rider
          const to = [0, 4, 8].map((row) => u[B + row + 3] + 0.95 * u[B + row + 1])
          to[1] += 0.28
          aim(
            g,
            U,
            to.map((v, k) => v + offset[k]),
            to,
            r.aspect < 1 ? 0.52 : 0.35,
            r.aspect,
          )
        }
        if (offset || i % 3 === 2) Object.assign(shot, capture())
        shots.push(shot)
        if (offset) g.frame(0, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      }
      return shots
    })
    let last,
      low = 1,
      high = 0,
      card
    for (const { png, ...row } of frames) {
      const name = 'shade-' + width + 'x' + height + '-' + row.i
      rows.push({ name, ...row })
      if (!row.side) {
        if (last && Math.abs(row.sun - last.sun) > 0.15) problems.push(name + ' sudden shadow')
        last = row
        low = Math.min(low, row.sun)
        high = Math.max(high, row.sun)
      }
      if (!png) continue
      checked.push(name)
      if (row.side) {
        if (row.trees < 100 || row.edge < 20) problems.push(name + ' jacket against trees')
      } else {
        card ??= row.card
        if (row.card.some((v, i) => v !== card[i])) problems.push(name + ' exposure')
      }
      if (row.body < 50 || row.dark < 200) problems.push(name + ' lost rider')
      if (row.side || [6050, 6080, 6089, 6110].includes(row.i))
        await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
    if (low > 0.15 || high < 0.98 || last.sun < 0.98 || !card?.[0]) problems.push(width + ' no forest exit')
  }
  await writeFile('shade.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
