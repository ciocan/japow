// Look at one empty chair just inside and outside 38 m. Keep the two
// views 2 cm apart and let the normal lift code choose each model.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [], checked = [], data = []
  await mkdir('grips')
  page.on('pageerror', e => problems.push(e.message))
  for (const resort of ['rusutsu', 'hirafu']) {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto('http://localhost:4173/' + resort)
    await page.waitForSelector('#app[data-screen="above"]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForSelector('#app[data-screen="riding"]', { timeout: 20000 })
    await page.keyboard.press('p')
    await page.waitForSelector('#app[data-screen="paused"]')
    const ids = await page.evaluate(async () => {
      const { renderer: r, game: g, U } = window.japow
      const { gl, canvas, hill } = r
      const { aim } = await import('/tools/browser/studio.js')
      const { CABIN, SINGLE, heightAt } = await import('/src/engine/resort.ts')
      const { HANGER } = await import('/src/engine/layout.gen.ts')
      const original = g.chairs.bind(g)
      const list = new Map()
      for (const [id, l] of g.map.lifts.entries()) {
        if (l.seat === CABIN || l.seat === SINGLE) continue
        const key = [l.seat, l.look.hood, Math.sign(l.gauge)].join('-')
        if (!list.has(key)) list.set(key, id)
      }
      window.grip = ([id, angle]) => {
        r.level = 0
        r.resize()
        const { width: w, height: h } = canvas
        // Find room above the ground. Look from the downhill side if necessary.
        const candidates = original(id, 0, -1)
        let peak = -Infinity, place
        for (let j = 0; j < candidates.length; j += HANGER) {
          const [x, y, z] = candidates.subarray(j, j + 3)
          const gap = y - heightAt(g.map, x, z)
          if (gap > peak) {
            peak = gap
            place = candidates.slice(j, j + HANGER)
          }
        }
        const [x, y, z, dir] = place
        const along = dir + angle
        const ground = heightAt(g.map, x + 38 * Math.cos(along), z + 38 * Math.sin(along))
        const az = ground > y - 5 ? along + Math.PI : along
        g.startHill(x, z, dir)
        g.setLifts(0, true)
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        const v = g.uni, focal = h / (2 * v[U.basis + 3])
        const focus = [x, y - 2.7, z].map((c, j) => c - v[U.org + j])
        const seat = hill.lifts[id].seat
        const blank = new Float32Array(0)
        let draw = false
        g.chairs = i => i === id && draw ? place : blank
        function read(up, width, height) {
          const bytes = new Uint8Array(4 * width * height)
          gl.readPixels(Math.floor((w - width) / 2), Math.round(h / 2 + up), width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
          if (gl.getError() || gl.isContextLost()) throw Error('Missing chair')
          return bytes
        }
        function view(distance) {
          const eye = [focus[0] + distance * Math.cos(az), focus[1], focus[2] + distance * Math.sin(az)]
          aim(g, U, eye, focus, v[U.basis + 3], r.aspect)
          r.freshTrail = r.freshEye = true
          const scale = focal / distance
          // Leave out the long part of the hanger below the grip.
          const grip = () => read(2.7 * scale - Math.ceil(0.24 * scale), 48, 24)
          draw = false
          r.draw(g, 0)
          const empty = grip()
          draw = true
          r.draw(g, 0)
          if (hill.scenery.hanging[2 * seat + Number(distance > 38)] !== 1) throw Error('Wrong chair detail')
          const full = grip()
          let area = 0
          for (let i = 0; i < full.length; i += 4) {
            const diff = k => Math.abs(full[i + k] - empty[i + k])
            if (diff(0) + diff(1) + diff(2) > 15) area++
          }
          // One metre across the middle of the hood, above the cushion.
          const hood = read(0.11 * scale, 2 * Math.floor(0.52 * scale), 2 * Math.floor(0.24 * scale))
          return { area, hood, png: angle === 0.38 ? canvas.toDataURL() : null }
        }
        try {
          const a = view(37.99), b = view(38.01)
          let shift = 0
          for (let i = 0; i < a.hood.length; i++)
            if (i % 4 !== 3) shift += Math.abs(a.hood[i] - b.hood[i])
          return { near: a.area, far: b.area, change: shift * 4 / (a.hood.length * 3), fine: a.png, coarse: b.png }
        } finally {
          g.chairs = original
        }
      }
      return [...list.entries()]
    })
    for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
      await page.setViewportSize({ width, height })
      for (const [key, id] of ids) for (const angle of [0.38, 1.22, -0.97]) {
        const { fine, coarse, ...row } = await page.evaluate(a => window.grip(a), [id, angle])
        const label = [resort, key, angle, width + 'x' + height].join('-')
        for (const [name, png] of [['near', fine], ['far', coarse]])
          if (png) await writeFile('grips/' + label + '-' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
        if (!row.near || row.far < row.near / 2 || row.far > row.near * 1.5) problems.push(label + ' grip')
        // Keep the average change in each cover below a fifth of the colour range.
        if (!key.includes('-none-') && row.change > 51) problems.push(label + ' cover')
        data.push({ label, ...row })
        checked.push(label)
      }
    }
  }
  await writeFile('grips/report.json', JSON.stringify(data, null, 2))
  return { checked, problems }
}
