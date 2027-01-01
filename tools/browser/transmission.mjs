// Look into a low sun. Keep the same picture and take away only
// the light that passes through a fir or the lip over a rock.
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
      const { solidFs, propVs } = await import('/src/engine/shaders.ts')
      const { r, U, u, point, draw, dispose } = stand(),
        rows = []
      const { gl } = r
      if (!r.p.opaque) {
        const opaque = (near) => [
          propVs(false),
          solidFs(false, near).replace(/c \+= transmitted\(.*\);/, 'c += vec3(0.0);'),
        ]
        r.add({ opaque: opaque(false), opaqueClose: opaque(true) })
      }
      for (const [kind, label, height, half] of [
        [0, 'fir', 4.4, Math.max(5.3, 3.4 / r.aspect)],
        [2, 'rock', 0.1, Math.max(1.05, 1.24 / r.aspect)],
      ]) {
        for (const key of ['sun', 'middle', 'front', 'night', 'cloud', 'shade']) {
          const lod = Number(key === 'middle')
          const d = lod ? 21 : kind === 0 ? 10 : 3
          const y = Math.sin(0.2),
            z = Math.cos(0.2) * (key === 'front' ? 1 : -1)
          u.set([0, y, z, Number(key === 'night'), 3.5, 1.72, 0.74, key === 'cloud' ? 1 : 0.45], U.sky)
          u.set([0.13, 0.19, 0.44, 0.1, 0.98, 0.55, 0.36, 0.0026], U.sky + 8)
          u.set([1 / 30, 0, 0, 0, 0, z / 30, -y / 60, 0, 0, -y / 30, -z / 60, 0, 0, 0, 0, 1], U.light)
          // Block the whole beam, including the far side of the snow.
          gl.bindFramebuffer(gl.FRAMEBUFFER, r.shadow)
          gl.depthMask(true)
          gl.clearDepth(key === 'shade' ? 0 : 1)
          gl.clear(gl.DEPTH_BUFFER_BIT)
          gl.clearDepth(1)
          point({ yaw: 0.37, d, height, tall: half / d })
          const save = key === 'sun'
          const { px, png } = draw(kind, lod, save)
          const pass = lod ? 'prop' : 'close'
          const live = r.p[pass]
          let bare
          try {
            r.p[pass] = lod ? r.p.opaque : r.p.opaqueClose
            bare = draw(kind, lod, save)
          } finally {
            r.p[pass] = live
          }
          let cover = 0,
            changed = 0,
            peak = 0,
            clipped = 0,
            lost = 0
          for (let j = 0; j < px.length; j += 4) {
            const a = Math.max(px[j], px[j + 1], px[j + 2])
            const b = Math.max(bare.px[j], bare.px[j + 1], bare.px[j + 2])
            if (a < 8 && b < 8) continue
            cover++
            // A dark needle can cross the threshold as it brightens.
            if (a < 8 && b >= 8) lost++
            const step = Math.max(
              Math.abs(px[j] - bare.px[j]),
              Math.abs(px[j + 1] - bare.px[j + 1]),
              Math.abs(px[j + 2] - bare.px[j + 2]),
            )
            peak = Math.max(peak, step)
            if (step > 2) {
              changed++
              if (a === 255 && b < 255) clipped++
            }
          }
          rows.push({ label, key, cover, changed, peak, clipped, lost, png, other: bare.png })
        }
      }
      dispose()
      return rows
    })
    for (const { png, other, ...row } of frames) {
      const name = ['transmission', width + 'x' + height, row.label, row.key].join('-')
      checked.push(name)
      rows.push({ name, ...row })
      if (png) {
        await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
        await writeFile('tools/shots/' + name + '-opaque.png', Buffer.from(other.split(',')[1], 'base64'))
      }
      if (row.cover < 500 || row.lost > 0) problems.push(name + ' missing surface')
      if (row.key === 'sun' || row.key === 'middle') {
        if (row.peak < 6 || row.changed < row.cover * 0.002) problems.push(name + ' too little light')
        if (row.changed > row.cover * 0.48 || row.clipped > row.changed * 0.01) problems.push(name + ' washed out')
      } else if (row.peak > 1) problems.push(name + ' light leaked')
    }
  }
  await writeFile('transmission.json', JSON.stringify(rows))
  return { checked, problems }
}
