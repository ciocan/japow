// Follow the light from the flame down the stone and keep it off the snow above.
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
        ['dusk', 546],
        ['night', 1080],
      ]) {
        ride(metres)
        const half = Math.max(1.18, 0.93 / r.aspect)
        for (const [side, yaw] of [0, Math.PI / 3, Math.PI, 0.31].entries()) {
          const shoot = (glow) => {
            point({ yaw, d: 4, tall: half / 4, height: 0.9, glow, seed: 0.31 })
            return draw(4, 0, glow > 0)
          }
          const none = shoot(0).px
          const { px, png } = shoot(2)
          let hat = 0,
            warm = 0,
            light = 0,
            hot = 0,
            leak = 0,
            dark = 0,
            shaft = 0
          for (let j = 0; j < px.length; j += 4) {
            const x = ((((j / 4) % w) - w / 2) * 2 * half) / h
            const y = ((Math.floor(j / (4 * w)) - h / 2) * 2 * half) / h + 0.9
            if (px[j] === 0 && px[j + 1] === 0 && px[j + 2] === 0) continue
            if (y > 1.63) {
              hat++
              if (px[j] > px[j + 2] + 2) warm++
              leak = Math.max(leak, Math.abs(px[j] - none[j]))
            }
            if (y > 1.085 && y < 1.38 && Math.abs(x) < 0.255) {
              light++
              if (px[j] >= 175 && px[j] > px[j + 2] + 37) hot++
              if (px[j] < 120) dark++
            }
            if (y > 0.42 && y < 0.82) shaft = Math.max(shaft, px[j])
          }
          rows.push({
            key: hour + '-' + side,
            hour,
            side,
            night: u[U.sky + 3],
            hat,
            warm,
            light,
            hot,
            dark,
            leak,
            shaft,
            png,
          })
        }
      }
      dispose()
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'lantern-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (r.hat < 100 || r.light < 60 || r.leak > 3) problems.push(name + ' light through the stone')
      if (
        r.hour === 'night' &&
        (r.night < 0.89 || r.warm > 0.015 * r.hat || r.shaft > 135 || r.dark < r.light * 0.18 || r.hot < r.light * 0.07)
      )
        problems.push(name + ' lost the lamp or the stone')
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('lantern.json', JSON.stringify(rows))
  return { checked, problems }
}
