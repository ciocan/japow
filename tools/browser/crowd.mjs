// The same 36 poses on a real slope, then in rows against black. The second view
// isolates the changes at 16 and 45 metres from snow, terrain and other shadows.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    runs = {}
  page.on('pageerror', (err) => problems.push(err.message))
  await mkdir('tools/shots', { recursive: true })
  for (const resort of ['rusutsu', 'hirafu']) {
    await page.goto('http://localhost:4173/' + resort)
    await page.waitForSelector('#app[data-screen=above]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForFunction(() => window.japow.game.hud.speed > 1)
    await page.evaluate(async () => {
      const frame = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = () => 0
      await new Promise((resolve) => frame(() => frame(resolve)))
    })
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      const name = resort + '-' + width + 'x' + height
      await page.setViewportSize({ width, height })
      const { shots, summary } = await page.evaluate(async () => {
        const { game: g, renderer: r, U, together, step } = window.japow
        const { gl, canvas, crowd: c } = r
        const { aim } = await import('/tools/browser/studio.js')
        const { pack } = await import('/src/engine/pose.ts')
        const { heightAt } = await import('/src/engine/resort.ts')
        const { others } = together
        const shots = {},
          summary = []
        const require = (ok, label) => {
          if (!ok) throw Error(label)
        }
        const fresh = () => {
          r.level = 0
          r.resize()
          r.freshTrail = r.freshEye = true
        }
        others.clear()
        fresh()
        g.startHill()
        r.hill.scenery.reset()
        const poses = []
        for (let i = 0; i < 80; i++) {
          step(1 / 60)
          if (i >= 44) poses.push(pack(g.uni, U.rider))
        }
        const u = g.uni,
          org = [...u.slice(U.org, U.org + 3)]
        const { x, z, dir } = g.hud
        const count = 36
        const people = Array.from({ length: count }, (_, i) => ({ id: i + 1, name: '', colour: i % 16 }))
        const now = 1000000
        const moves = people.map(({ id }, i) => {
          const side = ((i % 6) - 2.5) * 1.6,
            ahead = 3 + Math.floor(i / 6) * 2.1
          const a = x + Math.cos(dir) * side + Math.sin(dir) * ahead,
            b = z + Math.sin(dir) * side - Math.cos(dir) * ahead
          return { id, age: 0, flags: 0, pose: poses[i], at: [a, heightAt(g.map, a, b), b] }
        })
        others.frame({ type: 'frame', time: now, gone: [], chairs: [], new: people, moves }, now)
        others.step(now, 16.67, 0, null)
        const all = [...others.all.values()]
        require(all.length === count && all.every((d) => d.here && !d.inside), 'Crowd never arrived')
        const check = (label) => {
          require(!gl.isContextLost() && !gl.getError(), 'GL ' + label)
          require(c.drawn.every((d) => d.bones.every(Number.isFinite)), 'Non-finite pose')
        }
        r.draw(g, 0)
        check('slope')
        require(c.drawn.filter((d) => d.seen).length > 0, 'Nobody seen on slope')
        shots.slope = canvas.toDataURL()
        const eye = [...u.slice(U.eye, U.eye + 3)]
        const to = eye.map((a, i) => a + [Math.sin(dir), 0, -Math.cos(dir)][i])
        const tall = 0.42
        aim(g, U, eye, to, tall, r.aspect)
        const place = (d, dx, dy, distance) => {
          const v = eye.map(
            (_, j) => u[U.basis + 8 + j] + tall * (dx * r.aspect * u[U.basis + j] + dy * u[U.basis + 4 + j]),
          )
          const scale = distance / Math.hypot(...v)
          for (let j = 0; j < 3; j++) d.at[j] = org[j] + eye[j] + v[j] * scale - (j === 1 ? 1 : 0)
          d.moved()
        }
        // Keep a small distance between people in each row for stable sorting.
        const rowOf = (i) => (i < 3 ? 0 : i < 10 ? 1 : i < 23 ? 2 : 3)
        const columnsAt = [3, 7, 13, 13],
          start = [0, 3, 10, 23]
        function line(edge, side, level, save) {
          r.level = level
          r.resize()
          const distances = []
          for (let i = 0; i < count; i++) {
            const row = rowOf(i)
            const columns = columnsAt[row]
            const col = i - start[row]
            const distance = [edge === 16 ? 16 + side : 12, edge === 45 ? 45 + side : 28, 58, 77][row] + i * 0.0001
            distances.push(distance)
            place(all[i], 1.82 * ((col + 0.5) / columns - 0.5), [-0.5, 0.02, 0.37, 0.68][row], distance)
          }
          r.draw(g, 0)
          check('transition')
          const [near, mid, far] = r.quality.riders,
            used = [0, 0, 0],
            expected = []
          for (const [i, d] of distances.entries()) {
            if (i >= near + mid + far) break
            const model = Math.max(d < 16 ? 0 : d < 45 ? 1 : 2, i < near ? 0 : i < near + mid ? 1 : 2)
            used[model]++
            expected.push([i + 1, model, i < 3 && d < 45])
          }
          const drawn = c.drawn.map((d) => [d.r.id, d.model, d.shadow])
          require(c.drawn.every((d) => d.seen) &&
            JSON.stringify(drawn) === JSON.stringify(expected), 'Models, shadows or order ' +
            [edge, side, level, drawn.length, expected.length])
          // Use the real program, model buffers, pose uniforms and instancing on a clean colour buffer.
          gl.bindFramebuffer(gl.FRAMEBUFFER,r.film.target)
          gl.clearColor(0, 0, 0, 0)
          gl.disable(gl.BLEND)
          gl.enable(gl.DEPTH_TEST)
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
          const calls = r.calls,
            tris = r.tris
          c.draw(r.use)
          const batches = used.reduce((n, k) => n + Math.ceil(k / c.limit), 0)
          const triangles = used.reduce((n, k, i) => n + (k * c.models[i].count) / 3, 0)
          const limit = r.quality.riders.reduce((n, k, i) => n + (k * c.models[i].count) / 3, 0)
          require(triangles <= limit &&
            r.calls - calls === batches &&
            r.tris - tris === triangles, 'Lost a batch or exceeded the triangle budget')
          r.present()
          check('row')
          const area = []
          if (save) {
            shots[save] = canvas.toDataURL()
            // Check each silhouette. A draw call can still paint empty space.
            const { width: w, height: h } = canvas
            const image = new Uint8Array(w * h * 4)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, image)
            for (let i = 0; i < count; i++) {
              const row = rowOf(i)
              const columns = columnsAt[row],
                col = i - start[row]
              const lo = Math.floor(w * (0.045 + (0.91 * col) / columns))
              const hi = Math.floor(w * (0.045 + (0.91 * (col + 1)) / columns))
              const bottom = Math.floor(h * [0, 0.38, 0.6, 0.76][row]),
                top = Math.floor(h * [0.38, 0.6, 0.76, 1][row])
              let pixels = 0
              for (let y = bottom; y < top; y++)
                for (let x = lo; x < hi; x++) {
                  const k = 4 * (y * w + x)
                  if (image[k] + image[k + 1] + image[k + 2] > 0) pixels++
                }
              require(pixels > 0, 'Missing silhouette ' + i)
              area.push(pixels)
            }
          }
          summary.push({ edge, side, level, used, batches, triangles, area })
        }
        for (const level of [0, 1, 2, 3, 4])
          for (const edge of [16, 45]) {
            for (const [k, d] of [-0.04, 0.04, 0.04, -0.04].entries()) {
              line(edge, d, level, !level ? edge + '-' + k : '')
            }
          }
        for (const [a, b] of [
          [0, 1],
          [4, 5],
        ]) {
          const { edge, area } = summary[a]
          const scale = canvas.height / (2 * tall * edge)
          // Losing a strip one cell wide for the whole height of the rider
          // is visible. Allow one more pixel for rasterisation.
          const strip = Math.ceil(1.8 * scale) * Math.ceil((edge === 16 ? 0.04 : 0.06) * scale + 1)
          require(area.every((n, i) => Math.abs(n - summary[b].area[i]) <= strip), 'Broken silhouette at ' + edge)
        }
        others.clear()
        c.gather(g)
        require(c.drawn.length === 0, 'Ghosts after leaving')
        fresh()
        return { shots, summary }
      })
      runs[name] = summary
      for (const [tag, data] of Object.entries(shots)) {
        const key = name + '-' + tag
        const image = Buffer.from(data.split(',')[1], 'base64')
        if (image.length < 1200) throw Error('Missing crowd ' + key)
        checked.push(key)
        await writeFile('tools/shots/crowd-' + key + '.png', image)
      }
      for (const distance of [16, 45]) {
        if (shots[distance + '-0'] !== shots[distance + '-3'] || shots[distance + '-1'] !== shots[distance + '-2'])
          throw Error('Change on return at ' + name)
        if (shots[distance + '-0'] === shots[distance + '-1']) throw Error('Frozen crowd at ' + name)
      }
    }
  }
  await writeFile('crowd.json', JSON.stringify(runs, null, 2) + '\n')
  return { checked, problems }
}
