// The simulator can return black for every hardware depth comparison,
// even with a complete shadow map. Reproduce that failure on the desktop.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = [],
    rows = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
    const skip = location.search.includes('broken')
    if (!skip) return
    const proto = WebGL2RenderingContext.prototype,
      set = proto.texParameteri
    proto.texParameteri = function (target, name, value) {
      if (name === this.TEXTURE_COMPARE_FUNC && value === this.LEQUAL) value = this.NEVER
      set.call(this, target, name, value)
    }
  })
  const compare = new Map()
  for (const kind of ['normal', 'broken']) {
    await page.goto('http://localhost:4173/?practice&' + kind)
    await page.waitForFunction(() => window.japow, null, { polling: 100 })
    for (const [width, height] of [
      [390, 699],
      [844, 280],
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      const size = width + 'x' + height
      await page.setViewportSize({ width, height })
      const { shots, method } = await page.evaluate(
        async (reference) => {
          const { game, renderer: r, begin, step } = window.japow
          const { RIDING } = await import('/src/engine/module.ts')
          r.level = 0
          r.resize()
          const { gl, canvas } = r,
            { width: w, height: h } = canvas
          const pixels = new Uint8Array(4 * w * h)
          const read = gl.readPixels.bind(gl)
          gl.readPixels = () => {
            throw Error('A frame waited for a pixel from the GPU')
          }
          const shots = []
          const scratch = document.createElement('canvas')
          scratch.width = w
          scratch.height = h
          const ctx = scratch.getContext('2d', { willReadFrequently: true })
          begin(RIDING, 4242)
          for (let i = 0; i < 66; i++) {
            step(1 / 60)
            r.draw(game, 1 / 60)
            if (i !== 14 && i !== 30 && i !== 65) continue
            read(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
            if (gl.getError() || gl.isContextLost()) throw Error('lost image')
            const png = canvas.toDataURL()
            const sun = []
            // The rider casts a shadow to the left. The strip to the
            // right of the rider stays in direct sun before the first gate.
            for (const row of [0.07, 0.15, 0.28, 0.36, 0.46]) {
              let bright = 0,
                n = 0
              for (let x = Math.floor(w * 0.63); x < w * 0.78; x += 2) {
                if (pixels[(Math.floor(h * row) * w + x) * 4] >= 160) bright++
                n++
              }
              sun.push(Math.round((100 * bright) / n))
            }
            // The rider needs a shadow too. Count blue pixels on the snow
            // to the left of the boots, well below the horizon.
            let shade = 0
            for (let y = 0; y < 0.32 * h; y++)
              for (let x = 0; x < w * 0.4; x++) {
                const o = 4 * (y * w + x)
                if (pixels[o] < 125 && pixels[o + 2] > pixels[o] + 40) shade++
              }
            let mean = 0,
              changed = 0
            if (reference) {
              const pic = new Image()
              pic.src = reference[shots.length]
              await pic.decode()
              ctx.drawImage(pic, 0, 0)
              const a = ctx.getImageData(0, 0, w, h).data
              let sum = 0,
                bad = 0
              for (let y = 0; y < h; y++)
                for (let x = 0; x < w; x++) {
                  const src = (x + y * w) * 4,
                    dst = (x + (h - 1 - y) * w) * 4
                  const d = Math.max(
                    Math.abs(pixels[src] - a[dst]),
                    Math.abs(pixels[src + 1] - a[dst + 1]),
                    Math.abs(pixels[src + 2] - a[dst + 2]),
                  )
                  sum += d
                  if (d > 15) bad++
                }
              mean = sum / (w * h)
              changed = bad / (w * h)
            }
            shots.push({ png, mean, changed, shade, sun, i })
          }
          gl.readPixels = read
          return { shots, method: r.manualDepth }
        },
        compare.get(size) || null,
      )
      if (kind === 'normal')
        compare.set(
          size,
          shots.map((s) => s.png),
        )
      for (const { png, i, mean, changed, shade, sun } of shots) {
        const label = kind + '-' + i + '-' + size
        const row = { label, method, mean, changed, shade, sun }
        rows.push(row)
        if (Math.min(...sun) < 65 || shade < 100 || mean > 1 || changed > 0.005 || (kind === 'broken' && !method))
          problems.push(row)
        if (i === 65) await writeFile('tools/shots/sun-' + label + '.png', Buffer.from(png.split(',')[1], 'base64'))
        checked.push(label)
      }
    }
  }
  await writeFile('tools/shots/sun.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
