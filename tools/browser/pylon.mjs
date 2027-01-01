// The stationary posts and the moving wheels share a list of
// visible towers. Turn only the wheels between two frozen pictures.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    rows = []
  await mkdir('tools/shots', { recursive: true })
  page.on('pageerror', (e) => problems.push(e.message))
  const sizes = [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]
  for (const name of ['rusutsu', 'hirafu']) {
    await page.setViewportSize({ width: 844, height: 390 })
    await page.goto('http://localhost:4173/' + name)
    await page.waitForSelector('#app[data-screen="above"]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForSelector('#app[data-screen="riding"]', { timeout: 20000 })
    await page.keyboard.press('p')
    await page.waitForSelector('#app[data-screen="paused"]')
    const lifts = await page.evaluate(async () => {
      await document.fonts.ready
      const { renderer: r, game: g, U } = window.japow
      const { aim } = await import('/tools/browser/studio.js')
      const { heightAt } = await import('/src/engine/resort.ts')
      const { gl, canvas } = r
      const { hill } = r
      const v = g.uni
      const { BOGIE, HANGER, INST, SHEAVES } = await import('/src/engine/layout.gen.ts')
      const scene = hill.scenery
      let count = 0
      const starts = g.map.lifts.map((l) => {
        const at = count
        if (l.way !== 'back') count += l.towers.length
        return at
      })
      if (count !== hill.fittings.length) throw Error('Missing tower')
      window.pylon = (id, phase, save) => {
        const lift = g.map.lifts[id],
          start = starts[id]
        const score = (i) => {
          const j = (i + start) * BOGIE
          return Math.abs(scene.heads[j + 9]) + (phase === 'line' && scene.heads[j + 6] === -1 ? 2 : 0)
        }
        let which = 0
        for (let i = 1; i < lift.towers.length; i++) if (score(i) > score(which)) which = i
        const tower = which + start
        const [x, y, z, rx, rz, gauge, dir] = scene.heads.subarray(tower * BOGIE, tower * BOGIE + 10)
        const side = Math.sign(lift.gauge)
        const ground = lift.towers[which].ground
        const at = (a, h, b) => [x + rx * a + rz * b, y + h, z + rz * a - rx * b]
        const [px, , pz] = at(9.8 * side, 0, 18.3)
        g.startHill(px, pz, Math.atan2(rz, rx))
        let closest = Infinity,
          t = 0
        // Find an actual passage so every grip is at the tower.
        for (let i = 0; i < lift.every * 60; i++) {
          const list = g.chairs(id, i / 60, -1)
          for (let j = 0; j < list.length; j += HANGER) {
            const dx = list[j] - x - side * gauge * rx,
              dz = list[j + 2] - z - side * gauge * rz
            const d = dx * dx + dz * dz
            if (closest > d) {
              closest = d
              t = i / 60
            }
          }
        }
        g.setLifts(1000 * t, true)
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        const { width: w, height: h } = canvas
        const local = (a) => a.map((e, j) => e - v[U.org + j])
        let eye,
          target,
          tan = 0.48
        if (phase === 'wheel') {
          eye = at((gauge + 2.67) * side, 0.65, -1.15)
          target = at((gauge - 0.277) * side, -0.06, 0.04)
          tan = Math.max(0.33, 0.51 / r.aspect)
        } else if (phase === 'line') {
          const away = Math.max(9, 8.81 / r.aspect)
          eye = at((gauge + 3.06) * side, -1.95, -away)
          target = at(gauge * side * 0.155, -1.48, 0)
        } else if (phase === 'base') {
          eye = at(2.94, -4, 4.76)
          eye[1] = Math.max(ground + 1.57, heightAt(g.map, eye[0], eye[2]) + 1.54)
          target = at(0.077, ground - y + 2.05, 0)
          tan = Math.max(0.43, 0.279 / r.aspect)
        } else {
          eye = at(-143, 52, -53)
          target = at(0, (ground - y) * 0.5, 0)
          tan = 0.124
        }
        aim(g, U, local(eye), local(target), tan, r.aspect)
        const pixels = () => {
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
          const data = new Uint8Array(w * h * 4)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
          if (gl.getError() || gl.isContextLost() || !v.every(Number.isFinite)) throw Error('bad picture')
          return data
        }
        const normal = pixels(),
          draws = r.calls,
          tris = r.tris
        const image = save ? canvas.toDataURL() : null
        const near = Array.from(scene.nearTowers.subarray(1, 1 + scene.nearTowers[0]))
        const selected = near.includes(tower)
        const n = scene.sheaveCount
        const changes = () => {
          const less = pixels()
          let diff = 0
          for (let i = 0; i < normal.length; i += 4)
            if (
              Math.max(
                Math.abs(normal[i] - less[i]),
                Math.abs(normal[i + 1] - less[i + 1]),
                Math.abs(normal[i + 2] - less[i + 2]),
              ) > 10
            )
              diff++
          return diff
        }
        let spin = 0,
          detail = 0,
          behind = 0
        // A rider behind the lens must never punch a hole in a
        // post ahead. Swing the head around behind us at the same range.
        if (phase === 'base') {
          const i = U.shade + 4,
            head = v.slice(i, i + 3)
          v.set(local(eye.map((x, j) => x + (x - target[j]) * 1.7)), i)
          const axis = pixels()
          v.set(local(at(24, eye[1] - y, 4.76)), i)
          const side = pixels()
          const cx = w >> 1,
            cy = h >> 1
          for (let a = -12; a < 12; a++)
            for (let b = -12; b < 12; b++) {
              const k = ((cy + a) * w + cx + b) * 4
              if (
                Math.abs(axis[k] - side[k]) +
                  Math.abs(axis[k + 1] - side[k + 1]) +
                  Math.abs(axis[k + 2] - side[k + 2]) >
                30
              )
                behind++
            }
          v.set(head, i)
        }
        const part = hill.fittings[tower]
        if (phase === 'wheel' || phase === 'line') {
          const work = scene.buildings
          scene.buildings = function (f) {
            work.call(this, f)
            for (let j = 0; j < n; j++) this.hooks[(1 + this.wheelCount + j) * INST + 7] += Math.PI / 6
          }
          spin = changes()
          scene.buildings = work
        }
        if (phase !== 'far') {
          const count = part.count
          part.count = 0
          detail = changes()
          part.count = count
        }
        // Draw the same lines with all their ladders and axle
        // fittings once. Compare the work saved by the near list.
        const gather = hill.gather
        hill.gather = function () {
          gather.call(this)
          g.map.lifts.forEach((l, i) => {
            if (l.way === 'back' || !scene.visible[i]) return
            for (let j = starts[i]; j < starts[i] + l.towers.length; j++)
              if (!near.includes(j)) this.opaque.push(this.fittings[j])
          })
        }
        const omitted = changes()
        const saved = r.tris - tris
        hill.gather = gather
        return {
          image,
          behind,
          dir,
          which,
          draws,
          tris,
          selected,
          detail,
          spin,
          saved,
          omitted,
          n,
          whole: n % (2 * SHEAVES) === 0,
        }
      }
      return g.map.lifts.flatMap((l, i) => (l.way === 'back' ? [] : [i]))
    })
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.evaluate(() => {
        const { renderer: r } = window.japow
        r.level = 0
        r.resize()
      })
      for (const id of lifts)
        for (const phase of ['wheel', 'line', 'base', 'far']) {
          const label = ['pylon', name, id, phase, width + 'x' + height].join('-')
          const save =
            phase !== 'far' && (name === 'rusutsu' ? [0, 5, 6, 9, 10, 12].includes(id) : [0, 2, 3, 4, 8].includes(id))
          const { image, ...row } = await page.evaluate((p) => window.pylon(...p), [id, phase, save])
          rows.push({ label, ...row })
          if (image) await writeFile('tools/shots/' + label + '.png', Buffer.from(image.split(',')[1], 'base64'))
          if (row.behind) problems.push(label + ' see-through post ' + row.behind)
          if (!row.whole || row.selected === (phase === 'far') || row.saved <= 0)
            problems.push(label + ' selection ' + JSON.stringify(row))
          if (phase === 'wheel' && (!row.spin || row.detail < 10))
            problems.push(label + ' no wheel motion ' + JSON.stringify(row))
          checked.push(label)
        }
    }
  }
  await writeFile('pylon.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
