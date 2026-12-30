// Count pixels covered by the near snow mesh. Compare the colour buffer
// just after drawing the deck and just after drawing the snow over it.
// Keep all the usual geometry and camera settings in the companion views.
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
      const { aim } = await import('/tools/browser/studio.js')
      const { game: g, renderer: r, U } = window.japow
      const { gl, canvas, body } = r
      const { RUN, TRAINING, RIDING, RIGHT_FOOT, FORWARD_STANCE, RIDER_FLOATS, M, JUMP, SPIN_LEFT } =
        await import('/src/engine/module.ts')
      const { POWDER_BOARD } = await import('/src/engine/mode.ts')
      r.level = 0
      r.resize()
      const start = body.ix.findIndex((i) => body.v[i * RIDER_FLOATS + 6] === 5)
      if (start <= 0 || start % 3 !== 0 || body.ix.slice(start).some((i) => body.v[i * RIDER_FLOATS + 6] !== 5))
        throw Error('deck missing')
      const w = canvas.width,
        h = canvas.height
      const mask = new Uint8Array(4 * w * h),
        snow = new Uint8Array(4 * w * h)
      const normal = r.elements
      let board = false,
        over = false
      function measure(count, first, n) {
        if (count === body.indices) {
          normal.call(this, count - start, 2 * start)
          if (!gl.getParameter(gl.FRAMEBUFFER_BINDING)) {
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, mask)
            board = true
          }
          return
        }
        normal.call(this, count, first, n)
        if (count === r.patchCount && board) {
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, snow)
          over = true
        }
      }
      const build = (n) => {
        const k = g.build(n)
        if (k >= 0) r.strip(k, g.stage)
        return k
      }
      const out = []
      const setups = [
        ['run', 0],
        ['twin', TRAINING],
        ['powder', TRAINING + POWDER_BOARD + FORWARD_STANCE + RIGHT_FOOT],
      ]
      for (const [label, setup] of setups) {
        const mode = RUN + RIDING + setup
        const first = setup & RIGHT_FOOT ? -1 : 1
        r.equip(mode)
        for (const [name, hold, back] of [
          ['flat', 0, false],
          ['switch', 0, true],
          ['nose', 3, false],
          ['tail', 2, false],
        ]) {
          if (!setup && (hold || back)) continue
          g.start(4242, mode)
          for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('unfinished mountain')
          const end = hold ? 236 : 157
          for (let i = 0; i <= end; i++) {
            build(6)
            g.frame(1 / 120, 0, i >= 120 ? hold : 0, back && i === 45 ? JUMP | SPIN_LEFT : 0, r.aspect, 330, 1)
          }
          const m = g.motion(),
            head = g.hud
          if (
            head.air ||
            head.tumble ||
            head.groom < 0.98 ||
            Math.cos(head.spin) < 0 !== back ||
            (hold && head.press < 0.98)
          )
            throw Error('not on the flat ' + label + ' ' + name)
          const b = U.rider + 16 * 12,
            u = g.uni,
            stock = u.slice()
          const point = (x, y, z) =>
            [0, 4, 8].map((row) => u[b + row] * x * first + u[b + row + 1] * y + u[b + row + 2] * z + u[b + row + 3])
          const draw = () => {
            new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
            r.freshTrail = r.freshEye = true
            r.draw(g, 1 / 120)
          }
          // The top sheet fills at least half the width in the measuring view.
          aim(g, U, point(0.05, 1.9, 0.46), point(0, 0, 0), 2 * Math.atan(0.48 / Math.min(1, r.aspect)), r.aspect)
          r.elements = measure
          board = over = false
          draw()
          if (!over || gl.getError()) throw Error('snow pass missing')
          let all = 0,
            lost = 0
          // A partially covered edge pixel changes when its uncovered
          // samples fill with snow, even when the entire deck is visible.
          // Count the interior. Leave out one pixel along the silhouette.
          const clear = (j) => mask[j] + mask[j + 1] + mask[j + 2] === 0
          for (let j = 0; j < mask.length; j += 4) {
            if (clear(j) || clear(j + 4) || clear(j - 4) || clear(j + 4 * w) || clear(j - 4 * w)) continue
            all++
            if (mask[j] !== snow[j] || mask[j + 1] !== snow[j + 1] || mask[j + 2] !== snow[j + 2]) lost++
          }
          r.elements = normal
          u.set(stock)
          if (r.aspect > 1.3) aim(g, U, point(0.18, 1.06, 2.48), point(0, 0.61, 0), 0.81, r.aspect)
          draw()
          out.push({
            name: label + '-' + name,
            roll: m[M.tilt],
            depth: m[M.compression],
            all,
            lost,
            png: canvas.toDataURL(),
          })
          u.set(stock)
        }
      }
      return out
    })
    for (const { png, name, ...sample } of frames) {
      const key = 'contact-' + name + '-' + width + 'x' + height
      rows.push({ key, ...sample })
      if (sample.all < 1000 || sample.lost > sample.all * 0.035) problems.push({ key, ...sample })
      await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
      checked.push(key)
    }
  }
  await writeFile('tools/shots/contact.json', JSON.stringify(rows))
  return { checked, problems }
}
