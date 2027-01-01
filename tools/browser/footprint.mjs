// A pixel on a distant slope can span a whole branch shadow. Check the
// moving picture against sixteen depth comparisons spread over that pixel.
// Readbacks and the extra programs stay in this test.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = [],
    rows = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
    if (!location.search.includes('broken')) return
    const proto = WebGL2RenderingContext.prototype,
      set = proto.texParameteri
    proto.texParameteri = function (target, name, value) {
      if (name === this.TEXTURE_COMPARE_FUNC && value === this.LEQUAL) value = this.NEVER
      set.call(this, target, name, value)
    }
  })
  for (const method of ['normal', 'broken']) {
    await page.goto('http://localhost:4173/?practice&' + method)
    await page.waitForFunction(() => window.japow, null, { polling: 100 })
    const manual = await page.evaluate(async () => {
      const { STRIP_VS, stripFs } = await import('/src/engine/shaders.ts')
      const { renderer: r } = window.japow
      const programs = {}
      const names = ['strip', 'near']
      const play = names.map((k) => r.p[k])
      for (const name of names) {
        // Keep the same light, depth map, scene and player shadow. Replace
        // just the ground's shadow under the trees.
        const source = stripFs(name === 'near')
        const a = source.indexOf('#else', source.indexOf('#ifdef PATCH'))
        const b = source.indexOf('#ifdef NEAR', a)
        if (a < 0 || b <= a) throw Error('Missing ground shader')
        const version = (code) => [
          STRIP_VS,
          source.slice(0, a) +
            '#else\n' +
            code +
            '\nif (edge < 0.98) s = mix(amount, baked, smoothstep(0.72, 0.98, edge));\n' +
            source.slice(b),
        ]
        programs['centre' + name] = version('float amount = shadow1(q);')
        programs['grid' + name] = version(`
        vec3 dx = dFdx(q), dy = dFdy(q);
        float amount = 0.0;
        for (int i = 0; i < 4; i++) {
          for (int j = 0; j < 4; j++) {
            vec3 p = q + dx * (float(i) * 0.25 - 0.375) + dy * (float(j) * 0.25 - 0.375);
            amount += shadow1(p) * 0.0625;
          }
        }
      `)
      }
      r.add(programs)
      window.shade = (kind) =>
        names.forEach((key, i) => {
          r.p[key] = kind ? r.p[kind + key] : play[i]
        })
      return r.manualDepth
    })
    if (manual !== (method === 'broken')) throw Error('Wrong shadow map filtering')
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 900],
      [390, 699],
      [844, 280],
    ]) {
      await page.setViewportSize({ width, height })
      const size = method + '-' + width + 'x' + height
      const { frames, shots } = await page.evaluate(async () => {
        const { game: g, renderer: r, step, begin } = window.japow
        const { RIDING } = await import('/src/engine/module.ts')
        r.level = 0
        r.resize()
        const { gl, canvas } = r
        const { width: w, height: h } = canvas
        const bytes = () => new Uint8Array(4 * w * h)
        const grid = bytes(),
          centre = bytes(),
          play = bytes()
        const shots = {}
        const frames = []
        const read = (kind, data, i) => {
          window.shade(kind)
          r.draw(g, 0)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
          if (gl.getError() || gl.isContextLost()) throw Error('Lost shadow map')
          if (i === 28) shots[kind || 'play'] = canvas.toDataURL('image/png').split(',')[1]
        }
        const compare = () => {
          const last = new Int16Array(grid.length)
          return (src) => {
            let error = 0,
              change = 0
            for (let j = 0; j < grid.length; j += 4) {
              for (let k = j; k < j + 3; k++) {
                const d = src[k] - grid[k]
                error += Math.abs(d)
                if (frames.length) change += Math.abs(d - last[k])
                last[k] = d
              }
            }
            return { error, change }
          }
        }
        const single = compare(),
          actual = compare()
        begin(RIDING, 4242)
        for (let i = 0; i <= 32; i++) {
          step(1 / 60)
          r.draw(g, 1 / 60)
          if (i < 25) continue
          read('grid', grid, i)
          read('centre', centre, i)
          read('', play, i)
          frames.push({ i, single: single(centre), actual: actual(play) })
        }
        return { frames, shots }
      })
      for (const [kind, png] of Object.entries(shots))
        await writeFile('tools/shots/shadow-' + kind + '-' + size + '.png', Buffer.from(png, 'base64'))
      const sum = (view, key) => frames.reduce((s, f) => s + f[view][key], 0)
      for (const key of ['error', 'change']) {
        const base = sum('single', key),
          now = sum('actual', key)
        if (!(base > 0 && now < base / 2)) problems.push({ size, key, base, now })
      }
      for (const frame of frames) checked.push(size + '-' + frame.i)
      rows.push({ size, frames })
    }
  }
  await writeFile('shadow.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
