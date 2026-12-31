// The same snow and the same facade, with and without the light
// lost at their joint. Check each surface on its own.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  for (const name of ['rusutsu', 'hirafu']) {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto('http://localhost:4173/' + name)
    await page.waitForSelector('#app[data-screen="above"]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForSelector('#app[data-screen="riding"]', { timeout: 20000 })
    await page.keyboard.press('p')
    await page.waitForSelector('#app[data-screen="paused"]')
    await page.evaluate(async () => {
      const { renderer: r, game: g, together, U } = window.japow
      const { aim } = await import('/tools/browser/studio.js')
      const { heightAt } = await import('/src/engine/resort.ts')
      together.before = together.after = () => {}
      together.others.clear()
      const { gl, canvas } = r
      function look(s) {
        const { map } = g
        let center, across, along

        if (s.house != null) {
          const h = map.houses[s.house],
            p = h.p,
            i = 2 * (s.edge || 0),
            j = (i + 2) % p.length
          const x = p[i],
            z = p[i + 1],
            dx = p[j] - x,
            dz = p[j + 1] - z,
            l = Math.hypot(dx, dz)
          const f = s.part ?? 0.48
          center = [x + dx * f, z + dz * f]
          along = [dx / l, dz / l]
          across = [-dz / l, dx / l]
        } else {
          const lift = map.lifts[s.lift ?? 0],
            k = s.k ?? 0,
            { line, sheds } = lift,
            h = sheds[k]
          const dx = line.at(-3) - line[0],
            dz = line.at(-1) - line[2],
            f = (k ? -1 : 1) / Math.hypot(dx, dz)
          along = [dx * f, dz * f]
          across = [-dz * f, dx * f]
          const p = (s.side ?? 1) * h.wide * 0.5,
            a = (s.bay ?? 0.29) * h.long
          center = [h.x + p * across[0] + a * along[0], h.z + p * across[1] + a * along[1]]
        }
        const sign = s.side ?? 1
        const at = ([u, y, b]) => {
          const [x, z] = center.map((c, i) => c + sign * across[i] * u + along[i] * b)
          return [x, heightAt(map, x, z) + y, z]
        }
        const eye = at(s.eye || [3.4, 1.21, 3.8]),
          target = at(s.to || [0, 0.62, 0])
        const [x, , z] = at([5, 0, 9])
        g.startHill(x, z, 0)
        g.setLifts(0, true)
        r.hill.scenery.reset()
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        const trees = r.hill.scenery.nearby(g.boardX, g.boardZ)
        if (trees) g.plantHill(trees)
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        const local = (a) => a.map((v, i) => v - g.uni[U.org + i])
        aim(g, U, local(eye), local(target), s.tall || 0.5, r.aspect)
        r.freshTrail = r.freshEye = true
      }
      window.against = (s) => {
        r.level = 0
        r.resize()
        const { width: w, height: h } = canvas
        look(s)
        const read = () => {
          r.draw(g, 0)
          const px = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
          if (gl.getError() || gl.isContextLost()) throw Error('Missing picture')
          return px
        }
        read()
        const normal = read(),
          png = canvas.toDataURL(),
          rows = []
        // Draw the whole village once. Every visible house must have
        // made the shorter list, even when the eye is against a wall.
        const { houses, scenery } = r.hill
        const short = r.tris
        const view = scenery.look,
          cast = scenery.cast,
          first = r.hill.lifts.length
        let sent = false
        let full
        try {
          scenery.look = function (f) {
            view.call(this, f)
            this.streetCount = houses.length
            houses.forEach((h, i) => this.street.set([r.hill.lifts.length + i, 0, h.count], i * 3))
          }
          // Check the view from the sun too. Keep all lift parts.
          scenery.cast = function (f) {
            const n = cast.call(this, f)
            let i = 0
            while (i < n && this.shadows[i * 3] < first) i++
            sent = i < n
            houses.forEach((h, j) => this.shadows.set([first + j, 0, h.count], (i + j) * 3))
            return i + houses.length
          }
          full = read()
        } finally {
          scenery.look = view
          scenery.cast = cast
        }
        if (s.house != null && !sent) throw Error('Missing house in the shadow map')
        let changed = 0
        for (let i = 0; i < full.length; i++) if (full[i] !== normal[i]) changed++
        const saved = r.tris - short
        for (const [what, passes] of [
          ['wall', ['carrier']],
          ['snow', ['ground', 'hillPatch']],
        ]) {
          const reset = []
          for (const name of passes) {
            const u = r.use(name)
            if (!u.uFoot) continue
            const at = gl.getUniform(r.p[name].p, u.uFoot)
            gl.uniform4f(u.uFoot, 0, 0, 0, 0)
            reset.push(() => gl.uniform4fv(r.use(name).uFoot, at))
          }
          const clear = read()
          for (const f of reset) f()
          let dark = 0,
            pale = 0,
            peak = 0
          for (let i = 0; i < normal.length; i += 4) {
            const d = clear[i] + clear[i + 1] + clear[i + 2] - normal[i] - normal[i + 1] - normal[i + 2]
            if (d > 5) dark++
            if (d < -5) pale++
            peak = Math.max(peak, d)
          }
          rows.push({ what, dark, pale, peak })
        }
        // Leave the buildings, then approach from the other side
        // of a refresh. The same place must have the same shade.
        const moved = g.uni.slice()
        moved[U.eye] = g.map.x0 - moved[U.org] - 100
        moved[U.eye + 2] = g.map.z0 - moved[U.org + 2] - 100
        r.hill.foot(moved)
        const blank = ['ground', 'carrier', 'hillPatch'].every(
          (name) => gl.getUniform(r.p[name].p, r.p[name].u.uFoot)[3] === 0,
        )
        moved[U.eye] = g.uni[U.eye] + 3
        moved[U.eye + 2] = g.uni[U.eye + 2] - 3
        r.hill.foot(moved)
        const shifted = read()
        let jump = 0
        for (let i = 0; i < shifted.length; i++) jump = Math.max(jump, Math.abs(normal[i] - shifted[i]))
        return { png, rows, blank, jump, changed, saved }
      }
    })
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      const sites =
        name === 'rusutsu'
          ? [
              { lift: 0, side: 1 },
              { lift: 2, side: -1 },
              { house: 1, side: -1 },
            ]
          : [
              { lift: 3, side: 1 },
              { lift: 4, k: 1, side: 1 },
              { house: 3, side: -1 },
            ]
      let skipped = 0
      for (const [j, site] of sites.entries()) {
        const { png, rows, blank, jump, changed, saved } = await page.evaluate((s) => window.against(s), site)
        const key = ['sills', name, j, width + 'x' + height].join('-')
        for (const { what, dark, pale, peak } of rows) {
          if (dark < 200 || pale || peak < 9)
            problems.push(key + ' ' + what + ' dark ' + dark + ' pale ' + pale + ' peak ' + peak)
          checked.push(key + '-' + what)
        }
        if (changed || saved < 0)
          problems.push(key + ' changed ' + changed + ' channels, saved ' + saved + ' triangles')
        skipped += saved
        checked.push(key + '-street')
        if (!blank || jump > 2) problems.push(key + ' empty ' + blank + ' change ' + jump)
        checked.push(key + '-open', key + '-back')
        await writeFile('tools/shots/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
      }
      if (!skipped) problems.push(name + ' drew every house at ' + width)
    }
  }
  return { checked, problems }
}
