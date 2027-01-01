// Reach the feature with normal steering. Check the approach
// and the pipe or box from beside the running surface on a bend.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const sizes = [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    const frames = await page.evaluate(async () => {
      const { aim } = await import('/tools/browser/studio.js')
      const { PRACTICE, LOCK, TICK, D } = await import('/src/engine/module.ts')
      const { game: g, renderer: r, U } = window.japow
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      const build = (n) => {
        const k = g.build(n)
        if (k >= 0) r.strip(k, g.stage)
        return k
      }
      const seen = new Set(),
        shots = []
      const save = (label, scale, tilt, index) => {
        r.freshTrail = r.freshEye = true
        r.draw(g, 0)
        if (!g.uni.every(Number.isFinite) || gl.isContextLost() || gl.getError()) throw Error('invalid frame ' + label)
        const png = canvas.toDataURL()
        const pixels = () => {
          const p = new Uint8Array(canvas.width * canvas.height * 4)
          gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, p)
          return p
        }
        const shown = pixels()
        // Check the view against one with just this instance gone.
        const at = index * 8 + 3,
          saved = g.inst[at]
        g.inst[at] = 0
        try {
          r.draw(g, 0)
        } finally {
          g.inst[at] = saved
        }
        const bare = pixels()
        let visible = 0
        for (let i = 0; i < shown.length; i += 4)
          if (
            Math.abs(shown[i] - bare[i]) + Math.abs(shown[i + 1] - bare[i + 1]) + Math.abs(shown[i + 2] - bare[i + 2]) >
            12
          )
            visible++
        if (visible < canvas.width * canvas.height * 0.001)
          throw Error('missing ' + label + ' on ' + canvas.width + ' ' + visible)
        shots.push({ label, scale, tilt, at: g.hud.metres, visible, png })
      }
      g.start(30868, PRACTICE)
      for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('no start')
      const dt = Math.round(TICK / 60) / TICK
      for (let t = 0; t < 17000 && seen.size < 2; t++) {
        const push = t ? Math.round(g.guide() * LOCK) / LOCK : 0
        build(3)
        build(3)
        g.frame(dt, push, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        const h = g.hud
        if (h.zone !== 5) continue
        let first = 0
        for (let i = 0; i < 27; i++) first += g.draws[D.counts + i]
        for (let k = 9; k <= 10; k++) {
          const last = first + [0, 1, 2].reduce((n, i) => n + g.draws[D.counts + 3 * k + i], 0)
          for (let index = first; index < last && !seen.has(k); index++) {
            const [x, y, z, scale, yaw, , tilt] = g.inst.subarray(index * 8, index * 8 + 8)
            const along = -g.uni[U.org + 2] - z - h.world
            if (along < 6 || along > 9 || scale < 1.005) continue
            const label = k === 9 ? 'pipe' : 'box'
            const f = -Math.sin(yaw),
              q = -Math.cos(yaw)
            const pos = (m, side, height) => [
              x + f * m - q * side,
              y + 0.5 * scale - tilt * m + height,
              z + q * m + f * side,
            ]
            const copy = g.uni.slice()
            aim(g, U, pos(-3, 0.78, 1.28), pos(1.0, 0, 0), r.aspect < 1 ? 0.8 : 0.45, r.aspect)
            save(label + '-in', scale, tilt, index)
            aim(g, U, pos(-0.9, 2.6, 1.4), pos(1.95, 0, 0), r.aspect < 1 ? 1.22 : 0.51, r.aspect)
            save(label + '-side', scale, tilt, index)
            g.uni.set(copy)
            seen.add(k)
          }
          first = last
        }
      }
      if (seen.size !== 2) throw Error('unseen on bend: ' + [...seen])
      // Ride the real fourth wave in powder. The cameras move only
      // after the game has placed the board and the rail.
      const { fullApproach } = await import('/tests/rail.ts')
      const { Recorder } = await import('/src/engine/recording.ts')
      const rec = (window.pipeTape ??= new Recorder(g))
      const route = (window.pipeRoute ??= fullApproach(g, rec))
      const { marks } = route
      if (!marks.entry || marks.paid !== marks.land || route.how || route.paid < 9) throw Error('did not ride the pipe')
      const picks = new Map([
        [marks.entry - 35, 'approach'],
        [marks.entry, 'entry'],
        [marks.middle, 'middle'],
        [marks.exit, 'exit'],
      ])
      const ride = (riding, picks, at) => {
        const { seed, mode, moves } = riding
        g.start(seed, mode)
        for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('no practice start')
        for (const [i, [push, hold, flags, time]] of moves.entries()) {
          const strip = g.prepare()
          if (strip >= 0) r.strip(strip, g.stage)
          g.frame(time, push, hold, flags, r.aspect, r.quality.far, r.quality.detail)
          const key = picks.get(i)
          if (!key) continue
          if (!!g.hud.grind !== (key === 'middle' || key === 'entry')) throw Error('lost the slide')
          let index = 0
          for (let j = 0; j < 27; j++) index += g.draws[D.counts + j]
          const [x, y, z, scale, yaw, , tilt] = g.inst.subarray(index * 8, index * 8 + 8)
          if (Math.abs(z + g.uni[U.org + 2] + at + 60) > 0.01) throw Error('wrong pipe')
          const copy = g.uni.slice()
          const f = -Math.sin(yaw),
            q = -Math.cos(yaw)
          const pos = (m, side, height) => [
            x + f * m - q * side,
            y + 0.5 * scale - tilt * m + height,
            z + q * m + f * side,
          ]
          const centre = key === 'entry' ? 0 : key === 'middle' ? 4.5 : 9
          const slide = riding.frames.find((f) => f.i === i)
          if (key.startsWith('fall') || key.startsWith('miss')) {
            const m = slide.along
            const sign = slide.across > 0 ? 1 : -1
            aim(g, U, pos(m + 1.85, -2.3 * sign, 2.45), pos(m, 0.10 * sign, 0.62), r.aspect < 1 ? 0.78 : 0.40, r.aspect)
          } else if (key === 'approach')
            aim(g, U, pos(-4, 1.3, 1.05), pos(2.2, 0, 0), r.aspect < 1 ? 0.73 : 0.4, r.aspect)
          else aim(g, U, pos(centre - 0.3, 3.2, 0.95), pos(centre + 0.12, 0, 0.7), r.aspect < 1 ? 0.9 : 0.4, r.aspect)
          save('full-' + key, scale, tilt, index)
          g.uni.set(copy)
        }
      }
      ride(route, picks, 807.2)
      const miss = (window.pipeMiss ??= fullApproach(g, rec, 4242, 43, 1))
      const brush = miss.frames.find((f) => f.along >= 0).i
      if (miss.marks.entry !== undefined || miss.how || miss.paid) throw Error('locked on a glance')
      ride(
        miss,
        new Map([
          [brush, 'miss'],
          [brush + 5, 'miss-out'],
        ]),
        807.2,
      )
      const fall = (window.pipeFall ??= fullApproach(g, rec, 285529, -21, 50, 567.2))
      const lost = fall.marks.fall
      if (lost <= fall.marks.entry || !fall.how || fall.paid) throw Error('did not lose the edge')
      ride(
        fall,
        new Map([
          [lost + 2, 'fall'],
          [lost + 8, 'fall-out'],
        ]),
        567.2,
      )
      return shots
    })
    for (const { png, label, ...metrics } of frames) {
      const name = 'steel-' + label + '-' + width + 'x' + height
      await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
      report.push({ name, ...metrics })
      checked.push(name)
    }
  }
  await writeFile('steel.json', JSON.stringify(report, null, 2))
  return { checked, problems }
}
