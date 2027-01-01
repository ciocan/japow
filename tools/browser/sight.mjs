// Count the pixels of the pipe from the ordinary chase camera.
// Compare identical frames with the rider, then the pipe, hidden.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const sizes = [
    [390, 844],
    [844, 390],
    [390, 699],
    [844, 280],
    [1440, 900],
  ]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const frames = await page.evaluate(async () => {
      const { D } = await import('/src/engine/module.ts')
      const { game: g, renderer: r, U } = window.japow
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      const build = (n) => {
        const k = g.build(n)
        if (k >= 0) r.strip(k, g.stage)
        return k
      }

      // Compare in world metres. Crossing a strip moves the local origin.
      const camera = (u) => {
        const mat = u.subarray(U.view, U.view + 16)
        const eye = [0, 1, 2].map((k) => u[U.eye + k] + u[U.org + k])
        const f = [mat[3], mat[7], mat[11]]
        const roll = Math.atan2(
          -mat[4] / Math.hypot(mat[0], mat[4], mat[8]),
          mat[5] / Math.hypot(mat[1], mat[5], mat[9]),
        )
        return { eye, f, roll }
      }
      const sub = (p, q, dt = 1) => p.map((x, k) => (x - q[k]) / dt)
      const degrees = 180 / Math.PI
      const angle = (a, b) => 2 * degrees * Math.asin(Math.min(1, Math.hypot(...sub(a, b)) * 0.5))
      const { approaches, fullApproach } = await import('/tests/rail.ts')
      const { Recorder } = await import('/src/engine/recording.ts')
      const rec = (window.pipeTape ??= new Recorder(g))
      const routes = (window.railRoutes ??= approaches.map(([seed, k, p, q]) => {
        const at = (k - 1) * 60 + 27.2
        const { mode, marks, moves, how, paid } = fullApproach(g, rec, seed, p, q, at)
        if (!marks.entry || marks.paid !== marks.land || how || paid < 9) throw Error('did not ride the pipe ' + seed)
        return { seed, at, mode, marks, moves }
      }))
      const w = canvas.width,
        h = canvas.height,
        shots = [],
        motion = []
      const pixels = () => {
        r.draw(g, 0)
        const p = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p)
        return p
      }
      const count = (a, b) => {
        let seen = 0
        for (let j = 0; j < a.length; j += 4) {
          if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 12) seen++
        }
        return seen
      }
      for (const { seed, mode, at, marks, moves } of routes) {
        let lastEye = null,
          lastSpeed = null
        g.start(seed, mode)
        for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('no start')
        for (const [i, [push, hold, flags, time]] of moves.entries()) {
          const strip = g.prepare()
          if (strip >= 0) r.strip(strip, g.stage)
          g.frame(time, push, hold, flags, r.aspect, r.quality.far, r.quality.detail)
          const left = marks.entry - i
          if (left < -75) break
          if (left > 185) continue
          const c = camera(g.uni)
          const velocity = lastEye ? sub(c.eye, lastEye.eye, time) : null
          const acceleration = lastSpeed ? Math.hypot(...sub(velocity, lastSpeed, time)) : 0
          const turn = lastEye ? angle(c.f, lastEye.f) / time : 0
          // Track the actual board and helmet from the pose matrices.
          const locate = (bone, height, z = 0) => {
            const u = g.uni,
              b = U.rider + 12 * bone
            const pt = [0, 4, 8].map((j) => u[b + j + 3] + height * u[b + j + 1] + z * u[b + j + 2])
            const row = (j) =>
              u[U.view + j] * pt[0] + u[U.view + j + 4] * pt[1] + u[U.view + j + 8] * pt[2] + u[U.view + j + 12]
            return [0.5 + (row(0) / row(3)) * 0.5, 0.5 - (row(1) / row(3)) * 0.5]
          }
          motion.push({
            seed,
            i,
            left,
            time,
            ...c,
            roll: c.roll * degrees,
            acceleration,
            turn,
            head: locate(2, 1.58, -0.01),
            feet: locate(16, 0),
          })
          lastEye = c
          lastSpeed = velocity
          if (![90, 75, 60, 50, 45, 40, 35, 30, 25, 20, 15].includes(left)) continue
          let index = 0
          for (let j = 0; j < 27; j++) index += g.draws[D.counts + j]
          const last = index + g.draws[D.counts + 27] + g.draws[D.counts + 28] + g.draws[D.counts + 29]
          for (; index < last; index++) if (Math.abs(g.inst[index * 8 + 2] + g.uni[U.org + 2] + at + 60) < 0.01) break
          if (index >= last) throw Error('missing pipe ' + seed + ' ' + left)
          r.freshTrail = r.freshEye = true
          const shown = pixels()
          const png = [90, 35, 15].includes(left) || seed === 4242 ? canvas.toDataURL() : null
          const k = index * 8 + 3,
            scale = g.inst[k],
            rider = r.drawRider
          let visible, open, ink
          try {
            const dye = g.uni.slice(U.dye, U.dye + 4)
            if (
              Math.hypot(dye[0] - g.inst[k - 3], dye[1] - g.inst[k - 1]) > 0.01 ||
              Math.hypot(dye[2] - Math.cos(g.inst[k + 1]), dye[3] + Math.sin(g.inst[k + 1])) > 0.0001
            )
              throw Error('mark off line')
            g.uni.fill(0, U.dye, U.dye + 4)
            ink = count(shown, pixels())
            g.uni.set(dye, U.dye)
            g.inst[k] = 0
            visible = count(shown, pixels())
            r.drawRider = (pass, game) => {
              if (pass !== 'rider') rider.call(r, pass, game)
            }
            const bare = pixels()
            g.inst[k] = scale
            open = count(bare, pixels())
          } finally {
            r.drawRider = rider
            g.inst[k] = scale
          }
          if (!g.uni.every(Number.isFinite) || gl.isContextLost() || gl.getError()) throw Error('invalid frame')
          shots.push({ seed, left, frame: i, visible, open, ink, w, h, png })
        }
      }
      // Starting well before the first feature must clear the dye.
      g.start(routes[0].seed, routes[0].mode)
      for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('no reset')
      g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      if (g.uni[U.dye + 2] || g.uni[U.dye + 3]) throw Error('mark after reset')
      return { shots, motion }
    })
    await writeFile('motion-' + width + 'x' + height + '.json', JSON.stringify(frames.motion))
    for (const pose of frames.motion) {
      const { seed, left, head, feet, acceleration, turn, roll } = pose
      const tag = [width, height, seed, left].join('/')
      // Include the complete approach, balance and ride off. The landing
      // impulse reaches the camera once the rider drops off the end.
      const inside = ([x, y]) => x >= 0.08 && x <= 0.92 && y >= 0.1 && y <= 0.82
      if (!inside(head) || !inside(feet)) problems.push('rider cut off ' + tag)
      if (!(turn <= 60 && Math.abs(roll) <= 8)) problems.push('camera turn ' + tag)
      if (left <= 120 && left >= -18 && !(acceleration <= 75)) problems.push('camera kick ' + tag)
    }
    for (const { png, ...m } of frames.shots) {
      const name = 'sight-' + m.seed + '-' + m.left + '-' + width + 'x' + height
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
      report.push({ name, ...m })
      checked.push(name)
      if (!(m.ink >= 35)) problems.push(name + ' mark missing ' + m.ink)
      if (m.visible < 6 || m.visible < 0.5 * m.open) problems.push(name + ' ' + m.visible + '/' + m.open)
    }
  }
  await writeFile('sight.json', JSON.stringify(report, null, 2))
  return { checked, problems }
}
