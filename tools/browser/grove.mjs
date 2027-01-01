// Photograph both models at the exact distance where they trade places.
// A dry, pale sky with no shadow casters isolates the change in the crown.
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
    const frames = await page.evaluate(async (width) => {
      const { stand, compare } = await import('/tools/browser/stand.js')
      const { r, point, draw, dispose } = stand(),
        rows = []
      const camera = (yaw, d, detail, height, tall) =>
        point({ yaw, d: Math.sqrt(d * d - height * height), detail, height, tall })
      for (const [kind, label, height] of [
        [0, 'fir', 4.4],
        [1, 'birch', 4.3],
        [8, 'rime', 3.0],
      ]) {
        for (const detail of [1, 0.5]) {
          for (const [i, yaw] of [0.27, 1.56, 4.78].entries()) {
            for (const [lod, reach] of [18, 80].entries()) {
              const d = detail * reach
              const tall = Math.max(0.54, 7 / d, 3.8 / (d * r.aspect))
              camera(yaw, d, detail, height, tall)
              const keep = detail === 1 && i === 0
              const a = draw(kind, lod, keep),
                b = draw(kind, lod + 1, keep)
              // Sweep only the level of detail. Keep the tree, eye
              // and light still so a single bad frame stands out.
              let steps
              if (width === 390 && keep) {
                const first = a.px
                let prev = first
                const motion = []
                for (let j = 1; j <= 48; j++) {
                  camera(yaw, d, 1 + (0.9 * j) / 48, height, tall)
                  const next = draw(kind, lod, false).px
                  motion.push(compare(next, prev).error)
                  prev = next
                }
                steps = { all: compare(first, prev).error, peak: Math.max(...motion), motion }
              }
              rows.push({ label, detail, i, yaw, d, lod, png: a.png, other: b.png, steps, ...compare(a.px, b.px) })
            }
          }
        }
      }
      dispose()
      return rows
    }, width)
    for (const { png, other, ...row } of frames) {
      const name = ['grove', width + 'x' + height, row.label, row.d, row.i].join('-')
      checked.push(name)
      rows.push({ name, ...row })
      if (png)
        for (const [part, image] of [
          ['near', png],
          ['far', other],
        ])
          await writeFile('tools/shots/' + name + '-' + part + '.png', Buffer.from(image.split(',')[1], 'base64'))
      if (width === 390 && row.detail === 1 && row.i === 0) {
        const { peak, all, motion } = row.steps
        if (motion.length !== 48 || !(all > 4 && peak < 0.37 * all && peak < motion.reduce((a, b) => a + b, 0) * 0.07))
          problems.push(name + ' changed in one step')
      }
      if (row.cover < 12 || row.lost > row.cover * 0.015 || row.large > row.cover * 0.024 || !(row.error < 2.8))
        problems.push(name + ' changed at the handover')
    }
  }
  await writeFile('grove.json', JSON.stringify(rows))
  return { checked, problems }
}
