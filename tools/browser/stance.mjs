// The same moves as joints.ts, with the original camera and every pass enabled.
async (page) => {
  const { readFile, mkdir, writeFile } = await import('node:fs/promises')
  const { hz, captures } = JSON.parse(await readFile('../joints/poses.json', 'utf8'))
  if (hz !== 120 || captures.length !== 44) throw Error('Run joints.ts first')
  const problems = [],
    checked = [],
    report = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?edge=run')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const frames = {
    'rail-straight': [
      ['entry', 0],
      ['balance', 0],
      ['exit', 0],
      ['land', 0],
    ],
    'rail-across': [
      ['entry', 0],
      ['balance', 2],
      ['exit', 3],
      ['land', 0],
    ],
    'rail-other': [
      ['balance', 3],
      ['land', 3],
    ],
    'rail-pop': [
      ['balance', 0],
      ['exit', 16],
      ['land', 0],
    ],
    'rail-hang': [
      ['exit', 1],
      ['fall', 0],
    ],
    'rail-miss': [['approach', 25]],
    'rail-slip': [
      ['entry', 0],
      ['fall', 0],
    ],
    'rail-diagonal': [['balance', 2]],
    'rail-late': [
      ['exit', -2],
      ['land', 0],
    ],
    link: [
      ['tail', 0],
      ['side', 0],
      ['butter', 0],
      ['left', 15],
      ['right', 15],
    ],
    reverse: [
      ['side', 0],
      ['right', 15],
    ],
    shortfall: [
      ['skid', 0],
      ['save', 3],
    ],
    overturn: [['save', 0]],
    rush: [['fall', 8]],
    nollie: [
      ['extend', 0],
      ['air', 2],
      ['top', 0],
      ['land', 5],
    ],
    ollie: [
      ['air', 2],
      ['top', 0],
    ],
    hop: [['top', 0]],
    late: [['top', 0]],
    early: [['extend', 0]],
    nudge: [['extend', 0]],
    nose: [['nose', 19]],
    tail: [['tail', 19]],
    transfer: [
      ['nose', 12],
      ['tail', 12],
    ],
    glance: [['release', 6]],
    bypass: [['gap', 0]],
    low: [
      ['crest', 0],
      ['return', 0],
    ],
    high: [
      ['approach', 0],
      ['crest', 0],
      ['return', 0],
      ['gap', 0],
      ['post', 0],
    ],
    miss: [['post', 10]],
    shifty: [
      ['across', 0],
      ['unwind', 0],
      ['land', -4],
    ],
    'indy-turn': [
      ['across', 0],
      ['unwind', 0],
    ],
    'japan-turn': [
      ['across', 0],
      ['unwind', 0],
    ],
    indy: [['grip', 0]],
    japan: [
      ['reach', 8],
      ['touch', 0],
      ['grip', 10],
      ['open', 14],
      ['land', -6],
    ],
    mute: [['grip', 0]],
    stalefish: [['grip', 0]],
    melon: [['grip', 0]],
    coast: [['top', 0]],
    front: [['top', 0]],
    back: [
      ['air', 15],
      ['top', 0],
      ['land', 5],
    ],
    spin: [['top', 0]],
    grab: [
      ['top', 0],
      ['land', -4],
    ],
    short: [
      ['top', 0],
      ['fall', 18],
      ['up', 16],
    ],
    wash: [
      ['fall', 6],
      ['up', 12],
    ],
    turn: [
      ['right', 0],
      ['left', 0],
    ],
  }
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    for (const { name, mode, seed, marks, moves } of captures) {
      const picks = frames[name].map(([key, adjust]) => [key, marks[key] + adjust])
      const shots = await page.evaluate(
        ({ hz, mode, seed, moves, picks }) => {
          const { game: g, renderer: r } = window.japow
          const { gl, canvas } = r
          r.level = 0
          r.resize()
          const build = (n) => {
            const k = g.build(n)
            if (k >= 0) r.strip(k, g.stage)
            return k
          }
          const interval = 1 / hz
          g.start(seed, mode)
          for (let i = 0; build(64) !== -2; i++) if (i > 5000) throw Error('Unfinished mountain')
          r.freshTrail = r.freshEye = true
          const results = []
          for (const [i, [steer, hold, flags, dt = interval]] of moves.entries()) {
            build(3)
            build(3)
            g.frame(dt, steer, hold, flags, r.aspect, r.quality.far, r.quality.detail)
            if (i !== picks[results.length][1]) continue
            const key = picks[results.length][0]
            r.draw(g, dt)
            const png = canvas.toDataURL()
            if (gl.isContextLost() || gl.getError() || !g.uni.every(Number.isFinite)) throw Error('Invalid pose')
            const { lean, spin, flip, air, tumble, how } = g.hud
            if ((key === 'top' && !air) || (key === 'fall' && !tumble) || (key === 'up' && tumble > 0))
              throw Error('Wrong stage of the move')
            const { width: w, height: h } = canvas
            const original = new Uint8Array(w * h * 4)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, original)
            const draw = r.drawRider
            try {
              r.drawRider = (pass, game) => {
                if (pass !== 'rider') draw.call(r, pass, game)
              }
              r.draw(g, 0)
            } finally {
              r.drawRider = draw
            }
            const without = new Uint8Array(original.length)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, without)
            let seen = 0
            for (let j = 0; j < original.length; j += 4) {
              if (
                Math.abs(original[j] - without[j]) +
                  Math.abs(original[j + 1] - without[j + 1]) +
                  Math.abs(original[j + 2] - without[j + 2]) >
                12
              )
                seen++
            }
            if (seen < w * h * 0.0005 || seen > w * h * 0.4)
              throw Error('Missing rider on ' + key + ' at ' + i + ' with ' + seen + ' pixels')
            results.push({ i, key, w, h, seen, lean, spin, flip, air, tumble, how, png })
            if (results.length === picks.length) break
          }
          return results
        },
        { hz, mode, seed, moves, picks },
      )
      if (shots.length !== picks.length) throw Error('Missing frame on ' + name)
      for (const { png, key, ...shot } of shots) {
        const label = 'stance-' + name + '-' + key + '-' + width + 'x' + height
        await writeFile('tools/shots/' + label + '.png', Buffer.from(png.split(',')[1], 'base64'))
        checked.push(label)
        report.push({ label, ...shot })
      }
    }
  }
  await writeFile('stance.json', JSON.stringify(report, null, 2) + '\n')
  return { problems, checked }
}
