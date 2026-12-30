// Check the snow on a rock and the tape on a piste marker.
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
      const { aim } = await import('/tools/browser/studio.js')
      const { r, g, U, u, w, h, point, draw, ride, dispose } = stand(),
        rows = []
      for (const [hour, metres] of [
        ['morning', 40],
        ['night', 1080],
      ]) {
        ride(metres)
        for (const [kind, d, height, half, start] of [
          [2, 4, 0, 1.52, 0],
          [14, 2.95, 0.84, 1.44, 0],
        ]) {
          const tall = Math.max(half, (kind === 14 ? 0.34 : half) / r.aspect) / d
          for (const [side, j] of [0, 0.82, 1.5708, 3.1416].entries()) {
            const yaw = start + j
            point({ yaw, d, height, tall, seed: 0.3 })
            const { px, png } = draw(kind, 0, true)
            let area = 0,
              rough = 0,
              dark = 0,
              snow = 0,
              surface = 0,
              band = 0,
              red = 0,
              gap = 0
            let last = false
            for (let y = 0; y < h; y++) {
              let seen = false,
                frost = false,
                orange = false
              for (let x = 0; x < w; x++) {
                const v = (y * w + x) * 4
                if (Math.max(px[v], px[v + 1], px[v + 2]) <= 5) continue
                const at = height + ((y + 0.5) / h - 0.5) * tall * 2 * d
                seen = true
                area++
                if (kind === 14 && at >= 1.4 && at <= 1.91) {
                  if (px[v] > px[v + 2] * 1.5 && px[v] > px[v + 1] * 1.2) orange = true
                  if (px[v + 2] > 50 && px[v + 2] > px[v] * 0.72 && Math.abs(px[v] - px[v + 1]) < 35) frost = true
                }
                if (kind === 2 && at < 0.08 && at > -0.25 && x > 0 && x < w - 1) {
                  surface++
                  if (px[v + 2] < 135) dark++
                  if (Math.abs(px[v + 2] - px[v + 6]) >= 6) rough++
                }
                if (kind === 2 && at > 0.55 && px[v + 2] >= 142) snow++
              }
              if (last && !seen) gap++
              last = seen
              if (frost) band++
              else if (orange) red++
            }
            let shifted = 0,
              delta = 0
            if (kind === 2) {
              // Rebase by one cell in all three axes. The same stone
              // and cap must keep their grain and shape.
              const gl = r.gl
              point({ yaw, d, height, tall, seed: 0.3, at: [32, -32, 32] })
              aim(g, U, [32, height - 32, d + 32], [32, height - 32, 32], tall, r.aspect)
              gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
              gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
              const after = draw(kind, 0, false).px
              for (let i = 0; i < px.length; i += 4) {
                const change = Math.abs(px[i + 2] - after[i + 2])
                if (change > 4) shifted++
                delta += change
              }
            }
            rows.push({
              delta,
              shifted,
              key: kind + '-' + hour + '-' + side,
              hour,
              kind,
              side,
              area,
              rough,
              dark,
              snow,
              surface,
              red,
              band,
              gap,
              tri: r.props[kind * 3].count / 3,
              png,
            })
          }
        }
      }
      dispose()
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'park-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if (r.shifted > 0.005 * r.area || r.delta > 0.18 * r.area) problems.push(name + ' moving grain')
      if (r.gap !== 1 || r.area < 500) problems.push(name + ' split surface')
      if (r.kind === 14 && (r.band < 2 || r.red < 14)) problems.push(name + ' tape missing on marker')
      if (
        r.kind === 2 &&
        r.hour === 'morning' &&
        (r.snow < r.area * 0.02 || r.dark < r.surface * 0.42 || r.rough < r.surface * 0.02)
      )
        problems.push(name + ' lost stone or snow')
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('park.json', JSON.stringify(rows))
  return { checked, problems }
}
