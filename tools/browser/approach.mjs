// Replay the approaches with the tightest sight lines. Count the pixels
// of the marker, then hide the rider, spray and intervening gate to measure
// what is lost to the foreground. Leave shadows alone in both pictures.
async (page) => {
  const { readFile, mkdir, writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    data = []
  const folder = '../waves/'
  const { rides } = JSON.parse(await readFile(folder + 'rides.json', 'utf8'))
  page.on('pageerror', (err) => problems.push(err.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await mkdir('tools/shots', { recursive: true })
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const cases = {
    'ranked-3233423-fast-33': [6, 8],
    'ranked-4242-careful-33': [13, 22, 44],
    'practice-4242-careful-161': [19],
    'practice-3233423-fast-161': [5, 37, 38, 39],
    'ranked-4242-fast-33': [16, 18],
    'practice-4242-fast-161': [25, 27, 38],
    'ranked-3233423-careful-33': [11],
    'ranked-1504815-fast-33': [14],
    'ranked-123472-fast-33': [47],
    'ranked-254661-fast-33': [11],
    'ranked-285529-careful-33': [7],
  }
  const sizes = [
    [390, 844],
    [844, 390],
    [844, 280],
    [1440, 900],
  ]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    for (const [label, picks] of Object.entries(cases)) {
      const tape = (await readFile(folder + label + '.bin')).toString('base64')
      const { seed, mode, checks } = rides.find((x) => x.label === label)
      const shots = await page.evaluate(
        async ({ label, picks, tape, seed, mode, checks }) => {
          const { D, U, M, MOVE, TICK, LOCK, INST, BINS } = await import('/src/engine/module.ts')
          const { game: g, renderer: r } = window.japow
          const { canvas, gl } = r
          const steps = Uint8Array.from(atob(tape), (c) => c.charCodeAt(0)),
            m = new DataView(steps.buffer)
          r.level = 0
          r.resize()
          g.start(seed, mode)
          for (let i = 0; ; i++) {
            const k = g.build(64)
            if (k === -2) break
            if (k >= 0) r.strip(k, g.stage)
            if (i > 5000) throw Error('build')
          }
          const events = []
          for (const k of picks) {
            const kind = checks[k].chunk,
              s = 60 * (k + 1) + [24, 45, 41, 20, 27.7, 32, 27, 29.7][kind]
            for (const distance of [48, 42, 38]) events.push({ k, kind, s, distance })
          }
          const read = () => {
            r.draw(g, 0)
            const b = new Uint8Array(canvas.width * canvas.height * 4)
            gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, b)
            return b
          }
          const pixels = (a, b) => {
            let n = 0
            for (let j = 0; j < a.length; j += 4) {
              if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 12) n++
            }
            return n
          }
          const pics = []
          for (let i = 0; events.length && i < steps.length / MOVE; i++) {
            const strip = g.prepare(),
              j = i * MOVE
            if (strip >= 0) r.strip(strip, g.stage)
            g.frame(
              m.getUint16(j, true) / TICK,
              m.getInt8(j + 2) / LOCK,
              steps[j + 3] & 3,
              steps[j + 3] >> 2,
              r.aspect,
              r.quality.far,
              r.quality.detail,
            )
            const { k, kind, s, distance } = events[0]
            const atMark = g.hud.metres + 60 >= s - distance - 0.01
            // A bird switches sides on this approach. Check every
            // frame of its climb, including those between markers.
            if (!atMark && !(label === 'ranked-3233423-fast-33' && k === 6 && distance < 48)) continue
            if (atMark) events.shift()
            const pose = g.motion(),
              dist = s + pose[M.z]
            if (atMark && Math.abs(dist - distance) > 0.6) throw Error('Bad approach')
            const x = pose[M.x] + dist * Math.tan(g.aim(dist, true) + g.hud.dir)
            const mark = [],
              front = []
            let at = 0
            for (let b = 0; b < BINS; b++)
              for (let n = 0; n < g.draws[D.counts + b]; n++) {
                const t = at++ * INST,
                  type = Math.floor(b / 3),
                  gap = s + g.inst[t + 2] + g.uni[U.org + 2]
                const kinds = [[7], [3], [3], [6], [6, 11], [1], [9, 10], [6, 11]][kind]
                if (
                  kinds.includes(type) &&
                  Math.abs(gap) < 0.5 &&
                  (kind !== 5 || Math.abs(x - g.inst[t] - g.uni[U.org]) < 4.6)
                )
                  mark.push([t + 3, g.inst[t + 3]])
                else if (gap > 1) front.push([t + 3, g.inst[t + 3]])
              }
            const put = (list, on) => {
              for (const [i, v] of list) g.inst[i] = on ? v : 0
            }
            r.freshTrail = r.freshEye = true
            const full = read()
            const key = ['approach', label, k, atMark ? distance : 'f' + i, innerWidth + 'x' + innerHeight].join('-')
            const png = atMark && distance === 42 ? canvas.toDataURL() : null
            const rider = r.drawRider,
              cloud = g.draws[D.puffs]
            let visible, open, body, whole
            try {
              put(mark, false)
              visible = pixels(full, read())
              put(mark, true)
              r.drawRider = (pass, game) => {
                if (pass !== 'rider') rider.call(r, pass, game)
              }
              body = pixels(full, read())
              put(front, false)
              g.draws[D.puffs] = 0
              const empty = read()
              put(mark, false)
              open = pixels(empty, read())
              put(mark, true)
              r.drawRider = rider
              whole = pixels(empty, read())
            } finally {
              r.drawRider = rider
              g.draws[D.puffs] = cloud
              put(front, true)
              put(mark, true)
            }
            if (gl.getError() || gl.isContextLost()) throw Error('bad WebGL')
            pics.push({
              key,
              label,
              i,
              kind,
              k,
              distance: atMark ? distance : dist,
              mark: mark.length,
              visible,
              open,
              body,
              whole,
              png,
            })
          }
          if (events.length) throw Error('Short tape ' + label)
          return pics
        },
        { label, picks, tape, seed, mode, checks },
      )
      for (const { png, ...row } of shots) {
        data.push(row)
        checked.push(row.key)
        if (png) await writeFile('tools/shots/' + row.key + '.png', Buffer.from(png.split(',')[1], 'base64'))
        if (!row.mark || row.visible < 6 || row.visible < 0.5 * row.open)
          problems.push(row.key + ' marker ' + row.visible + '/' + row.open)
        if (!row.whole || row.body < 0.92 * row.whole) problems.push(row.key + ' rider ' + row.body + '/' + row.whole)
      }
    }
  }
  await writeFile('approach.json', JSON.stringify(data, null, 2))
  return { checked, problems }
}
