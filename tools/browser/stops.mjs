// A real key or the left thumb brings the board across the slope.
// Compare the game lens with the view from the side of the same stop.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  const session = await page.context().newCDPSession(page)
  const finger = (type, x, y) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ id: 1, x, y }] })
  const keys = page.keyboard
  const play = (n, name = '') => page.evaluate((p) => window.runStop(...p), [n, name])
  const take = (phase) => page.evaluate((a) => window.poses(a), phase)
  const dims = [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]
  for (const [width, height] of dims) {
    await page.setViewportSize({ width, height })
    await page.goto('http://localhost:4173/?practice')
    await page.waitForSelector('#app[data-screen=title] #go')
    await keys.press('Enter')
    await page.waitForFunction(() => window.japow.game.hud.mode === 1 && window.japow.game.hud.clock > 0.4)
    await page.evaluate(async () => {
      const frame = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = () => 0
      await new Promise((resolve) => frame(() => frame(resolve)))
      const { begin, game: g, renderer: r, input, step, U, D } = window.japow
      const { M, E, RIDING, RIGHT_FOOT, GRAB } = await import('/src/engine/module.ts')
      const { aim } = await import('/tools/browser/studio.js')
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      const real = input.take.bind(input)
      let held = 0,
        flight = 0
      input.take = (dt) => {
        const c = real(dt)
        if (c.hold === 2 && c.flags === GRAB) held++
        return c
      }
      window.runStop = (n, name) => {
        if (name) {
          input.clear()
          begin(RIDING + (name === 'right' ? RIGHT_FOOT : 0), 4242)
          held = 0
          flight = 0
        }
        for (let i = 0; i < n; i++) {
          step(1 / 60)
          flight = Math.max(flight, g.hud.air)
          if (g.hud.tumble || g.hud.grind || g.events.some(([e]) => e === E.butter))
            throw Error('failed to stay on both feet')
        }
        return { held, flight, air: g.hud.air, spin: g.hud.spin, speed: g.hud.speed }
      }
      const read = () => {
        r.draw(g, 0)
        const a = new Uint8Array(canvas.width * canvas.height * 4)
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, a)
        return a
      }
      const diff = (a, b) => {
        let n = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++
        return n
      }
      window.poses = (phase) => {
        const u = g.uni,
          copy = u.slice(),
          m = g.motion()
        const out = []
        const board = U.rider + 16 * 12
        const joint = (b, x, y, z) =>
          [0, 4, 8].map((row) => {
            const j = U.rider + 12 * b + row
            return u[j + 3] + u[j] * x + u[j + 1] * y + u[j + 2] * z
          })
        const at = joint(16, 0, 0, 0)
        const head = joint(2, 0, 1.56, 0)
        const points = [
          head,
          joint(0, 0, 0.893, 0),
          joint(17, 0.78, 0.05, 0),
          joint(18, -0.78, 0.05, 0),
          joint(4, 0.532, 0.974, 0.178),
          joint(6, -0.532, 0.974, 0.178),
        ]
        const n = [m[M.nx], m[M.ny], m[M.nz]]
        const dot = (i) => n.reduce((a, x, k) => a + x * u[board + i + 4 * k], 0)
        const edge = -Math.atan2(dot(2), dot(1))
        const rider = r.drawRider
        const cloud = g.draws[D.puffs]
        try {
          for (const lens of ['chase', 'side']) {
            if (lens === 'side') {
              const c = Math.cos(m[M.heading]),
                s = Math.sin(m[M.heading])
              const q = [c, -(c * n[0] + s * n[2]) / n[1], s]
              const dir = [s, -(s * n[0] - c * n[2]) / n[1], -c]
              const target = at.map((a, i) => a + 0.68 * n[i])
              const eye = target.map(
                (a, i) => a + (3.31 * q[i]) / Math.hypot(...q) + (1.82 * dir[i]) / Math.hypot(...dir) + 0.34 * n[i],
              )
              aim(g, U, eye, target, Math.max(0.31, 0.269 / r.aspect), r.aspect)
            }
            let margin = 1
            for (const p of points) {
              const clip = (j) => p.reduce((v, x, i) => v + x * u[U.view + 4 * i + j], u[U.view + 12 + j])
              margin = Math.min(margin, 0.5 - (0.5 * Math.max(Math.abs(clip(0)), Math.abs(clip(1)))) / clip(3))
              if (clip(3) < 0.1) margin = -1
            }
            r.freshTrail = r.freshEye = true
            const full = read(),
              png = canvas.toDataURL()
            // Read the same depth and exposure with just the spray
            // missing and with just the rider missing.
            let snow = 0,
              visible = 1
            if (phase === 'bite' || phase === 'scrape') {
              g.draws[D.puffs] = 0
              const clear = read()
              r.drawRider = (pass, game) => {
                if (pass !== 'rider') rider.call(r, pass, game)
              }
              const bare = read()
              g.draws[D.puffs] = cloud
              const alone = read()
              r.drawRider = rider
              snow = diff(full, clear)
              visible = diff(full, alone) / Math.max(1, diff(clear, bare))
            }
            if (!u.every(Number.isFinite) || gl.isContextLost() || gl.getError()) throw Error('bad picture')
            out.push({
              png,
              phase,
              lens,
              held,
              margin,
              edge,
              snow,
              visible,
              cloud,
              speed: m[M.speed],
              brake: m[M.brake],
              front: m[M.boot_front],
              rear: m[M.boot_rear],
            })
            u.set(copy)
          }
        } finally {
          u.set(copy)
          g.draws[D.puffs] = cloud
          r.drawRider = rider
        }
        return out
      }
    })
    for (const name of ['regular', 'switch', 'right'])
      for (const device of ['key', 'pull'])
        for (const side of [-1, 1]) {
          const key = side < 0 ? 'ArrowLeft' : 'ArrowRight'
          const toe = side * (name === 'regular' ? 1 : -1) > 0
          const tag = ['stop', name, device, toe ? 'toe' : 'heel'].join('-')
          await play(72, name)
          if (name === 'switch') await keys.press('j')
          const start = await play(82)
          if (start.air > 0 || start.speed < 10 || (name === 'switch') !== Math.cos(start.spin) < 0)
            problems.push([tag, 'failed approach', start])
          const x = 0.26 * width,
            y = 0.44 * height
          if (device === 'key') {
            await keys.down(key)
            await keys.down('b')
          } else {
            await finger('touchStart', x, y)
            await finger('touchMove', x + side * 25, y + 97)
          }
          await play(9)
          if (device === 'key') await keys.up(key)
          else await finger('touchMove', x, y + 97)
          for (const [phase, count] of [
            ['turn', 3],
            ['bite', 18],
            ['scrape', 28],
            ['stay', 126],
            ['release', 105],
          ]) {
            if (phase === 'release') {
              if (device === 'key') await keys.up('b')
              else await finger('touchEnd', x, y)
            }
            const state = await play(count)
            const shots = await take(phase)
            for (const { png, ...row } of shots) {
              const label = [tag, phase, row.lens, width + 'x' + height].join('-')
              checked.push(label)
              const moving = phase === 'bite' || phase === 'scrape'
              if (row.margin < 0.026 || row.visible < 0.86) problems.push([label, 'lost rider', row])
              if (moving && (row.edge * (toe ? 1 : -1) < 0.3 || Math.abs(row.front - row.rear) > 0.001 || row.snow < 5))
                problems.push([label, 'no loaded edge or spray', row])
              if (phase === 'stay' && (row.speed >= 0.15 || row.edge * (toe ? 1 : -1) < 0.04))
                problems.push([label, 'moved', row])
              if (phase === 'release' && (row.speed <= 1 || state.held !== 184)) problems.push([label, 'release', row])
              if (
                (device === 'key' && name === 'regular') ||
                phase === 'bite' ||
                row.margin < 0.026 ||
                row.visible < 0.86
              )
                await writeFile('tools/shots/' + label + '.png', Buffer.from(png.split(',')[1], 'base64'))
              report.push({ label, ...row })
            }
          }
        }
  }
  await writeFile('stops.json', JSON.stringify(report, null, 2))
  return { checked, problems }
}
