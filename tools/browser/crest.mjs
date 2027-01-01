// Follow a plunge into powder frame by frame. Separate the splash,
// the rider and the combined view before judging the contrast.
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
      const { renderer: r, game: g } = window.japow
      const { PRACTICE, M, D, U } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      const pixels = Array.from({ length: 4 }, () => new Uint8Array(canvas.width * canvas.height * 4))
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
      const read = (at) => {
        r.draw(g, 0)
        const bytes = pixels[at]
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
        return bytes
      }
      // Compare contrast with the same depth and light at the same instant.
      const diff = (a, b) => {
        let n = 0,
          light = 0,
          high = 0
        for (let i = 0; i < a.length; i += 4) {
          const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])
          if (d > 12) {
            n++
            light += d
            if (i > a.length * 0.63) high++
          }
        }
        return { n, light, high }
      }
      const shots = []
      const key = [716, 718, 720, 727, 733, 747, 10580, 10584, 10588, 10590, 11096, 11100, 11105]
      const steps = [
        ...new Set([...key, ...[718, 10580, 11096].flatMap((k) => Array.from({ length: 34 }, (_, j) => k + j - 12))]),
      ].sort((a, b) => a - b)
      let f = 0
      for (const i of steps) {
        while (f < i) {
          step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
          f++
        }
        const m = g.motion(),
          head = g.hud,
          cloud = g.draws[D.puffs],
          rider = r.drawRider
        let close = 0,
          above = 0,
          left = 0,
          right = 0
        const origin = g.uni.subarray(U.org, U.org + 3)
        const c = Math.cos(m[M.heading]),
          s = Math.sin(m[M.heading])
        // The centre of the board can be higher or lower than the
        // snow that breaks free at the nose. Read the actual grid.
        const height = (x, z) => {
          const a = g.patch
          const row = (g.uni[U.patch + 2] - z) * 2
          const j = Math.floor(row),
            k = j * 128,
            f = row - j
          const line = (i) => a[k + i] + f * (a[k + i + 128] - a[k + i])
          const col = (x - line(4098)) * 2,
            i = Math.floor(col)
          if (i < 0 || j < 0 || i > 30 || j > 30) throw Error('outside snow mesh')
          return line(i * 4) + (col - i) * (line(i * 4 + 4) - line(i * 4))
        }
        for (let j = 0; j < cloud; j++) {
          const at = j * 12
          const kind = g.puffs[at + 6]
          if (kind !== 5 || g.puffs[at + 4] > 0.16 || g.puffs[at + 7] < 0.1) continue
          const x = g.puffs[at] + origin[0] - m[M.x],
            z = g.puffs[at + 2] + origin[2] - m[M.z]
          if (x * x + z * z > 3.24) continue
          close++
          if (g.puffs[at + 1] >= height(g.puffs[at], g.puffs[at + 2])) {
            above++
            if (x * c + z * s > 0) right++
            else left++
          }
        }
        try {
          r.freshTrail = r.freshEye = true
          const full = read(0),
            png = key.includes(i) ? canvas.toDataURL() : null
          g.draws[D.puffs] = 0
          const clear = read(1)
          r.drawRider = (pass, game) => {
            if (pass !== 'rider') rider.call(r, pass, game)
          }
          const bare = read(2)
          g.draws[D.puffs] = cloud
          const alone = read(3)
          const wake = diff(full, clear),
            body = diff(full, alone),
            whole = diff(clear, bare)
          if (!whole.n || !g.uni.every(Number.isFinite) || gl.isContextLost() || gl.getError())
            throw Error('invalid picture ' + i)
          let covered = 0,
            outline = 0
          const d = (j, a, b) => Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2])
          for (let j = 0; j < full.length; j += 4) {
            const all = d(j, clear, bare)
            if (all < 45) continue
            outline++
            if (d(j, full, alone) < 0.4 * all) covered++
          }
          shots.push({
            covered,
            outline,
            i,
            cloud,
            close,
            above,
            left,
            right,
            speed: m[M.speed],
            slip: m[M.slip],
            load: m[M.normal],
            sink: head.sink,
            depth: m[M.terrain] - m[M.y],
            air: head.air,
            tumble: head.tumble,
            edge: m[M.lean],
            wake,
            body,
            whole,
            png,
          })
        } finally {
          g.draws[D.puffs] = cloud
          r.drawRider = rider
        }
      }
      return shots
    })
    for (const { png, ...r } of frames) {
      const name = 'crest-' + r.i + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (!r.outline || r.covered > 0.065 * r.outline || r.body.light < 0.9 * r.whole.light)
        problems.push(name + ' spray hid the rider')
      if (r.load > 20 && r.sink > 0.44 && r.depth > 0.5 && (!r.left || !r.right))
        problems.push(name + ' no spray at the surface')
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('crest.json', JSON.stringify(rows))
  return { checked, problems }
}
