// Follow the rider between the trees. Count the helmet, jacket and
// board, then remove only the trees to see how much they hid.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const rows = [],
    problems = [],
    checked = []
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
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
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
      step(0)
      const u = g.uni,
        shots = []
      const { riderFs, riderVs } = await import('/src/engine/rider.ts')
      const { masks } = await import('/tools/browser/studio.js')
      const ids = masks(r)
      if (!r.p.parts) {
        const body = riderFs(false).split('  // Cloth is never flat')[0]
        const mask = body + 'o=vec4(piece==2?1.0:0.0,piece==0?1.0:0.0,piece==5?1.0:0.0,1.0);}'
        r.add({ parts: [riderVs(false), mask] })
      }
      const pixels = new Uint8Array(4 * w * h)
      const count = (clear = false) => {
        gl.enable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.depthFunc(gl.LEQUAL)
        ids.begin()
        if (clear) gl.clear(gl.DEPTH_BUFFER_BIT)
        r.drawRider('parts', g)
        ids.end()
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let head = 0,
          chest = 0,
          deck = 0
        for (let j = 0; j < pixels.length; j += 4) {
          head += pixels[j]
          chest += pixels[j + 1]
          deck += pixels[j + 2]
        }
        return [head / 255, chest / 255, deck / 255]
      }
      const shotsAt = [720, 860, 1480, 2080, 2960, 5830, 6440, 7360, 10580, 11100, 11800, 14700]
      const steps = [...new Set([...shotsAt, ...Array.from({ length: 49 }, (_, k) => 10556 + k)])].sort((a, b) => a - b)
      for (const i of steps) {
        let f = shots.length ? shots[shots.length - 1].i : 0
        while (f++ < i) step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
        r.freshTrail = r.freshEye = true
        r.draw(g, 0)
        const { tris, calls } = r
        const save = shotsAt.includes(i)
        const png = save ? canvas.toDataURL() : null
        const seen = count()
        // Keep the shadows. Skip the fir, birch and snow monster in colour.
        const actual = r.batches
        r.batches = (pass, first, end) => {
          if (pass !== 'close' && pass !== 'prop') return actual.call(r, pass, first, end)
          for (let j = first; j < end; j += 4) {
            const item = g.picture[j]
            if (item >= 6 && (item < 24 || item >= 27)) actual.call(r, pass, j, j + 4)
          }
        }
        try {
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
        } finally {
          r.batches = actual
        }
        const empty = save ? canvas.toDataURL() : null
        const open = count()
        const all = count(true)
        if (gl.getError() || gl.isContextLost()) throw Error('tree')
        const cnt = (id) => g.draws[D.counts + id]
        shots.push({
          i,
          d: g.hud.metres,
          sink: g.hud.sink,
          air: g.hud.air,
          tumble: g.hud.tumble,
          deck: [...u.slice(U.deck, U.deck + 16)],
          zone: g.hud.zone,
          sky: [...u.slice(U.sky, U.sky + 16)],
          tris,
          calls,
          counts: [cnt(0), cnt(1), cnt(2), cnt(3), cnt(4), cnt(5), cnt(24), cnt(25), cnt(26)],
          seen,
          open,
          all,
          png,
          empty,
        })
      }
      return shots
    })
    for (const { png, empty, ...r } of frames) {
      const name = 'trees-' + r.i + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
      if (empty) await writeFile('tools/shots/' + name + '-empty.png', Buffer.from(empty.split(',')[1], 'base64'))
      if (r.open[0] < 10 || r.open[1] < 20 || r.seen[0] < r.open[0] * 0.94 || r.seen[1] < r.open[1] * 0.92)
        problems.push(name + ' rider lost')
    }
  }
  await writeFile('trees.json', JSON.stringify(rows))
  return { checked, problems }
}
