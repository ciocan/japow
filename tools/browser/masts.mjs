// Check four steady heads, the dark backs of the hoods and the padding below.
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
      const { r, U, u, w, h, point, draw, ride, dispose } = stand(),
        rows = []
      for (const [hour, metres] of [
        ['morning', 40],
        ['night', 1080],
      ]) {
        ride(metres)
        for (const [shot, yaw, d, height, to, half, breadth] of [
          ['whole', Math.PI, 16, 4.41, 4.41, 5.57, 2.38],
          ['front', Math.PI, 4, 6.12, 8.62, 1.3, 1.87],
          ['corner', Math.PI + 0.82, 4, 6.12, 8.62, 1.4, 1.99],
          ['back', 0, 4, 9.24, 8.62, 1.25, 1.9],
          ['base', 0.8, 4, 1.06, 1.06, 1.39, 0.87],
        ]) {
          const tall = Math.max(half, breadth / r.aspect) / Math.hypot(d, to - height)
          const settings = { yaw, d, height, to, tall, glow: -0.66, seed: 0.3 }
          point(settings)
          const { px, png } = draw(12, 0, true)
          const t = u[U.eye + 3]
          u[U.eye + 3] = t + 0.117
          point(settings)
          const next = draw(12, 0, false).px
          u[U.eye + 3] = t
          let area = 0,
            hot = 0,
            white = 0,
            lit = 0,
            orange = 0,
            change = 0,
            bright = 0,
            peak = 0,
            post = 0
          const columns = new Uint32Array(w)
          for (let i = 0; i < px.length; i += 4) {
            const R = px[i],
              G = px[i + 1],
              B = px[i + 2]
            if (Math.max(R, G, B) <= 5) continue
            area++
            change += Math.abs(next[i + 1] - G)
            bright += G
            if (R > G * 1.35 && G > B * 1.1 && R > 83) orange++
            if (G > 210) {
              hot++
              if (B > 189 && R > 205) white++
              columns[(i / 4) % w]++
            }
            if (G > 133) lit++
            if (G > peak) peak = G
            // The lower third of the front view is all mast and braces.
            // A glint here used to look as bright as a fifth lamp.
            if (i < (w * h * 4) / 3 && G > post) post = G
          }
          let count = 0,
            last = false
          for (const n of columns) {
            const face = n > Math.max(3, h * 0.012)
            if (!last && face) count++
            last = face
          }
          rows.push({
            key: shot + '-' + hour,
            hour,
            shot,
            area,
            lit,
            hot,
            white,
            orange,
            count,
            change,
            bright,
            peak,
            post,
            tri: r.props[36].count / 3,
            png,
          })
        }
      }
      dispose()
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'masts-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (r.area < 200 || r.change > 0.01 * r.area) problems.push(name + ' empty or flickering')
      if (r.shot === 'base' && r.orange < 0.23 * r.area) problems.push(name + ' missing padding')
      if (r.shot === 'front' && r.hour === 'night' && (r.count !== 4 || r.white < 0.12 * r.area))
        problems.push(name + ' face')
      if (r.shot === 'front' && r.hour === 'night' && r.post > 210)
        problems.push(name + ' glowing post')
      if (r.shot === 'back' && r.hour === 'night' && (r.hot > 0.01 * r.area || r.bright > 96 * r.area))
        problems.push(name + ' lit from behind')
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('masts.json', JSON.stringify(rows))
  return { checked, problems }
}
