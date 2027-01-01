// The same approach, with and without the bird's colour pass.
// Keep its shadow, the falling snow, the camera and the light.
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
      const { TRAINING, RUN, PRACTICE, PIC } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      const { propVs, solidFs } = await import('/src/engine/shaders.ts')
      const { aim, masks } = await import('/tools/browser/studio.js')
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      g.start(4242, TRAINING | RUN | PRACTICE)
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
      const birds = () => {
        let first = 0
        for (let i = 0; i < 21; i++) first += g.draws[D.counts + i]
        const seen = []
        for (let i = first; i < first + g.draws[D.counts + 21]; i++) {
          const [x, y, z, scale, yaw, glow, , seed] = g.inst.subarray(i * 8, i * 8 + 8)
          if (!glow) continue
          const v = U.view
          const row = (j) => u[v + j] * x + u[v + j + 4] * y + u[v + j + 8] * z + u[v + j + 12]
          const depth = row(3),
            a = row(0) / depth,
            b = row(1) / depth
          if (depth < 3 || depth > 54 || Math.abs(a) > 0.92 || Math.abs(b) > 0.9) continue
          const size = (scale * h) / (2 * depth * u[U.basis + 3])
          seen.push({ x, y, z, scale, yaw, seed, depth, size, i, cx: 0.5 * w * (1 + a), cy: 0.5 * h * (1 + b) })
        }
        return seen
      }
      const ids = masks(r)
      if (!r.p.plumage) {
        const body = solidFs(false).replace(
          /  o = vec4\(finish.*;/,
          '  o = vec4(1.0, vMat==7.0?1.0:0.0, vMat==3.0?1.0:0.0,1.0);',
        )
        r.add({ plumage: [propVs(false), body] })
      }
      const mark = (b) => {
        const p = g.picture
        let hit = -1
        for (let j = p[PIC.close]; j < p[PIC.solid]; j += 4)
          if (p[j] === 21 && b.i >= p[j + 1] && b.i < p[j + 1] + p[j + 2]) hit = j
        if (hit < 0) throw Error('missing bird batch')
        ids.begin()
        gl.enable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.depthFunc(gl.LEQUAL)
        const batch = p.slice(hit, hit + 4)
        p[hit + 1] = b.i
        p[hit + 2] = 1
        r.batches('plumage', hit, hit + 4)
        p.set(batch, hit)
        gl.depthFunc(gl.LESS)
        ids.end()
        return { p, hit, batch }
      }
      // Move only the camera and the clock for six close views.
      const poses = (f, b, label) => {
        const stock = u.slice()
        const [x, y, z, scale] = [b.x, b.y, b.z, b.scale]
        const to = [x, y, z]
        const clock = stock[U.eye + 3]
        let t = clock
        while (Math.sin(t * 3 + b.seed * 30) < 0.8) t += 1 / 60
        const batch = (Math.floor((t * 34 + b.seed * 60) / (2 * Math.PI)) + 1) * 2 * Math.PI
        for (const [name, phase, side, up] of [
          ['rise', -0.8, 0, 0.22],
          ['top', 1.57, 0.33, 0.26],
          ['fall', 3.3, 1.32, 0.14],
          ['low', 4.72, -0.27, 0.1],
          ['back', 0.0, 2.7, 0.51],
          ['glide', null, 0, 0.32],
        ]) {
          const a = b.yaw + side
          // Widen the lens in portrait. Stepping farther uphill
          // to frame the wings can put the tripod under the snow.
          const tall = Math.max(0.42, 0.59 / (1.32 * r.aspect)),
            dist = 1.32 * scale
          const eye = [x - Math.sin(a) * dist, y + up * dist, z - Math.cos(a) * dist]
          aim(g, U, eye, to, tall, r.aspect)
          u[U.eye + 3] = (batch + phase - b.seed * 60) / 34
          if (phase === null) {
            u[U.eye + 3] = clock
            while (Math.sin(u[U.eye + 3] * 3 + b.seed * 30) > -0.8) u[U.eye + 3] += 1 / 60
          }
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
          if (gl.getError() || gl.isContextLost()) throw Error('lost bird')
          const png = canvas.toDataURL()
          mark(b)
          const px = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
          let face = 0,
            vane = 0
          for (let j = 0; j < px.length; j += 4) {
            if (px[j + 1] >= 192) face++
            if (px[j + 2] >= 192) vane++
          }
          if (!face || !vane || gl.getError()) throw Error('missing wing or head ' + label + ' ' + name)
          shots.push({ f: f + '-' + name, label, w, h, phase, png, face, vane })
          u.set(stock)
        }
      }
      const photo = (f, b, label) => {
        const half = Math.ceil(b.size * 0.52) + 2
        const x = Math.max(0, Math.floor(b.cx) - half),
          y = Math.max(0, Math.floor(b.cy) - half)
        const cw = Math.min(w - x, 2 * half),
          ch = Math.min(h - y, 2 * half)
        const read = () => {
          const a = new Uint8Array(4 * cw * ch)
          gl.readPixels(x, y, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, a)
          return a
        }
        const light = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
        const draw = () => {
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
          return read()
        }
        const full = draw()
        const png = canvas.toDataURL()
        const { p, hit, batch } = mark(b)
        const silhouette = read()
        const normal = r.batches
        r.batches = function (name, first, end) {
          if (name !== 'prop' || hit < first || hit >= end) return normal.call(r, name, first, end)
          // Omit just this instance. A second bird can pass behind it.
          normal.call(r, name, first, hit)
          for (const [a, n] of [
            [batch[1], b.i - batch[1]],
            [b.i + 1, batch[1] + batch[2] - b.i - 1],
          ]) {
            if (!n) continue
            p[hit + 1] = a
            p[hit + 2] = n
            normal.call(r, name, hit, hit + 4)
          }
          p.set(batch, hit)
          normal.call(r, name, hit + 4, end)
        }
        let empty
        try {
          empty = draw()
        } finally {
          r.batches = normal
        }
        let n = 0,
          body = 0,
          wings = 0,
          change = 0,
          behind = 0,
          fluff = 0,
          dark = 0,
          legible = 0,
          eye = 0
        for (let j = 0; j < full.length; j += 4) {
          if (silhouette[j] < 192) continue
          const bg = light(empty, j),
            fg = light(full, j),
            diff = Math.abs(bg - fg)
          n++
          change += diff
          behind += bg
          if (diff > 28) legible++
          if (silhouette[j + 1] >= 192) {
            body++
            fluff += diff
          } else if (silhouette[j + 2] >= 192) {
            wings++
            dark += diff
          } else if (fg < 100) eye++
        }
        if (gl.getError() || gl.isContextLost()) throw Error('lost picture')
        shots.push({
          f,
          label,
          d: g.hud.metres,
          depth: b.depth,
          cx: b.cx,
          cy: b.cy,
          w,
          h,
          n,
          body,
          wings,
          legible,
          eye,
          behind: behind / n,
          change: change / n,
          fluff: fluff / body,
          dark: dark / wings,
          png,
        })
      }
      // One bird at a time, from about 50 to 12 metres away.
      // Its seed stays with it as the flock changes.
      const seeks = [
        ['morning', 0.799, [255, 294, 330, 348, 363, 378, 387]],
        ['night', 0.057, [3531, 3555, 3579, 3591, 3606, 3618, 3624]],
        ['noon', 0.7298, [6531, 6558, 6582, 6594, 6609, 6621, 6630]],
      ]
      for (let f = 1; f <= 6630; f++) {
        step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
        for (const [label, seed, frames] of seeks) {
          if (!frames.includes(f)) continue
          const b = birds().find((b) => Math.abs(seed - b.seed) < 0.00005)
          if (!b) throw Error('lost bird ' + label + ' ' + f)
          photo(f, b, label)
          if (f === 378 || f === 3618 || f === 6621) poses(f, b, label)
        }
      }
      return shots
    })
    for (const { png, ...row } of frames) {
      const name = 'bird-' + width + 'x' + height + '-' + row.f
      checked.push(name)
      rows.push({ name, ...row })
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
      if (row.vane) continue
      if (!row.n || !row.body || !row.wings || row.legible < 0.44 * row.n || row.change < 30)
        problems.push(name + ' hard to see')
      if (row.label === 'noon' && row.behind < 200) problems.push(name + ' no sunlit snow')
    }
  }
  await writeFile('birds.json', JSON.stringify(rows))
  return { checked, problems }
}
