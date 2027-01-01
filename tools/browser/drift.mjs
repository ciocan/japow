// Recover the wind from the moving box of flakes. Follow the spray
// through the same turn in world space, even when the origin moves.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = [],
    rows = []
  page.on('pageerror', (error) => problems.push(error.message))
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
      const { game: g, renderer: r } = window.japow
      const { U, D, M, PIC, OTHER_PUFFS, TRAINING, RUN, PRACTICE } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      g.start(4242, TRAINING | RUN | PRACTICE)
      for (let i = 0; ; i++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (i > 5000) throw Error('short mountain')
      }
      const dt = 1 / 60
      const step = (steer) => {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        g.frame(dt, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      }
      step(0)
      for (let i = 0; g.hud.metres < 304 || g.hud.air || g.hud.tumble; i++) {
        if (i > 2400) throw Error('no powder')
        step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
      }
      const read = () => {
        const bytes = new Uint8Array(canvas.width * canvas.height * 4)
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
        return bytes
      }
      let last = new Map(),
        box = [],
        air = []
      const frames = []
      const guest = g.reserve(OTHER_PUFFS * 12 * 4)
      r.freshTrail = r.freshEye = true
      for (let i = -6; i <= 51; i++) {
        step(i < 0 ? 0 : i < 34 ? 0.85 : -0.85)
        if (i < 10) continue
        r.draw(g, dt)
        const m = g.motion(),
          u = g.uni,
          p = g.puffs.subarray(0, g.draws[D.puffs] * 12)
        // The flakes wrap every 18 metres in both horizontal directions.
        const at = [0, 2].map((k) => u[U.org + k] + u[U.eye + k] - 18 * g.picture[PIC.cam + k])
        const wind = at.map((v, k) => {
          const d = v - (box[k] ?? v)
          return (d - Math.round(d / 18) * 18) / dt
        })
        box = at
        // A second rider lands just ahead. Check that pool separately
        // without a live connection or drawing over the player's turn.
        const other = new Float32Array(g.e.memory.buffer, guest, OTHER_PUFFS * 12)
        if (i === 10 || i === 34) {
          other.set([m[M.x], m[M.y] - 1, m[M.z] - 5, 0, 0, -12, 1, 0, 0, 0, 0])
          g.e.jp_other_snow(g.state, guest, 11, dt, 2)
        }
        const others = g.e.jp_other_puffs(g.state, dt, guest, other.length)
        const now = new Map()
        const groups = Array.from({ length: 4 }, () => ({ n: 0, pull: 0, miss: 0 }))
        for (const [pool, data] of [p, other.subarray(0, others * 12)].entries()) {
          for (let j = 0; j < data.length; j += 12) {
            const kind = data[j + 6]
            if (kind > 1) continue
            const id = pool + data[j + 5],
              x = data[j] + u[U.org],
              z = data[j + 2] + u[U.org + 2],
              old = last.get(id)
            const a = { x, z }
            now.set(id, a)
            if (!old) continue
            a.vx = (x - old.x) / dt
            a.vz = (z - old.z) / dt
            if (old.vx === undefined) continue
            // The change in speed should point into the relative wind.
            const dx = (wind[0] + air[0]) / 2 - old.vx,
              dz = (wind[1] + air[1]) / 2 - old.vz,
              speed = Math.hypot(dx, dz)
            if (speed < 2) continue
            const ax = a.vx - old.vx,
              az = a.vz - old.vz,
              group = groups[pool * 2 + kind]
            group.n++
            group.pull += (ax * dx + az * dz) / (speed * speed)
            group.miss = Math.max(group.miss, Math.abs(ax * dz - az * dx) / speed)
          }
        }
        last = now
        air = wind
        if (i < 12) continue
        let png = null,
          visible = 0
        if ([12, 22, 32, 42, 51].includes(i)) {
          const full = read()
          png = canvas.toDataURL()
          // Keep the chips and the sheet. Remove only the fine mist.
          for (let j = 0; j < p.length; j += 12) if (p[j + 6] === 0) p[j + 7] = 0
          r.draw(g, 0)
          const bare = read()
          for (let j = 0; j < full.length; j += 4) {
            const d =
              Math.abs(full[j] - bare[j]) + Math.abs(full[j + 1] - bare[j + 1]) + Math.abs(full[j + 2] - bare[j + 2])
            if (d > 12) visible++
          }
        }
        if (gl.isContextLost() || gl.getError()) throw Error('invalid picture ' + i)
        frames.push({ i, wind, groups, visible, png })
      }
      return frames
    })
    for (const { png, ...frame } of frames) {
      const key = 'drift-' + frame.i + '-' + width + 'x' + height
      if (frame.groups.some((g) => !(g.miss < 0.005))) problems.push(key + ' spray left the wind')
      if (png) await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
      rows.push({ key, ...frame })
      checked.push(key)
    }
    const speed = frames.map((f) => Math.hypot(...f.wind))
    if (Math.max(...speed) - Math.min(...speed) < 0.25) problems.push(width + ' steady wind')
    if (!frames.some((f) => f.visible > 32)) problems.push(width + ' no mist in view')
    for (const pool of [0, 1]) {
      const [mist, chip] = [0, 1].map((kind) => {
        const samples = frames.map((f) => f.groups[pool * 2 + kind])
        const n = samples.reduce((sum, g) => sum + g.n, 0)
        if (n < 30) problems.push(width + ' too little spray')
        return samples.reduce((sum, g) => sum + g.pull, 0) / n
      })
      if (!(chip > 0 && mist > 2 * chip)) problems.push(width + ' chips blew away with the mist')
    }
  }
  await writeFile('drift.json', JSON.stringify(rows))
  return { checked, problems }
}
