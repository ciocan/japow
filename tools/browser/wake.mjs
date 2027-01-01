// The same change of edge on corduroy and powder. Hold the clock and
// compare the rider and the snow with each pass alone and both together.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const rows = [],
    checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    // Repeat the same load on both edges. Keep the original pictures
    // and one more from the side that throws the snow past the camera.
    for (const seed of [4242, 125, 1337, 987, 256]) for (const dir of [-1, 1]) {
      const first = seed === 4242 && dir === 1
      const keep = first || (seed === 125 && dir === -1)
      const prefix = first ? 'wake' : 'wake-' + seed + (dir === -1 ? '-left' : '-right')
      const keyOf = (name) => [prefix, name, width + 'x' + height].join('-')
      for (const soft of [false, true]) {
        const results = await page.evaluate(async ({ soft, seed, dir, first, keep }) => {
          const { aim } = await import('/tools/browser/studio.js')
          const { D, M, U, TRAINING, RUN, PRACTICE } = await import('/src/engine/module.ts')
          const { renderer: r, game: g } = window.japow
          const { gl, canvas } = r
          r.level = 0
          r.resize()
          const read = () => {
            r.draw(g, 0)
            const bytes = new Uint8Array(canvas.width * canvas.height * 4)
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
            return bytes
          }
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
          const picture = (i, close) => {
            const m = g.motion(),
              u = g.uni,
              base = u.slice()
            if (close) {
              // Keep the eye on the uphill side and level with the snow.
              const c = Math.cos(m[M.heading]),
                s = Math.sin(m[M.heading]),
                dir = Math.sign(m[M.roll]) || 1
              const at = [m[M.x] - u[U.org], m[M.y] - u[U.org + 1], m[M.z] - u[U.org + 2]]
              const eye = [at[0] + c * dir * 2.15 - s * 1.5, at[1] + 1.92, at[2] + s * dir * 2.15 + c * 1.5]
              aim(g, U, eye, [at[0] - 0.32 * s, at[1] + 0.42, at[2] + 0.32 * c], 0.51, r.aspect)
            }
            const rider = r.drawRider,
              cloud = g.draws[D.puffs],
              name = (soft ? 'powder' : 'firm') + '-' + i + (close ? '-edge' : '')
            try {
              r.freshTrail = r.freshEye = true
              const full = read(),
                png = keep ? canvas.toDataURL() : null
              g.draws[D.puffs] = 0
              const clear = read()
              r.drawRider = (pass, game) => {
                if (pass !== 'rider') rider.call(r, pass, game)
              }
              const bare = read()
              g.draws[D.puffs] = cloud
              const alone = read()
              const wake = diff(full, clear),
                body = diff(full, alone),
                whole = diff(clear, bare)
              if (!whole.n || !g.uni.every(Number.isFinite) || gl.isContextLost() || gl.getError())
                throw Error('invalid picture ' + name)
              shots.push({
                name,
                cloud,
                close,
                lean: m[M.lean],
                roll: m[M.roll],
                load: m[M.normal],
                speed: m[M.speed],
                slip: m[M.slip],
                firm: m[M.firm],
                wake,
                body,
                whole,
                png,
              })
            } finally {
              g.draws[D.puffs] = cloud
              r.drawRider = rider
              u.set(base)
            }
          }
          g.start(seed, TRAINING | RUN | PRACTICE)
          for (let j = 0; ; j++) {
            const k = g.build(64)
            if (k === -2) break
            if (k >= 0) r.strip(k, g.stage)
            if (j > 5000) throw Error('no start')
          }
          const step = (steer) => {
            const k = g.prepare()
            if (k >= 0) r.strip(k, g.stage)
            g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
          }
          step(0)
          for (let i = 0; g.hud.metres < (soft ? 262 : 30) || g.hud.air || g.hud.tumble; i++) {
            step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
            if (i > 2400) throw Error('late')
          }
          for (let i = -6; i <= 67; i++) {
            step(i < 0 ? 0 : dir * (i < 34 ? 0.85 : -0.85))
            // The fan can reach the eye just after the edge change.
            const passing = soft && [52, 54, 56, 58].includes(i)
            if (!passing && ![0, 32, 41, 49, 67].includes(i)) continue
            picture(i, false)
            if (first && innerWidth > 1000 && i !== 49 && !passing) picture(i, true)
          }
          return shots
        }, { soft, seed, dir, first, keep })
        for (const { png, ...row } of results) {
          const key = keyOf(row.name)
          rows.push({ key, seed, dir, width, height, ...row })
          checked.push(key)
          if (png) await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
          if (row.load <= 0 || Math.abs(row.firm - Number(!soft)) > 0.1) problems.push(key + ' wrong surface')
          if (row.name.includes('-41') && !(dir * row.lean > 0 && dir * row.roll < 0)) problems.push(key + ' missing swap')
          if (!row.close) {
            if (row.body.n < 0.97 * row.whole.n || row.body.light < 0.9 * row.whole.light)
              problems.push(key + ' rider lost in spray')
            if (row.wake.high > row.wake.n * 0.02) problems.push(key + ' spray across the line')
          }
        }
      }
      // Compare within a size. A slash throws a much wider fan in loose
      // powder. It must detach from the board as the new edge takes hold.
      const seen = (name) => rows.find((r) => r.key === keyOf(name)).wake.n
      if (seen('powder-32') < 1.3 * seen('firm-32')) problems.push(keyOf('powder') + ' no powder fan')
      for (const at of ['firm', 'powder']) {
        const flow = seen(at + '-32')
        if (flow < 400 || flow < seen(at + '-0') * 4) problems.push(keyOf(at) + ' no change under load')
        if (seen(at + '-41') < flow * 0.25) problems.push(keyOf(at) + ' wake gone before the edge change')
      }
    }
  }
  await writeFile('wake.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
