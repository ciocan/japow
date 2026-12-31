// Look back at the station from the line, from the queue and from
// across the piste. A distant lift only needs the shells and towers.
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
      window.station = (id, k, phase, save) => {
        const lift = g.map.lifts[id],
          s = lift.sheds[k]
        const { line, gauge } = lift,
          side = Math.sign(gauge)
        const stop = k ? line.length - 3 : 0
        const dx = line.at(-3) - line[0],
          dz = line.at(-1) - line[2]
        const scale = (k ? -1 : 1) / Math.hypot(dx, dz)
        const x = dx * scale,
          z = dz * scale
        const center = (s.x - line[stop]) * x + (s.z - line[stop + 2]) * z
        const at = (u, h, b) => [line[stop] - u * z + b * x, s.floor + h, line[stop + 2] + u * x + b * z]
        const [px, , pz] = at(side * (s.wide / 2 + 3.35), 0, 3.8)
        g.startHill(px, pz, Math.atan2(x, -z))
        g.setLifts(0, true)
        g.fillHill()
        g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        const { width: w, height: h } = canvas
        const local = (a) => a.map((e, j) => e - v[U.org + j])
        const pod = s.kind === 'pod',
          open = ['roof', 'dome', 'bare', 'deck', 'none'].includes(s.kind)
        const tall = pod ? 7.1 : open ? 6 : s.high,
          wide = pod ? 10 : open ? 13 : s.wide
        let eye,
          target,
          tan = 0.48
        const reach = Math.max(tall * 0.68, (wide * 0.65) / r.aspect, 9.5)
        if (phase === 'front') {
          const forward = pod ? -1 : 1
          const b = pod ? -2 : center + s.long / 2
          eye = at((pod ? side * 0.765 : -0.39) * reach, tall * 0.46, b + forward * reach * 2.17)
          const [a, y, c] = eye
          eye[1] = Math.max(y, heightAt(g.map, a, c) + 1.62)
          target = at(0, tall * 0.41, b - forward * 1.3)
        } else if (phase === 'near') {
          // Follow the exit of the returning cable. A camera behind
          // this end of a shared station can be outside the wall.
          const returning = k && lift.way === 'both'
          const lane = side * (returning ? 5.12 : pod || open ? 7.8 : 5.11)
          eye = at(lane, 1.56, returning ? 7.11 : open || pod ? -3.8 : 10.1)
          target = at(side * 1.8, pod ? 4.66 : 3.24, 3.5)
          tan = Math.max(0.56, 0.46 / r.aspect)
        } else {
          eye = at(178, 58, center - 30)
          target = at(0, 3.8, center)
          tan = 0.26
        }
        aim(g, U, local(eye), local(target), tan, r.aspect)
        const st = hill.lifts[id],
          end = k ? st.exit : st.entry
        const depth = end.count,
          base = st.stands.count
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
          tris = r.tris,
          visible = hill.scenery.visible[id]
        const image = save ? canvas.toDataURL() : null
        end.count = 0
        const less = pixels(),
          calls = r.calls,
          lost = tris - r.tris
        end.count = depth
        let finish = 0
        for (let i = 0; i < normal.length; i += 4) {
          const d = Math.max(
            Math.abs(normal[i] - less[i]),
            Math.abs(normal[i + 1] - less[i + 1]),
            Math.abs(normal[i + 2] - less[i + 2]),
          )
          if (d > 10) finish++
        }
        const shadow = hill.shadow
        hill.shadow = () => {}
        const sun = pixels(),
          parts = draws - r.calls,
          shade = tris - r.tris
        hill.shadow = shadow
        let cool = 0,
          deep = 0
        for (let i = 0; i < normal.length; i += 4) {
          const change = sun[i] - normal[i]
          if (change > 12) cool++
          if (change > 30) deep++
        }
        return {
          image,
          cool,
          deep,
          parts,
          shade,
          kind: s.kind,
          base: base / 3,
          detail: depth / 3,
          finish,
          lost,
          draws,
          calls,
          tris,
          active: !!(visible & (k ? 4 : 2)),
          visible,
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
        for (const k of [0, 1])
          for (const phase of ['front', 'near', 'far']) {
            const label = ['terminal', name, id, k, phase, width + 'x' + height].join('-')
            const save =
              phase !== 'far' &&
              (name === 'rusutsu' ? [0, 3, 4, 5, 8, 12, 17].includes(id) : [0, 2, 3, 4, 5, 8].includes(id))
            const { image, ...row } = await page.evaluate((p) => window.station(...p), [id, k, phase, save])
            rows.push({ label, ...row })
            if (image) await writeFile('tools/shots/' + label + '.png', Buffer.from(image.split(',')[1], 'base64'))
            if (
              phase === 'far'
                ? row.active || row.lost || row.finish || row.draws !== row.calls
                : !row.active || row.lost !== row.detail || row.draws !== row.calls + Number(row.detail > 0)
            )
              problems.push(label + ' draw ' + JSON.stringify(row))
            if (phase !== 'far' && (!row.parts || row.shade <= 0 || row.shade > row.tris || row.deep < 1))
              problems.push(label + ' missing shade ' + JSON.stringify(row))
            if (phase === 'near' && row.detail > 0 && row.finish < 1) problems.push(label + ' empty detail')
            checked.push(label)
          }
    }
  }
  await writeFile('terminal.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
