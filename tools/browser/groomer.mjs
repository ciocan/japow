// Look for the tread, the glass and the lights on the piste basher.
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
      const { stand } = await import('/tools/browser/stand.js')
      const { r, g, D, U, u, w, h, point, draw, ride, dispose } = stand(),
        rows = []
      for (const [hour, metres] of [
        ['morning', 40],
        ['night', 1080],
      ]) {
        ride(metres)
        for (const [shot, yaw, d, height, half, width, tilt, roll] of [
          ['front', Math.PI, 12, 1.43, 2.5, 3.35, 0, 0],
          ['cab', Math.PI + 0.69, 10, 1.43, 3.16, 4.76, 0, 0],
          ['side', Math.PI * 0.5, 12, 1.43, 2.56, 4.41, 0, 0],
          ['other', Math.PI * 1.5, 12, 1.43, 2.56, 4.41, 0, 0],
          ['rear', 0, 12, 1.43, 2.57, 3.42, 0, 0],
          ['downhill', Math.PI * 0.5, 12, 1.43, 3.34, 4.9, 0.47, -0.28],
          ['bank', -0.69, 12, 1.43, 3.34, 4.9, 0.42, 0.28],
        ]) {
          const tall = Math.max(half, width / r.aspect) / d
          const args = { yaw, d, height, tall, glow: hour === 'night' ? -0.18 : 0, seed: roll, tilt }
          point(args)
          const { px, png } = draw(13, 0, true)
          const far = draw(13, 2, false).px
          let area = 0,
            paint = 0,
            glass = 0,
            light = 0,
            blade = 0,
            edge = 0,
            peak = 0,
            swap = 0,
            clipped = 0
          let rib = 0,
            tooth = 0,
            wheel = 0
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const i = 4 * (y * w + x)
              const R = px[i],
                G = px[i + 1],
                B = px[i + 2]
              swap += Math.abs(far[i + 1] - G)
              if (Math.max(R, G, B) < 4) continue
              area++
              if (!x || !y || x + 1 === w || y + 1 === h) edge++
              peak = Math.max(peak, G)
              if (R > 252) clipped++
              if (R > 108 && R > G * 1.5 && R > B * 1.5) paint++
              if (B > 45 && B > R * 1.25 && B > G * 1.04) glass++
              if (G > 174 && R > 180) light++
              if (R > 94 && G > R * 0.57 && G > B * 1.73) blade++
              if (shot === 'side' || shot === 'other') {
                const m = (tall * (d - 2.025) * 2) / h
                const up = (y + 0.5 - h * 0.5) * m + height
                const at = (x + 0.5 - w * 0.5) * m
                if (up > 0.15 && up < 0.64 && Math.abs(at) < 1.7) {
                  const step = Math.abs(G - px[i + 5])
                  rib += step
                  tooth += step > 8
                  wheel++
                }
              }
            }
          rows.push({
            key: shot + '-' + hour,
            hour,
            shot,
            area,
            paint,
            glass,
            light,
            blade,
            edge,
            peak,
            clipped,
            rib,
            tooth,
            wheel,
            swap,
            tri: r.props[39].count / 3,
            png,
          })
        }
      }
      // Follow both laps. On reaching the machine, turn the lens towards
      // the running gear and check the same slopes in its shadow pass.
      const { aim } = await import('/tools/browser/studio.js')
      const { PRACTICE } = await import('/src/engine/module.ts')
      g.start(4242, PRACTICE)
      for (let j = 0; ; j++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (j > 5000) throw Error('short mountain')
      }
      const found = new Set()
      for (let i = 0; i < 18500; i++) {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        const steer = i ? Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)) : 0
        // Keep both verges in the draw list while aiming each lens.
        g.frame(1 / 60, steer, 0, 0, 4.0, r.quality.far, r.quality.detail)
        const night = u[U.sky + 3] > 0.76
        const base = g.draws.subarray(D.counts, D.counts + 39).reduce((a, b) => a + b, 0)
        const count = g.draws[D.counts + 39] + g.draws[D.counts + 40] + g.draws[D.counts + 41]
        if (!count) continue
        for (let j = base; j < base + count; j++) {
          const [x, y, z, , yaw, , pitch, roll] = g.inst.subarray(j * 8, j * 8 + 8)
          const hour = night ? 'night' : yaw > 0 ? 'day' : 'west'
          if (found.has(hour)) continue
          const dz = u[U.eye + 2] - z
          if (dz < 8 || dz > 27) continue
          const at = g.draws.subarray(D.counts, D.shadow + 13).reduce((a, b) => a + b, 0)
          let shadow = false
          for (let s = at; s < at + g.draws[D.shadow + 13]; s++) {
            const item = g.inst.subarray(s * 8, s * 8 + 8)
            if (
              item[0] === x &&
              item[1] === y &&
              item[2] === z &&
              item[4] === yaw &&
              item[6] === pitch &&
              item[7] === roll
            )
              shadow = true
          }
          if (!shadow) continue
          const side = yaw < 0 ? -1 : 1
          const dist = Math.max(10, 8 / r.aspect)
          const to = [x, y + 1.31, z]
          const stock = u.slice()
          const poses = [
            ['blade', 0.77, -0.64],
            ['tiller', 0.68, 0.735],
          ]
          for (const [which, along, out] of poses) {
            const dx = out * Math.sin(yaw) - side * along * Math.cos(yaw)
            const back = out * Math.cos(yaw) + side * along * Math.sin(yaw)
            const eye = [x + dist * dx, y + dist * (pitch * out - roll * side * along) + 3.6, z + dist * back]
            aim(g, U, eye, to, Math.max(0.47, 5.21 / (r.aspect * dist)), r.aspect)
            r.freshTrail = r.freshEye = true
            r.draw(g, 0)
            const px = new Uint8Array(4 * w * h)
            r.gl.readPixels(0, 0, w, h, r.gl.RGBA, r.gl.UNSIGNED_BYTE, px)
            if (r.gl.getError() || r.gl.isContextLost()) throw Error('lost machine')
            let red = 0
            for (let i = 0; i < px.length; i += 4)
              if (px[i] > 54 && px[i] > px[i + 1] * 1.55 && px[i] > px[i + 2] * 1.31) red++
            rows.push({ key: which + '-' + hour, red, pitch, roll, yaw, shadow, i, png: r.canvas.toDataURL() })
          }
          u.set(stock)
          found.add(hour)
          break
        }
        if (found.size === 3) break
      }
      if (found.size !== 3) throw Error('missing piste basher')
      dispose()
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'groomer-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if ('shadow' in r) {
        if (!r.shadow || r.red < width * height * 0.003 || r.yaw * r.roll >= 0 || r.pitch < 0.16)
          problems.push(name + ' loose tracks')
      } else if (r.area < 400 || r.edge || r.swap > 0.06 * r.area)
        problems.push(name + ' clipped or changed at a distance')
      if (r.hour === 'morning' && r.shot === 'front' && (r.blade < 0.048 * r.area || r.glass < 0.035 * r.area))
        problems.push(name + ' blade or glass')
      if (r.shot === 'cab' && r.paint < 0.025 * r.area) problems.push(name + ' cab')
      if (r.wheel > 0 && (r.tooth < 0.035 * r.wheel || r.rib < 1.6 * r.wheel)) problems.push(name + ' track')
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('groomer.json', JSON.stringify(rows))
  return { checked, problems }
}
