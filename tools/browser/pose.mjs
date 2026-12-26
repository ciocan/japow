// Playwright snippet: close-ups of one toeside and one heelside carve from three sides, for judging the
// rider's shape against film. Writes tools/shots/pose-*.png as contact sheets, one row per camera.
async (page) => {
  const notes = []
  page.on('pageerror', (e) => notes.push('pageerror ' + e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) notes.push(m.type() + ' ' + m.text())
  })
  await page.setViewportSize({ width: 1280, height: 780 })
  await page.addInitScript(() => {
    window.requestAnimationFrame = (f) => {
      window.__next = f
      return 1
    }
  })
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow)
  const run = (opts) =>
    page.evaluate(async (opts) => {
      const { U } = window.japow
      const { game, renderer, begin, hud } = window.japow
      const unit = (a) => {
        const l = Math.hypot(...a)
        return a.map((v) => v / l)
      }
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
      /** Point the frame's camera from `eye` at `to`. Mirrors put_view in game/frame.blood. */
      const aim = (eye, to, tall, aspect) => {
        const u = game.uni,
          f = unit(to.map((v, i) => v - eye[i])),
          r = unit(cross(f, [0, 1, 0])),
          up = cross(r, f)
        const near = 0.12,
          far = 900,
          za = (far + near) / (far - near),
          zb = (-2 * far * near) / (far - near)
        const rows = [r.map((v) => v / (tall * aspect)), up.map((v) => v / tall), f.map((v) => v * za), f]
        rows.forEach((row, i) => {
          for (let k = 0; k < 3; k++) u[U.view + k * 4 + i] = row[k]
          u[U.view + 12 + i] = -dot(row, eye)
        })
        u[U.view + 14] += zb
        u.set(eye, U.eye)
        u.set([...r, tall], U.basis)
        u.set([...up, aspect], U.basis + 4)
        u.set(f, U.basis + 8)
      }
      const sheet =
        document.getElementById('sheet') ??
        document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'sheet' }))
      const W = 320,
        H = 260,
        cols = opts.times.length
      sheet.width = W * cols
      sheet.height = H * 3
      sheet.style.cssText = 'position:fixed;left:0;top:0;z-index:99999'
      const ink = sheet.getContext('2d')
      begin(3, 4242)
      window.japow.show('riding')
      let from = 0,
        zone = -1,
        t = 0,
        start = null,
        at = 0
      for (let i = 0; i < 60 * 400 && at < cols; i++) {
        for (let j = 0; j < 2; j++) {
          const k = game.build(3)
          if (k >= 0) renderer.strip(k, game.stage)
        }
        let h = game.hud
        if (h.zone !== zone) {
          zone = h.zone
          from = h.metres
        }
        const into = h.metres - from,
          on = h.zone === 6 && into > 120
        if (on && start === null) start = t
        const since = on ? t - start : -1
        // One warm-up turn each way, then the turn to photograph.
        const side = Math.floor(since / opts.half) % 2 ? -1 : 1
        let flags = 0
        if (opts.flip && on && since < 3) {
          flags = h.air === 0 && !window.flipped ? 1 : 0
          if (h.air > 0.06 && !window.flipped) {
            flags = 2
            window.flipped = true
          }
        }
        game.frame(
          1 / 60,
          on ? (opts.flip && since < 3 ? 0 : side * opts.first) : game.guide(),
          1,
          flags,
          renderer.aspect,
          330,
          1,
        )
        t += 1 / 60
        h = game.hud
        if (since < 0 || since - opts.half * (opts.flip ? 4 : 2) < opts.times[at]) continue
        const B = game.uni.subarray(U.rider, U.rider + 204),
          hip = [B[3] + B[1] * 0.95, B[7] + B[5] * 0.95, B[11] + B[9] * 0.95]
        const dir = h.dir,
          ahead = [Math.sin(dir), -0.3, -Math.cos(dir)],
          right = [Math.cos(dir), 0, Math.sin(dir)],
          inn = Math.sign(h.lean) || 1
        const mid = hip.map((v, k) => v + right[k] * inn * -0.05 + (k === 1 ? -0.02 : 0))
        // From behind, from ahead, and from inside the turn, all low to the snow.
        const eyes = [
          ahead.map((v, k) => mid[k] - v * 3.4 + (k === 1 ? 0.45 : 0)),
          ahead.map((v, k) => mid[k] + v * 3.4 + (k === 1 ? 1.5 : 0)),
          right.map((v, k) => mid[k] + v * inn * 3.2 - ahead[k] * 0.8 + (k === 1 ? 0.9 : 0)),
        ]
        const save = game.uni.slice(0, 80)
        eyes.forEach((eye, row) => {
          aim(eye, mid, 0.36, 1280 / 780)
          renderer.freshTrail = row === 0
          renderer.draw(game, 1 / 60)
          renderer.gl.finish()
          const c = renderer.canvas,
            w = (c.height * W) / H
          ink.drawImage(c, (c.width - w) / 2, 0, w, c.height, at * W, row * H, W, H)
          ink.fillStyle = '#000'
          ink.font = '13px sans-serif'
          ink.fillText(
            `${opts.times[at].toFixed(2)}s lean ${h.lean.toFixed(2)} laid ${h.laid.toFixed(2)}${h.air ? ' AIR' : ''}`,
            at * W + 6,
            row * H + 16,
          )
          game.uni.set(save, 0)
        })
        at++
      }
      return at
    }, opts)
  for (const [name, first] of [
    ['toe', 1],
    ['heel', -1],
  ]) {
    const n = await run({ first, half: 1.5, times: [0.15, 0.45, 0.8, 1.3] })
    await page.screenshot({ path: `tools/shots/pose-${name}.png`, clip: { x: 0, y: 0, width: 1280, height: 780 } })
    notes.push(`${name}: ${n} moments`)
  }
  // The same carves as a player sees them on a phone, right after landing a flip.
  await page.setViewportSize({ width: 390, height: 844 })
  notes.push(
    await page.evaluate(() => {
      const { game, renderer, begin, hud } = window.japow,
        W = 260,
        H = 420,
        cols = 6
      const sheet = document.getElementById('sheet'),
        ink = sheet.getContext('2d')
      renderer.resize()
      sheet.width = W * cols
      sheet.height = H * 2
      begin(3, 4242)
      window.japow.show('riding')
      let from = 0,
        zone = -1,
        asked = false,
        sent = false,
        ready = false,
        clock = 0,
        shots = 0,
        flipped = 0,
        first = 1
      for (let i = 0; i < 60 * 400 && shots < 12; i++) {
        for (let j = 0; j < 2; j++) {
          const k = game.build(3)
          if (k >= 0) renderer.strip(k, game.stage)
        }
        let h = game.hud
        if (h.zone !== zone) {
          zone = h.zone
          from = h.metres
        }
        const on = h.zone === 6 && h.metres - from > 90
        let steer = game.guide(),
          flags = 0
        if (on && !ready) {
          if (!asked) {
            flags = 1
            asked = true
          } else if (h.air > 0.06 && !sent) {
            flags = 2
            sent = true
          } else if (sent && h.air === 0) {
            ready = true
            first = h.u > 0 ? -1 : 1
          } // back toward the middle
          if (asked) steer = 0
        } else if (on) {
          clock += 1 / 60
          steer = Math.cos((clock * Math.PI) / 1.3) > 0 ? first : -first
        }
        game.frame(1 / 60, steer, 1, flags, renderer.aspect, 330, 1)
        h = game.hud
        flipped = Math.max(flipped, Math.abs(h.flip))
        if (!ready || clock < 0.75 + shots * 0.26) continue
        renderer.freshTrail = true
        renderer.draw(game, 1 / 60)
        renderer.gl.finish()
        const c = renderer.canvas,
          x = (shots % cols) * W,
          y = Math.floor(shots / cols) * H,
          tall = (c.width * H) / W
        ink.drawImage(c, 0, Math.min(c.height * 0.3, c.height - tall), c.width, tall, x, y, W, H)
        ink.fillStyle = '#000'
        ink.font = '13px sans-serif'
        ink.fillText(`lean ${h.lean.toFixed(2)} laid ${h.laid.toFixed(2)}${h.air ? ' AIR' : ''}`, x + 6, y + 16)
        shots++
      }
      return `phone: ${shots} moments after turning ${flipped.toFixed(1)} rad in the air`
    }),
  )
  await page.setViewportSize({ width: 1560, height: 840 })
  await page.screenshot({ path: 'tools/shots/pose-phone.png' })
  return notes
}
