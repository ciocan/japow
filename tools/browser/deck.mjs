// The same physical board seen from above. Leave the boots off for
// this comparison so a change of stance cannot hide part of the top.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    samples = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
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
      const { RUN, PRACTICE, TRAINING, RIGHT_FOOT, POWDER_NOSE, TAPERED_TAIL, RIDER_FLOATS } =
        await import('/src/engine/module.ts')
      const { game: g, renderer: r, U } = window.japow
      const { gl, canvas, body } = r
      const start = body.ix.findIndex((i) => body.v[i * RIDER_FLOATS + 6] === 5)
      if (start <= 0 || start % 3 !== 0 || body.ix.slice(start).some((i) => body.v[i * RIDER_FLOATS + 6] !== 5))
        throw Error('missing deck')
      const elements = r.elements
      r.elements = function (count, first, n) {
        if (count === body.indices) return elements.call(this, count - start, start * 2)
        return elements.call(this, count, first, n)
      }
      r.level = 0
      r.resize()
      const mode = RUN + PRACTICE + TRAINING
      g.start(4242, mode)
      const build = (n) => {
        const k = g.build(n)
        if (k >= 0) r.strip(k, g.stage)
        return k
      }
      for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('unfinished mountain')
      for (let i = 0; i < 155; i++) {
        build(6)
        g.frame(1 / 60, 0, 0, 0, r.aspect, 330, 1)
      }
      const u = g.uni,
        b = U.rider + 16 * 12
      const stock = u.slice()
      // Lift the board clear of the tracks. Both passes see the same surface.
      for (let i = 0; i < 3; i++) u[b + 12 * i + 7] += 0.22
      const point = (x, y, z) =>
        [0, 4, 8].map((row) => u[b + row] * x + u[b + row + 1] * y + u[b + row + 2] * z + u[b + row + 3])
      aim(g, U, point(0.44, 1, 0.41), point(0.44, 0, 0), r.aspect < 1 ? 0.89 : 0.51, r.aspect)
      const pose = u.slice()
      const pairs = []
      for (const shape of [0, POWDER_NOSE + TAPERED_TAIL]) {
        const shots = []
        let before,
          changed = 0,
          dark = 0
        for (const right of [false, true]) {
          r.equip(mode + shape + (right ? RIGHT_FOOT : 0))
          u.set(pose)
          // The rider faces the other way. Swap tip and tail, keeping
          // their positions and the direction of the nose in the world.
          if (right)
            for (let i = 0; i < 3; i++)
              for (let k = 0; k < 12; k++) u[b + i * 12 + k] = pose[b + (i ? 3 - i : 0) * 12 + k] * (k % 2 ? 1 : -1)
          new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
          r.freshTrail = r.freshEye = true
          r.draw(g, 1 / 60)
          const w = canvas.width,
            h = canvas.height
          const pixels = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          if (gl.isContextLost() || gl.getError()) throw Error('deck comparison')
          if (!right) before = pixels
          else
            for (let j = 0; j < pixels.length; j += 4) {
              if (pixels[j + 2] > pixels[j] + 30 && pixels[j] < 100) dark++
              if (
                Math.abs(pixels[j] - before[j]) > 5 ||
                Math.abs(pixels[j + 1] - before[j + 1]) > 5 ||
                Math.abs(pixels[j + 2] - before[j + 2]) > 5
              )
                changed++
            }
          shots.push(canvas.toDataURL())
        }
        pairs.push({ shots, shape, changed, dark, pixels: canvas.width * canvas.height })
      }
      r.elements = elements
      u.set(stock)
      r.equip(mode)
      return pairs
    })
    for (const { shots, shape, changed, dark, pixels } of frames) {
      const label = (shape ? 'taper' : 'twin') + '-' + width + 'x' + height
      samples.push({ label, changed, dark, pixels })
      if (dark < pixels * 0.02 || changed > pixels * 0.0005) problems.push({ label, changed, dark, pixels })
      for (const [i, png] of shots.entries()) {
        const key = 'deck-' + (i ? 'right' : 'left') + '-' + label
        checked.push(key)
        await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
      }
    }
  }
  await writeFile('tools/shots/deck.json', JSON.stringify(samples))
  return { checked, problems }
}
