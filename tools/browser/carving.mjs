// Match the two edge changes on the same short stretch of piste.
// Render the actual chase view and look across the bindings from the toes.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?edge=run')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  for (const [w, h] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    for (const name of ['long', 'short', 'forward', 'switch']) {
      const { shots, poses } = await page.evaluate(async (name) => {
        const { aim } = await import('/tools/browser/studio.js')
        const { RUN, PRACTICE, TRAINING, RIGHT_FOOT, M, FORWARD_STANCE, JUMP, SPIN_LEFT } =
          await import('/src/engine/module.ts')
        const { game: g, renderer: r, U } = window.japow,
          { canvas, gl } = r
        const switched = name === 'switch',
          quick = name === 'short',
          forward = name === 'forward'
        const mode = RUN + PRACTICE + (switched ? TRAINING + RIGHT_FOOT : forward ? TRAINING + FORWARD_STANCE : 0)
        r.level = 0
        r.resize()
        r.equip(mode)
        r.freshTrail = r.freshEye = true
        function build(n) {
          const k = g.build(n)
          if (k >= 0) r.strip(k, g.stage)
          return k
        }
        g.start(4242, mode)
        for (let j = 0; j < 4000; j++) if (build(64) === -2) break
        const shots = [],
          poses = []
        const times = quick ? [21, 29, 34, 40, 45, 51, 58, 66] : [42, 67, 73, 84, 110, 130, 136, 149]
        const half = quick ? 24 : 63
        for (let i = 0; i <= 154 + times.at(-1); i++) {
          build(3)
          build(3)
          const t = i - 154
          g.frame(
            1 / 60,
            t < 0 ? 0 : Math.floor(t / half) % 2 === 0 ? 0.92 : -0.92,
            0,
            switched && i === 72 ? JUMP | SPIN_LEFT : 0,
            r.aspect,
            r.quality.far,
            r.quality.detail,
          )
          if (!times.includes(t)) continue
          const h = g.hud,
            b = g.uni
          if (h.tumble || h.air || h.grind || h.skid || h.groom < 0.9)
            throw Error('Lost the arc ' + [name, t, h.tumble, h.air, h.grind, h.skid, h.groom])
          const joint = (bone, x, y, z) =>
            [0, 4, 8].map((row) => {
              const k = U.rider + 12 * bone + row
              return b[k] * x + b[k + 1] * y + b[k + 2] * z + b[k + 3]
            })
          const board = joint(16, 0, 0, 0),
            head = joint(2, 0, 1.56, 0),
            seat = joint(0, 0, 0.893, 0)
          const legs = [1, -1].map((s) => [
            joint(s > 0 ? 8 : 10, 0.26 * s, 0.133, -0.02),
            joint(s > 0 ? 8 : 10, 0.2419 * s, 0.4842, 0.1571),
          ])
          const project = (at) => {
            const clip = (k) => at.reduce((sum, d, j) => sum + b[U.view + 4 * j + k] * d, b[U.view + k + 12])
            return [((1 + clip(0) / clip(3)) * canvas.width) / 2, ((1 - clip(1) / clip(3)) * canvas.height) / 2]
          }
          const save = b.slice(0, 80)
          const eye = seat.map((v, k) => (v + board[k] + head[k]) / 3)
          for (const view of ['chase', 'across']) {
            if (view === 'across') {
              const p = g.motion()
              const up = [p[M.nx], p[M.ny], p[M.nz]]
              const x = Math.cos(h.dir),
                z = Math.sin(h.dir)
              const side = [x, -(x * up[0] + z * up[2]) / up[1], z]
              const from = eye.map((v, j) => v + (side[j] * 3.15) / Math.hypot(...side) + 0.91 * up[j])
              aim(g, U, from, eye, 0.32 / Math.min(1, r.aspect), r.aspect)
            }
            r.freshTrail = r.freshEye = true
            r.draw(g, 1 / 60)
            const [a, f, c, d] = legs.flat().map(project)
            const marks = [project(board), project(seat), project(head), a, f, c, d]
            if (marks.some(([x, y]) => !(x > 0 && x < canvas.width && y > 0 && y < canvas.height)))
              throw Error('Outside the picture ' + [name, t, view])
            if (gl.getError() || gl.isContextLost()) throw Error('Lost the context')
            const gap = Math.abs((f[0] - d[0]) / (a[0] - c[0]))
            const paint = new Uint8Array(4 * canvas.width * canvas.height)
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, paint)
            let yellow = 0
            for (let k = 0; k < paint.length; k += 4)
              if (paint[k] > 110 && paint[k] > 1.13 * paint[k + 1] && paint[k + 1] > 1.5 * paint[k + 2]) yellow++
            poses.push({ view, t, lean: h.lean, laid: h.laid, gap, marks, yellow })
            shots.push({ name: view + '-' + t, png: canvas.toDataURL() })
            b.set(save, 0)
          }
        }
        return { shots, poses }
      }, name)
      for (const shot of shots) {
        const file = 'carving-' + name + '-' + shot.name + '-' + w + 'x' + h
        await writeFile('tools/shots/' + file + '.png', Buffer.from(shot.png.split(',')[1], 'base64'))
        checked.push(file)
      }
      // The jacket must still be in sight. A camera below the snow
      // projects the right bones onto an empty picture.
      for (const { view, t, yellow, gap } of poses) {
        if (yellow < 240) problems.push([w, h, name, view, t, 'jacket', yellow])
        // Only the across view can resolve both knees at once.
        const crossing = name === 'short' ? t === 34 || t === 58 : t === 73 || t === 136
        if (view === 'across' && crossing && !(gap > 0.38 && gap < 0.9))
          problems.push([w, h, name, view, t, 'knees over boots', gap])
      }
      report.push({ name, w, h, poses })
    }
  }
  await writeFile('carving.json', JSON.stringify(report, null, 2) + '\n')
  return { checked, problems }
}
