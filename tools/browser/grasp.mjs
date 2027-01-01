// Count the reaching glove and the pixels touching the board.
// Compare the game lens with a second view of the same recorded frame.
async (page) => {
  const { mkdir, readFile, writeFile } = await import('node:fs/promises')
  const { hz, captures } = JSON.parse(await readFile('../joints/poses.json', 'utf8'))
  const clips = captures.filter((c) => c.marks.grip)
  if (hz !== 120 || clips.length !== 7) throw Error('missing grab recordings')
  const problems = [],
    checked = [],
    rows = []
  await mkdir('tools/shots', { recursive: true })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  await page.evaluate(async () => {
    const { renderer: r } = window.japow
    const { riderFs, riderVs } = await import('/src/engine/rider.ts')
    const body = riderFs(false).split('  // Cloth is never flat')[0]
    const vs = riderVs(false)
    // The rest shape has one glove on either side of the centre.
    const colour = 'o=vec4(piece==3&&vQ.x>0.?1.:0.,piece==3&&vQ.x<0.?1.:0.,piece==5?1.:0.,1.);}'
    r.add({ touch: [vs, body + colour], gloves: [vs, body + 'if(piece!=3)discard;' + colour] })
  })
  const sizes = [
    [390, 844],
    [844, 390],
    [1440, 900],
    [390, 699],
    [844, 280],
  ]
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      const { renderer: r, game: g, U } = window.japow
      const { masks, grabView } = await import('/tools/browser/studio.js')
      const { M, RIGHT_FOOT, RUN, TRAINING, RIDING } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      const w = canvas.width,
        h = canvas.height,
        ids = masks(r)
      const pixels = new Uint8Array(4 * w * h)
      function read(hand, full) {
        gl.enable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.depthMask(true)
        gl.depthFunc(gl.LEQUAL)
        ids.begin()
        if (full) gl.clear(gl.DEPTH_BUFFER_BIT)
        r.drawRider(full ? 'gloves' : 'touch', g)
        ids.end()
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        gl.depthFunc(gl.LESS)
        let n = 0,
          edge = 0,
          board = 0
        for (let j = 0; j < pixels.length; j += 4) {
          if (pixels[j + 2] >= 128) board++
          if (pixels[j + hand] < 128) continue
          n++
          if (
            pixels[j + 2] >= 32 ||
            pixels[j - 2] >= 128 ||
            pixels[j + 6] >= 128 ||
            pixels[j - 4 * w + 2] >= 128 ||
            pixels[j + 4 * w + 2] >= 128
          )
            edge++
        }
        return { n, edge, board }
      }
      window.showGrab = ({ name, seed, marks, moves }, right) => {
        const build = (n) => {
          const k = g.build(n)
          if (k >= 0) r.strip(k, g.stage)
          return k
        }
        g.start(seed, RUN + TRAINING + RIDING + (right ? RIGHT_FOOT : 0))
        for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('unfinished mountain')
        const out = []
        let angle = 0,
          previous = 0
        const grip = marks.grip
        const times = new Map([
          [marks.air, 'leave'],
          [grip - 16, 'close'],
          [grip, 'hold'],
          [grip + 18, 'tuck'],
          [marks.land - 10, 'open'],
          [marks.land, 'land'],
        ])
        for (let i = 0; i <= marks.land; i++) {
          const [steer, hold, flags, dt = 1 / 120] = moves[i]
          build(3)
          build(3)
          g.frame(dt, steer, hold, flags, r.aspect, 330, 1)
          // At one size follow every step of contact. The other
          // four use the same three instants on each edge.
          const time = g.motion()[M.held]
          const sample = innerWidth === 844 && innerHeight === 390 && i > marks.air && g.hud.air > 0 && time > previous
          previous = time
          const phase = times.get(i) ?? (sample ? 'grip' + i : '')
          if (!phase) continue
          const m = g.motion(),
            u = g.uni,
            copy = u.slice(),
            kind = m[M.grip_kind]
          if (phase === 'leave') angle = m[M.heading]
          const touching = sample || phase === 'close' || phase === 'hold' || phase === 'tuck'
          const hand = Number((kind === 1 || kind === 3) !== right)
          for (const lens of touching ? ['chase', 'replay'] : ['chase']) {
            if (lens === 'replay') grabView(g, U, M, r.aspect, kind, right, angle)
            const pose = (bone, local) =>
              [0, 4, 8].map((row) => {
                const b = U.rider + 12 * bone + row
                return u[b + 3] + local.reduce((s, x, k) => s + x * u[b + k], 0)
              })
            const points = [
              pose(2, [0, 1.66, 0]),
              pose(17, [0.78, 0.05, 0]),
              pose(18, [-0.78, 0.05, 0]),
              pose(4, [0.532, 0.974, 0.178]),
              pose(6, [-0.532, 0.974, 0.178]),
            ]
            let margin = 1
            for (const p of points) {
              const clip = (j) => p.reduce((v, x, i) => v + x * u[U.view + 4 * i + j], u[U.view + 12 + j])
              margin = Math.min(margin, 0.5 - (0.5 * Math.max(Math.abs(clip(0)), Math.abs(clip(1)))) / clip(3))
              if (clip(3) < 0.1) margin = -1
            }
            r.freshTrail = r.freshEye = true
            r.draw(g, 0)
            const seen = touching ? read(hand, false) : null
            const full = touching ? read(hand, true) : null
            const show =
              phase === 'hold' ||
              phase === 'land' ||
              margin < 0.025 ||
              (lens === 'replay' && (seen.n < 0.48 * full.n || seen.edge < 2))
            if (show) r.draw(g, 0)
            const png = show ? canvas.toDataURL() : ''
            if (!u.every(Number.isFinite) || gl.isContextLost() || gl.getError()) throw Error('bad picture')
            out.push({
              name,
              phase,
              i,
              lens,
              right,
              kind,
              hand,
              margin,
              held: m[M.held],
              air: g.hud.air,
              seen,
              full,
              png,
            })
            u.set(copy)
          }
        }
        return out
      }
    })
    for (const c of clips)
      for (const right of [false, true]) {
        const frames = await page.evaluate(([c, right]) => window.showGrab(c, right), [c, right])
        for (const { png, ...row } of frames) {
          const { phase, lens, i, kind, held, seen, full, margin } = row
          const label = ['grasp', c.name, right ? 'right' : 'left', phase, lens, width + 'x' + height].join('-')
          if (png) await writeFile('tools/shots/' + label + '.png', Buffer.from(png.split(',')[1], 'base64'))
          checked.push(label)
          rows.push({ label, ...row })
          if (margin < 0.02) problems.push([label, 'lost tips or head', margin])
          if (seen) {
            if (kind < 1 || kind > 5 || !held || !full.n || !seen.board)
              problems.push([label, 'no contact', i, kind, held])
            if (lens === 'replay' && (seen.n < 0.48 * full.n || seen.edge < 2))
              problems.push([label, 'hidden grip', i, seen, full])
          }
          if (phase === 'land' && row.air > 0) problems.push([label, 'missed landing'])
        }
        for (const lens of ['chase', 'replay']) {
          const points = frames.filter((x) => x.lens === lens && x.full)
          const seen = points.reduce((s, p) => s + p.seen.n, 0)
          const total = points.reduce((s, p) => s + p.full.n, 0)
          const edge = points.reduce((s, p) => s + p.seen.edge, 0)
          // Let a spin hide the glove as it goes round the far
          // side. Still require a quarter second of continuous contact.
          if (width === 844 && height === 390) {
            let run = 0,
              longest = 0
            for (const p of points) {
              run = p.seen.n >= 0.3 * p.full.n && p.seen.edge ? run + 1 : 0
              longest = Math.max(longest, run)
            }
            if (longest < hz * 0.25) problems.push([c.name, right, lens, 'short glimpse', longest])
          }
          const target = lens === 'replay' ? 0.55 : c.name.startsWith('indy') ? 0.65 : c.name === 'melon' ? 0.36 : 0.2
          if (seen < total * target || edge === 0)
            problems.push([c.name, right, width, height, lens, 'hidden edge', seen, total, edge])
        }
      }
  }
  await writeFile('grasp.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
