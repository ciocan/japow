// Watch the same nine uprights and two rails through both detail changes.
// Look along a fence, then over the snow from both sides of the run.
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
      const { stand, compare } = await import('/tools/browser/stand.js')
      const { r, g, D, w, h, point, draw, ride, dispose } = stand(),
        rows = []
      const fence = (yaw, tilt, d, height, tall, to = height, detail = 1) => {
        const at = [1.5 * Math.sin(yaw), 1.5 * tilt, 1.5 * Math.cos(yaw)]
        point({ at, yaw, tilt, d, height, tall, to, detail })
      }
      for (const detail of [1, 0.5]) {
        for (const [angle, yaw] of [Math.PI / 2, -Math.PI / 2, 1.14, -0.72].entries()) {
          for (const [lod, reach] of [18, 80].entries()) {
            const d = detail * reach
            const tall = Math.max(0.4, 1.1 / d, 1.81 / (d * r.aspect))
            fence(yaw, 0, Math.sqrt(d * d - 0.49 * 0.49), 0.49, tall, 0.49, detail)
            const a = draw(15, lod, false),
              b = draw(15, lod + 1, false)
            rows.push({ i: 'change-' + angle + '-' + d, d, lod, yaw, ...compare(a.px, b.px) })
          }
        }
      }
      for (const [i, yaw, tilt, eye, top] of [
        ['near', Math.PI / 2, 0, 0.39, 0.39],
        ['back', -Math.PI / 2, 0, 0.39, 0.39],
        ['up', 1.23, -0.27, 0.53, 0.42],
        ['down', -1.11, 0.22, 1.08, 0.32],
        ['side', 0.32, 0.08, 0.56, 0.47],
        ['high', 1.4, 0.15, 3.8, 0.46],
      ]) {
        const d = 3.1,
          half = Math.max(0.82, 1.88 / r.aspect)
        fence(yaw, tilt, d, eye, half / d, top)
        for (const lod of [0, 1, 2]) {
          const { px, png } = draw(15, lod, true)
          const light = (x, y) => {
            const a = Math.floor(w / 2 + (x * h) / (2 * half)),
              b = Math.floor(h / 2 + ((y - top) * h) / (2 * half))
            const j = (b * w + a) * 4
            return Math.max(px[j], px[j + 1], px[j + 2])
          }
          let hit = 0,
            stems = 0
          if (i === 'near' || i === 'back') {
            for (let j = 0; j < 9; j++) {
              if (light((j - 4) / 3, 0.375) > 8) stems++
            }
            for (let j = 0; j < 50; j++)
              for (const y of [0.22, 0.565]) {
                if (light((j - 24.5) * 0.056, y) > 8) hit++
              }
          }
          let painted = 0,
            high = 0
          for (let j = 0; j < px.length; j += 4) {
            if (px[j] > 2 || px[j + 2] > 2) painted++
            if (px[j + 2] > 135) high++
          }
          rows.push({ i, yaw, tilt, d, lod, hit, stems, painted, high, png })
        }
      }
      let found = 0
      ride(360, () => {
        if (found > 0) return
        const base = g.draws.subarray(D.counts, D.shadow + 15).reduce((a, b) => a + b, 0)
        const n = g.draws[D.shadow + 15]
        for (let j = base; j < base + n; j++) {
          if (g.inst[j * 8 + 7] >= 0) throw Error('wrong light direction')
          found++
        }
      })
      if (!found) throw Error('no fence shadows')
      dispose()
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'fence-' + r.i + '-' + r.lod + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if ('cover' in r) {
        if (r.cover < 12 || r.lost || r.error > 0.05) problems.push(name + ' changed in one step')
        continue
      }
      if (!r.painted || r.high < r.painted * 0.018) problems.push(name + ' empty or bare')
      if ((r.i === 'near' || r.i === 'back') && (r.hit < 94 || r.stems < 9)) problems.push(name + ' broken fence')
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('fence.json', JSON.stringify(rows))
  return { checked, problems }
}
