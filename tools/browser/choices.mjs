// Can a rider still turn for the narrow opening when both gates come into view?
// Keep the cautious approach fixed. Try the same choice at five reaction times.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const problems = [], checked = [], views = [], turns = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('choices')
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1 })
  await page.goto('http://localhost:4173/?old')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const seeds = await page.evaluate(async () => {
    const { Recorder } = await import('/src/engine/recording.ts')
    window.japow.tape = new Recorder(window.japow.game)
    return (await import('/tests/waves.ts')).toGreatGate
  })
  for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    for (const seed of seeds) {
      const samples = await page.evaluate(async (seed) => {
        const { RANKED } = await import('/src/engine/mode.ts')
        const { D, U, BINS, INST, M, OVER, E } = await import('/src/engine/module.ts')
        const { choose, openings } = await import('/tests/choices.ts')
        const { safeTurn } = await import('/tests/waves.ts')
        const { sightline } = await import('/tools/browser/sightline.ts')
        const { markers } = await import('/tools/browser/markers.js')
        const { game: g, renderer: r, tape } = window.japow
        g.motion()
        const view = sightline(g)
        view.reset()
        const strip = (k) => {
          if (k >= 0) r.strip(view.save(k), g.stage)
        }
        r.level = 0
        r.resize()
        g.start(seed, RANKED)
        tape.reset()
        for (let j = 0; ; j++) {
          const k = g.build(64)
          if (k === -2) break
          if (j > 5000) throw Error('Short mountain')
          strip(k)
        }
        const samples = []
        let twins = 0, last = 0
        for (let frame = 1; frame <= 5400; frame++) {
          const steer = frame === 1 ? 0 : safeTurn(g)
          strip(g.prepare())
          g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail, tape.at)
          const h = g.hud
          if (h.mode === OVER || h.skid) throw Error('Lost the safe line')
          for (const [event, kind] of g.events) if (event === E.line && kind === 1) twins++
          if (h.metres >= 1210) {
            if (twins !== samples.length) throw Error('Missed a pair of gates')
            return samples
          }
          // The fence stands 45 m into a 60 m chunk. Start looking at 42 m.
          const k = 1 + Math.floor(h.metres / 60)
          if (h.chunk !== 1 || k > 20 || k === last) continue
          const s = 60 * k + 45
          const distance = s + g.motion()[M.z]
          if (distance > 42.01) continue
          const pair = openings(g, s), front = []
          let i = 0
          for (let bin = 0; bin < BINS; bin++) {
            for (let j = 0; j < g.draws[D.counts + bin]; j++, i += INST)
              if (s + g.inst[i + 2] + g.uni[U.org + 2] > 1) front.push([i + 3, g.inst[i + 3]])
          }
          const { marks, png } = markers(g, r, pair.map((p) => [[p.index, p.scale]]), front, true)
          const gates = pair.map((p, j) => ({ ...p, ...marks[j], clear: view.sight(p.x, s).clear }))
          const x = choose(gates)
          // Stay on the safe line while either opening is hidden. Report a late sighting too.
          if (x === undefined && distance > 30) continue
          samples.push({ seed, k, frame, distance, speed: h.speed, s, x, gates, png })
          last = k
        }
        throw Error('Short ride')
      }, seed)
      for (const { png, ...sample } of samples) {
        const key = [seed, sample.k, width + 'x' + height].join('-')
        checked.push(key)
        await writeFile('choices/' + key + '.png', Buffer.from(png.split(',')[1], 'base64'))
        if (sample.x === undefined || sample.distance < 41.4) problems.push(key + ' late sighting')
        views.push({ key, ...sample })
      }
    }
  }
  // The same opening seen on the same frame gives the same controls at every size.
  const tried = new Set()
  for (const { seed, k, frame, x, s } of views) {
    if (x === undefined) continue
    const key = [seed, k, frame, x].join('-')
    if (tried.has(key)) continue
    tried.add(key)
    const attempts = await page.evaluate(async ({ seed, seen }) => {
      const { tryTurn } = await import('/tests/choices.ts')
      const { game: g, tape } = window.japow
      return [0, 15, 30, 45, 60].map((wait) => {
        const { moves, ...run } = tryTurn(g, tape, seed, seen, wait)
        return { wait, ...run, data: btoa(String.fromCharCode(...moves)) }
      })
    }, { seed, seen: { frame, x, s } })
    for (const { data, ...attempt } of attempts) {
      const file = [seed, k, frame, attempt.wait].join('-') + '.bin'
      await writeFile('choices/' + file, Buffer.from(data, 'base64'))
      turns.push({ seed, k, frame, ...attempt, file })
      // The hit out of the long bend has two clean passes in choices.test.ts.
      const expected = seed === 123472 && k === 16 ? 'fall' : 'narrow'
      if (!attempt.wait && attempt.result !== expected) problems.push(file + ' ' + attempt.result)
    }
  }
  await writeFile('choices/report.json', JSON.stringify({ views, turns }, null, 2))
  return { checked, problems }
}
