// Hold the gate square on. Look for daylight between each support
// and the curved beam. The sight line in the middle must stay open.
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
      const { r, g, U, D, w, h, u, point, draw, ride, dispose } = stand(),
        rows = []
      const camera = (yaw, d, detail, height, tall, glow = 0, to = height) =>
        point({ yaw, d, detail, height, tall, glow, to, seed: 2 + yaw - Math.floor(yaw) })
      for (const [lod, d] of [10, 24, 90].entries()) {
        const half = Math.max(3.55, 4.17 / r.aspect)
        u[U.eye + 3] = 0
        camera(0, d, 1, 2.65, half / d)
        const { px, png } = draw(3, lod, true)
        const sample = (x, y) => {
          const a = Math.floor(w / 2 + (x * h) / (2 * half))
          const b = Math.floor(h / 2 + ((y - 2.65) * h) / (2 * half))
          const i = (b * w + a) * 4
          return Math.max(px[i], px[i + 1], px[i + 2])
        }
        let missed = 0,
          blocked = 0
        for (const x of [-2.6, 0, 2.6]) {
          for (let j = 0; j <= 60; j++) if (sample(x, 3.98 + j * 0.02) < 6) missed++
        }
        for (let i = -16; i <= 16; i++) for (let j = 1; j <= 23; j++) if (sample(i * 0.1, j * 0.1) > 0) blocked++
        // The gate stays still. Its folded paper moves with the wind.
        u[U.eye + 3] = 1.21
        camera(0, d, 1, 2.65, half / d)
        const other = draw(3, lod, false).px
        let rigid = 0,
          paper = 0
        for (let i = 0; i < px.length; i += 4) {
          if (px[i] === other[i] && px[i + 1] === other[i + 1] && px[i + 2] === other[i + 2]) continue
          const x = ((((i / 4) % w) - w / 2) * 2 * half) / h
          const y = ((Math.floor(i / (4 * w)) - h / 2) * 2 * half) / h + 2.65
          if (y > 3.9 || y < 2.8) rigid++
          if (Math.abs(x) < 1.7 && y > 2.9 && y < 3.64) paper++
        }
        // Look along the hem at five phases of the gust. Check for
        // daylight between the pole and the pennant at each height.
        let loose = 0
        for (const t of [0, 0.38, 0.69, 1.14, 1.48]) {
          u[U.eye + 3] = t
          const front = Math.max(0.42, 0.39 / r.aspect)
          camera(1.09, d, 1, 2.15, front / d)
          const flag = draw(6, lod, false).px
          for (let j = -15; j <= 15; j++) {
            const row = Math.floor(h / 2 + (j * 0.01 * h) / (2 * front))
            const from = Math.floor(w / 2 - (h * 0.09) / (2 * front))
            const end = Math.floor(w / 2 + (h * 0.16) / (2 * front))
            let filled = false,
              gap = false
            for (let a = from; a < end; a++) {
              if (flag[(row * w + a) * 4] > 0) {
                if (gap) {
                  loose++
                  break
                }
                filled = true
              } else if (filled) gap = true
            }
            if (!filled) loose++
          }
        }
        rows.push({ lod, d, missed, blocked, rigid, paper, loose, png })
      }
      for (const [d, yaw, pitch, glow] of [
        ['below', 0.42, 0.82, 0.35],
        ['back', 3.84, 0.99, 0.35],
        ['night', -0.09, 1.3, 1.6],
      ]) {
        if (d === 'night') {
          let lit = false
          ride(1080, () => {
            if (!lit) {
              let count = 0
              for (let k = 0; k < 9; k++) count += g.draws[D.counts + k]
              const n = g.draws[D.counts + 9] + g.draws[D.counts + 10] + g.draws[D.counts + 11]
              for (let j = count; j < count + n; j++) {
                if (g.inst[j * 8 + 7] < 2 || g.inst[j * 8 + 7] >= 3) throw Error('missing lanterns')
                if (g.inst[j * 8 + 5] > 0) lit = true
              }
            }
          })
          if (!lit) throw Error('no lit gate along the ride')
        }
        camera(yaw, 3.8, 1, pitch, Math.max(0.52, 0.92 / r.aspect), glow, 4.24)
        const { px, png } = draw(3, 0, true)
        let visible = 0,
          hot = 0
        for (let i = 0; i < px.length; i += 4) {
          if (px[i] || px[i + 1] || px[i + 2]) visible++
          if (px[i] > 250) hot++
        }
        rows.push({ d, yaw, pitch, glow, visible, hot, night: u[U.sky + 3], png })
      }
      // The lanterns light the wood beside them more strongly than
      // the foot of the same post. Use the actual light of the night run.
      const half = Math.max(3.55, 4.17 / r.aspect)
      camera(0, 10, 1, 2.65, half / 10, 1.6)
      const { px, png } = draw(3, 0, true)
      const red = (x, y) => {
        const col = Math.floor(w / 2 + (x * h) / (2 * half))
        const row = Math.floor(h / 2 + ((y - 2.65) * h) / (2 * half))
        return px[(row * w + col) * 4]
      }
      const foot = red(-2.6, 1.21),
        side = red(-2.58, 3.42),
        lamp = red(-1.99, 3.42)
      rows.push({ d: 'light', foot, side, lamp, night: u[U.sky + 3], png })
      dispose()
      // In Practice a late turn leaves the rider just beyond a post.
      // Compare the same shot with only the nearby gate taken out.
      const { TRAINING, RIDING, RUN, OVER, INST } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      const pixels = () => {
        r.draw(g, 0)
        const p = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p)
        if (gl.isContextLost() || gl.getError()) throw Error('lost fall')
        return p
      }
      for (const turn of [377, 385, 391]) {
        g.start(4242, TRAINING | RUN | RIDING)
        for (let j = 0; ; j++) {
          const k = g.build(64)
          if (k === -2) break
          if (k >= 0) r.strip(k, g.stage)
          if (j > 5000) throw Error('no start')
        }
        // The lens can pass the board in the first half second and
        // recover in time for the stills. Check every frame of the fall.
        const edge = (bone, x, y, z) => {
          const point = [0, 4, 8].map((row) => {
            const j = U.rider + bone * 12 + row
            return u[j] * x + u[j + 1] * y + u[j + 2] * z + u[j + 3]
          })
          const axis = (j) => point.reduce((v, p, k) => v + p * u[U.view + 4 * k + j], u[U.view + 12 + j])
          const depth = axis(3)
          return depth <= 0 ? Infinity : Math.max(Math.abs(axis(0)), Math.abs(axis(1))) / depth
        }
        let fall = -1, fence, clearance = Infinity, rest, helmet = 0, tips = 0
        for (let i = 0; i < 1500; i++) {
          const k = g.prepare()
          if (k >= 0) r.strip(k, g.stage)
          g.frame(1 / 60, i < turn ? 0 : 1, 0, 0, r.aspect, r.quality.far, r.quality.detail)
          if (g.hud.mode !== OVER) continue
          if (fall < 0) fall = i
          helmet = Math.max(helmet, edge(2, 0, 1.55, -0.01))
          tips = Math.max(tips, edge(17, 0.78, 0.05, 0), edge(18, -0.78, 0.05, 0))
          // Track the actual three metre panel beside the board. The camera
          // can hide either tip once the rider rolls against the bamboo.
          const board = U.rider + 16 * 12
          if (fence === undefined) {
            let at = 0
            for (let bin = 0; bin < 45; bin++) at += g.draws[D.counts + bin]
            for (let j = at; j < at + g.draws[D.counts + 45]; j++) {
              const x = g.inst[j * INST] - 1.5 * Math.sin(g.inst[j * INST + 4])
              const z = g.inst[j * INST + 2]
              if (Math.abs(x - u[board + 3]) < 1.6 && Math.abs(z - u[board + 11]) < 5) fence = z + u[U.org + 2]
            }
          }
          if (fence !== undefined) {
            const span = 0.81 * Math.abs(u[board + 8]) + 0.158 * Math.abs(u[board + 10])
            clearance = Math.min(clearance, u[board + 11] + u[U.org + 2] - span - fence)
          }
          const t = i - fall
          if (t === 300) rest = [g.hud.x, g.hud.y, g.hud.z, g.hud.world]
          if (![27, 60, 120, 180, 900].includes(t)) continue
          r.freshTrail = r.freshEye = true
          const shown = pixels()
          const png = canvas.toDataURL()
          let at = 0
          for (let j = 0; j < 9; j++) at += g.draws[D.counts + j]
          for (let j = at; j < at + g.draws[D.counts + 9]; j++) {
            if (Math.abs(g.inst[j * INST + 2] - u[U.eye + 2]) < 11) g.inst[j * INST + 3] = 0
          }
          const clear = pixels()
          let area = 0
          for (let j = 0; j < shown.length; j += 4) {
            const diff = Math.abs(shown[j] - clear[j]) + Math.abs(shown[j + 1] - clear[j + 1]) + Math.abs(shown[j + 2] - clear[j + 2])
            if (diff > 12) area++
          }
          // With the result left open, neither the camera nor the
          // mountain should carry on downhill past the rider.
          const drift = rest ? Math.max(Math.hypot(g.hud.x - rest[0], g.hud.y - rest[1], g.hud.z - rest[2]), Math.abs(g.hud.world - rest[3])) : 0
          const column = (j) => [0, 1, 2].reduce((v, k) => v + u[U.shade + 4 + k] * u[U.view + 4 * k + j], u[U.view + 12 + j])
          const extent = Math.max(Math.abs(column(0)), Math.abs(column(1))) / column(3)
          rows.push({ d: 'fall-' + turn + '-' + t, cover: area / (w * h), metres: g.hud.metres, clearance, drift, extent, helmet, tips, png })
          if (t === 900) break
        }
      }
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'torii-' + r.d + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (r.d === 'light' && (r.night < 0.9 || r.side - r.foot < 18 || r.lamp - r.side < 36))
        problems.push(name + ' flat light')
      if ('cover' in r && (r.cover > 0.10 || r.metres < 97 || r.metres > 105)) problems.push(name + ' gate across fall')
      if ('clearance' in r && !(Number.isFinite(r.clearance) && r.clearance >= 0.07)) problems.push(name + ' board through bamboo')
      if ('tips' in r && !(r.helmet <= 0.94 && r.tips <= 0.98)) problems.push(name + ' fall outside the frame')
      if ('drift' in r && !(r.drift < 0.10 && r.extent >= 0 && r.extent < 0.90)) problems.push(name + ' lost rider at rest')
      if ('visible' in r && r.visible < width * height * 0.012) problems.push(name + ' empty frame')
      if ('lod' in r && (r.blocked || r.missed || r.rigid || r.paper < 2 || r.loose))
        problems.push(name + ' loose support, flag, still paper or blocked path')
      await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('torii.json', JSON.stringify(rows))
  return { checked, problems }
}
