// Reproject the same grain of snow into the previous chase frame. Measure
// the brightness change where the patch is visible in both pictures.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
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
    const results = await page.evaluate(async () => {
      const { game: g, renderer: r, U } = window.japow
      const { gl, canvas } = r
      const { RUN, TRAINING, PRACTICE } = await import('/src/engine/module.ts')
      const { PATCH_FS, PATCH_VS } = await import('/src/engine/shaders.ts')
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      if (!r.p.nearDepth) {
        // Read back depth only where there is no moving shadow. A shadow
        // crossing a fixed point should change its brightness.
        const source = PATCH_FS.replace('vec3 shadeSnow(', 'float direct;\nvec3 shadeSnow(')
          .replace('  // Light enters snow', '  direct=s;\n  // Light enters snow')
          .replace(
            /  o = vec4\(finish\(snow\).*;/,
            `
            float z=round(dot(vP-eye.xyz,camF.xyz)*2048.0);
            if(direct<0.995||vL.w<0.98||length(vP.xz-uRider.xz)<1.9||z>=65536.0)discard;
            o=vec4(floor(z/256.0),mod(z,256.0),vG.x<0.2?255.0:128.0,255.0)/255.0;`,
          )
        if (!source.includes('direct=s;') || !source.includes('65536.0')) throw Error('missing depth pass')
        r.add({ nearDepth: [PATCH_VS, source] })
      }
      g.start(4242, TRAINING | PRACTICE | RUN)
      for (let i = 0; ; i++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (i > 5000) throw Error('no snow')
      }
      const step = (steer) => {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      }
      const pixels = () => {
        const a = new Uint8Array(4 * w * h)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
        return a
      }
      const { masks } = await import('/tools/browser/studio.js')
      const ids = masks(r)
      function depth() {
        ids.begin()
        gl.disable(gl.BLEND)
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LEQUAL)
        const off = gl.getUniform(r.p.patch.p, r.p.patch.u.uOffset)
        const z = r.use('nearDepth')
        gl.uniform2iv(z.uOffset, off)
        gl.bindVertexArray(r.patchVao)
        r.elements(r.patchCount)
        gl.depthFunc(gl.LESS)
        ids.end()
        const data = pixels()
        if (gl.getError() || gl.isContextLost()) throw Error('lost picture')
        return data
      }
      const light = (a, i) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722
      const count = new Uint32Array(256)
      const compare = (curr, prev) => {
        const u = curr.u,
          B = U.basis,
          E = U.eye,
          O = U.org,
          m = prev.u
        const base = [0, 1, 2].map((j) => u[E + j] + (u[O + j] - m[O + j]))
        const id = curr.id,
          old = prev.id
        const v = U.view
        let n = 0,
          flicker = 0,
          total = 0
        for (let y = 1; y < h; y += 4)
          for (let x = 1; x < w; x += 4) {
            const j = (y * w + x) * 4
            if (id[j + 2] !== 255 && id[j + 2] !== 128) continue
            const dist = (id[j] * 256 + id[j + 1]) / 2048
            const rx = (((x + 0.5) * 2) / w - 1) * u[B + 3] * u[B + 7],
              ry = (((y + 0.5) * 2) / h - 1) * u[B + 3]
            const X = base[0] + dist * (u[B + 8] + rx * u[B] + ry * u[B + 4])
            const Y = base[1] + dist * (u[B + 9] + rx * u[B + 1] + ry * u[B + 5])
            const Z = base[2] + dist * (u[B + 10] + rx * u[B + 2] + ry * u[B + 6])
            const z = m[v + 3] * X + m[v + 7] * Y + m[v + 11] * Z + m[v + 15]
            const a = ((m[v] * X + m[v + 4] * Y + m[v + 8] * Z + m[v + 12]) / z + 1) * w * 0.5 - 0.5
            const b = ((m[v + 1] * X + m[v + 5] * Y + m[v + 9] * Z + m[v + 13]) / z + 1) * h * 0.5 - 0.5
            if (a < 0 || b < 0 || a >= w - 1 || b >= h - 1 || z <= 0) continue
            const i = (Math.floor(b) * w + Math.floor(a)) * 4
            const c = id[j + 2]
            if (old[i + 2] !== c || old[i + 6] !== c || old[i + 4 * w + 2] !== c || old[i + 4 * w + 6] !== c) continue
            if (Math.abs((old[i] * 256 + old[i + 1]) / 2048 - z) > 0.1) continue
            const s = a % 1,
              t = b % 1
            const l = prev.rgb
            const top = (1 - s) * light(l, i) + s * light(l, i + 4)
            const bottom = (1 - s) * light(l, i + 4 * w) + s * light(l, i + 4 * w + 4)
            const delta = Math.abs(light(curr.rgb, j) - ((1 - t) * top + t * bottom))
            count[Math.round(delta)]++
            n++
            total += delta
            if (delta > 15) flicker++
          }
        return { n, total, flicker }
      }
      step(0)
      const trial = []
      for (const d of [35, 262, 780, 1080, 1330]) {
        const follow = () => step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
        for (let i = 0; g.hud.metres < d || g.hud.air || g.hud.tumble; i++) {
          follow()
          if (i > 3300) throw Error('short run')
        }
        count.fill(0)
        let prev,
          n = 0,
          total = 0,
          flicker = 0,
          worst = 0
        const photos = []
        r.freshTrail = r.freshEye = true
        for (let i = 0; i < 31; i++) {
          follow()
          r.draw(g, 1 / 60)
          if (i === 0 || i === 15 || i === 30) photos.push({ i, png: canvas.toDataURL() })
          const curr = { u: g.uni.slice(), rgb: pixels(), id: depth() }
          if (prev) {
            const row = compare(curr, prev)
            n += row.n
            total += row.total
            flicker += row.flicker
            worst = Math.max(worst, row.flicker / Math.max(1, row.n))
          }
          prev = curr
        }
        const quantile = (q) => {
          let sum = 0
          return count.findIndex((k) => (sum += k) >= q * n)
        }
        trial.push({
          d,
          n,
          mean: total / n,
          p95: quantile(0.95),
          p99: quantile(0.99),
          p999: quantile(0.999),
          flicker: flicker / n,
          worst,
          photos,
        })
      }
      return trial
    })
    for (const { photos, ...row } of results) {
      const name = 'snow-' + row.d + '-' + width + 'x' + height
      checked.push(name)
      for (const { i, png } of photos)
        await writeFile('tools/shots/' + name + '-' + i + '.png', Buffer.from(png.split(',')[1], 'base64'))
      if (row.n < 5000) problems.push(name + ' lost surface')
      if (row.p99 > 12 || row.p999 > 22 || row.worst > 0.006) problems.push(name + ' unstable texture')
      rows.push({ name, ...row })
    }
  }
  await writeFile('motion.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
