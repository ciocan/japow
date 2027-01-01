// The same ride with the rider lit in white. Read its depth before
// and after removing the station, cable, chair and trees.
// Keep the browser controls in the frame that the player sees.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    rows = []
  await mkdir('tools/shots', { recursive: true })
  page.on('pageerror', (e) => problems.push(e.message))
  const sizes = [
    [844, 280],
    [390, 844],
    [844, 390],
    [390, 699],
    [1440, 900],
  ]
  for (const name of ['rusutsu', 'hirafu']) {
    await page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] })
    await page.goto('http://localhost:4173/' + name)
    await page.waitForSelector('#app[data-screen="above"]', { timeout: 40000 })
    await page.click('#drop')
    await page.waitForSelector('#app[data-screen="riding"]', { timeout: 20000 })
    await page.keyboard.press('p')
    await page.waitForSelector('#app[data-screen="paused"]')
    const count = await page.evaluate(async () => {
      await document.fonts.ready
      const { renderer: r, game: g, show } = window.japow
      const { riderFs, riderVs } = await import('/src/engine/rider.ts')
      const body = riderFs(false).split('  // Cloth is never flat')[0]
      r.add({ occupied: [riderVs(false), body + 'o=vec4(1.,piece==0 ? 1.:0.,piece==2 ? 1.:0.,1.);}'] })
      show('riding')
      return g.map.lifts.length
    })
    await page.waitForSelector('#app[data-screen="riding"]')
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const dims = width + 'x' + height
      await page.evaluate(async () => {
        const { renderer: r } = window.japow
        const { gl, canvas } = r
        const { masks } = await import('/tools/browser/studio.js')
        r.level = 0
        r.resize()
        const { width: w, height: h } = canvas
        const ids = masks(r)
        const data = new Uint8Array(4 * w * h)
        const frame = (g, phase) => {
          // Start each view with an empty trail and no camera blur.
          r.freshTrail = r.freshEye = true
          r.draw(g, 1 / 60)
          const measure = (remove) => {
            gl.enable(gl.DEPTH_TEST)
            gl.disable(gl.BLEND)
            gl.depthMask(true)
            gl.depthFunc(gl.LEQUAL)
            ids.begin()
            if (remove) gl.clear(gl.DEPTH_BUFFER_BIT)
            r.drawRider('occupied', g)
            ids.end()
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
            let count = 0,
              body = 0,
              head = 0,
              hit = 0
            let x0 = innerWidth,
              x1 = 0,
              y0 = innerHeight,
              y1 = 0
            const skip = document.querySelector('#skip').getBoundingClientRect()
            for (let i = 0; i < data.length; i += 4) {
              if (data[i] < 128) continue
              count++
              if (data[i + 1] > 127) body++
              if (data[i + 2] > 127) head++
              const index = i / 4
              const x = (((index % w) + 0.5) * innerWidth) / w,
                y = ((h - 0.5 - Math.floor(index / w)) * innerHeight) / h
              x0 = Math.min(x, x0)
              x1 = Math.max(x, x1)
              y0 = Math.min(y, y0)
              y1 = Math.max(y, y1)
              if (skip.width > 0 && x > skip.left - 3 && x < skip.right + 3 && y > skip.top - 3 && y < skip.bottom + 6)
                hit++
            }
            return { count, body, head, hit, x0, x1, y0, y1 }
          }
          const seen = measure(false),
            full = measure(true)
          gl.depthFunc(gl.LESS)
          r.draw(g, 0)
          if (gl.getError() || gl.isContextLost() || !g.uni.every(Number.isFinite)) throw Error('bad frame')
          const button = document.querySelector('#skip').getBoundingClientRect()
          return {
            phase,
            seen,
            full,
            button: [button.x, button.y, button.width, button.height],
            chair: g.hud.chair,
            canSkip: g.canSkip(),
          }
        }
        window.captureStation = frame
      })
      for (const trip of ['ride', 'shared', 'queue', 'entry'])
        for (let id = 0; id < count; id++) {
          const shared = trip === 'shared',
            queue = trip === 'queue',
            entry = trip === 'entry'
          await page.evaluate(
            async ({ id, shared, queue, entry }) => {
              const { game: g, renderer: r, step, input, together } = window.japow
              // Hold the common clock at the same origin for both
              // mountains. The lift keeps running between pictures.
              together.before = () => {}
              const { others } = together
              together.after = () => {}
              others.clear()
              const lift = g.map.lifts[id]
              const { line, gauge } = lift
              const a = Math.atan2(line.at(-3) - line[0], line[2] - line.at(-1))
              const x = line[0] + (Math.cos(a) * gauge) / 2,
                z = line[2] + (Math.sin(a) * gauge) / 2
              if (entry) {
                const { platform } = await import('/src/engine/resort.ts')
                const p = platform(lift, 0)
                const side = Math.sign(gauge)
                const u = p.gate ? side * (p.reach + 2.35) : p.readers[0]
                const v = p.gate || p.rear - 2.2
                g.startHill(
                  line[0] + Math.cos(a) * u + Math.sin(a) * v,
                  line[2] + Math.sin(a) * u - Math.cos(a) * v,
                  p.gate ? a - (side * Math.PI) / 2 : a,
                )
                g.setLifts(0, true)
              } else if (queue) {
                // Pick the exact starting place used by the labels on the map.
                const { lineup } = await import('/src/engine/resort.ts')
                const start = lineup(
                  g.map,
                  g.map.names.find((p) => p.lift && p.text === lift.name),
                )
                g.startHill(start.x, start.z, start.dir)
                // A carrier passes the stripe just as the rear boot comes free.
                g.setLifts(1000 * (12 / lift.creep - 1.23), true)
              } else {
                g.startHill(x - 2 * Math.sin(a), z + 2 * Math.cos(a), a)
                g.setLifts(0, true)
              }
              r.hill.scenery.reset()
              const take = input.take
              const walk = () => {
                const h = g.hud
                const d = Math.atan2(x + 24 * Math.sin(a) - h.x, h.z - z + 24 * Math.cos(a)) - h.dir
                const brake = h.speed > 2.5
                return {
                  steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(d), Math.cos(d)) * 2)),
                  hold: brake ? 2 : 0,
                  flags: brake ? 32 : 0,
                }
              }
              let frame = 0,
                aboard = -1,
                off = -1
              window.moveChair = (phase) => {
                const entering = phase === 'board'
                input.take = entering ? walk : () => ({ steer: 0, hold: 0, flags: 0 })
                const ride = () => {
                  g.fillHill()
                  const { steer, hold, flags } = input.take()
                  g.frame(1 / 60, steer, hold, flags, r.aspect, r.quality.far, r.quality.detail)
                  frame++
                  if (queue) {
                    if (aboard < 0 && g.hud.chair >= 0) aboard = frame
                    if (aboard >= 0 && off < 0 && g.hud.chair < 0) off = frame
                  }
                }
                try {
                  if (entry) {
                    const cabin = lift.seat === 2
                    const stages = cabin
                      ? { arrival: 1, boot: 47, lift: 133, reader: 189, step: 238, inside: 263, rope: 320, corner: 430 }
                      : { arrival: 1, boot: 47, lift: 72, reader: 119, step: 165, inside: 194, rope: 253, corner: 305 }
                    if (phase === 'aboard') {
                      while (g.hud.chair < 0 && frame < 60 * 48) ride()
                      if (g.hud.chair < 0 || g.hud.lift !== id) throw Error('wrong gate ' + id)
                    } else while (frame < stages[phase] - 1) ride()
                  } else if (queue) {
                    const cabin = lift.seat === 2
                    const before = cabin
                      ? { reach: 32, open: 49, stride: 77, push: 119, cross: 189, line: 305 }
                      : { reach: 32, open: 49, stride: 87, push: 108, cross: 187, line: 282 }
                    // Keep the original ramp samples. Follow both boots until the board moves again.
                    const after = cabin
                      ? {
                          exit: 2,
                          slide: 16,
                          post: 33,
                          coast: 48,
                          turn: 62,
                          gate: 88,
                          clear: 114,
                          ramp: 133,
                          out: 224,
                          approach: 340,
                          past: 439,
                          stop: 518,
                          fastening: 579,
                          ride: 680,
                        }
                      : {
                          exit: 2,
                          slide: 16,
                          post: 33,
                          coast: 48,
                          turn: 62,
                          gate: 88,
                          clear: 114,
                          ramp: 129,
                          out: 205,
                          approach: 321,
                          past: 335,
                          stop: 372,
                          fastening: 400,
                          ride: 455,
                        }
                    if (phase in before) {
                      while (frame < before[phase] - 1) ride()
                    } else if (phase === 'look' || phase === 'seat') {
                      const lead = phase === 'look' ? (cabin ? 46 : 20) : 0
                      while (frame < 60 * lift.every + 74 - lead) ride()
                    } else if (phase === 'sit') {
                      while (aboard < 0 && frame < 1800) ride()
                      if (g.hud.lift !== id) throw Error('wrong seat ' + id)
                      for (let i = 0; i < 69; i++) ride()
                    } else if (phase === 'rise' || phase === 'stand') {
                      if (phase === 'rise') g.skipLift()
                      const left = phase === 'rise' ? 1.6 : 0.55
                      const length = lift.gap * (line.length / 3 - 1)
                      const mark = 1 - (6 + lift.creep * left) / length
                      while (g.hud.chair >= 0 && g.hud.chair < mark && frame < 6000) ride()
                      if (g.hud.chair < mark) throw Error('missed exit ' + id)
                    } else {
                      while (g.hud.chair >= 0 && frame < 6000) ride()
                      if (off < 0) throw Error('still on chair ' + id)
                      while (frame < off + after[phase]) ride()
                    }
                  } else if (entering) {
                    for (let i = 0; i < 2400 && (i === 0 || g.hud.chair < 0); i++) ride()
                    if (g.hud.lift !== id) throw Error('wrong lift ' + id)
                  } else if (phase === 'off') {
                    for (let i = 0; i < 2400 && g.hud.chair >= 0; i++) ride()
                    if (g.hud.chair >= 0) throw Error('still on chair')
                  } else {
                    if (phase === 'top') g.skipLift()
                    // Wait for the view to settle after each thumb reversal.
                    const n = {
                      sit: 100,
                      // Follow the reach, the swing and both sides of the hall.
                      reach: 234,
                      catch: 25,
                      early: 19,
                      mid: 21,
                      down: 26,
                      lock: 23,
                      settle: 25,
                      walls: 490,
                      climb: 49,
                      high: 1799,
                      left: 359,
                      right: 359,
                      forward: 359,
                      top: 15,
                      away: 120,
                    }[phase]
                    const side = phase === 'left' ? -1 : phase === 'right' ? 1 : 0
                    input.take = () => ({ steer: side, hold: 0, flags: 0 })
                    for (let i = 0; i < n; i++) ride()
                  }
                  step(1 / 60)
                  frame++
                  if (shared) {
                    const left = 840000,
                      now = left + g.aboard * 1000
                    const many = [2, 1, 4, 4, 0][g.map.lifts[id].seat]
                    const list = Array.from({ length: many }, (_, id) => ({ id, name: '', colour: (id + 1) % 16 }))
                    if (phase === 'sit')
                      others.frame(
                        {
                          type: 'frame',
                          time: Math.round(now),
                          gone: [],
                          moves: [],
                          new: list,
                          chairs: list.map((e) => ({ id: e.id, lift: id, seat: e.id, departed: left })),
                        },
                        now,
                      )
                    if (g.hud.chair >= 0 && phase !== 'board') {
                      others.step(now, 16, g.aboard % 84, { lift: id, t: g.aboard })
                      const present = [...others.all.values()].filter((r) => r.here && r.seated && !r.inside)
                      if (present.length !== many)
                        throw Error('wrong count ' + id + ' ' + phase + ' ' + present.length + ' ' + many)
                    }
                  }
                  return window.captureStation(g, phase)
                } finally {
                  input.take = take
                }
              }
            },
            { id, shared, queue, entry },
          )
          const views = entry
            ? ['arrival', 'boot', 'lift', 'reader', 'step', 'inside', 'rope', 'corner', 'aboard']
            : queue
              ? [
                  'reach',
                  'open',
                  'stride',
                  'push',
                  'cross',
                  'line',
                  'look',
                  'seat',
                  'sit',
                  'rise',
                  'stand',
                  'exit',
                  'slide',
                  'post',
                  'coast',
                  'turn',
                  'gate',
                  'clear',
                  'ramp',
                  'out',
                  'approach',
                  'past',
                  'stop',
                  'fastening',
                  'ride',
                ]
              : [
                  'board',
                  'sit',
                  'reach',
                  'catch',
                  'early',
                  'mid',
                  'down',
                  'lock',
                  'settle',
                  'walls',
                  'climb',
                  'high',
                  'left',
                  'right',
                  'forward',
                  'top',
                  'off',
                  'away',
                ]
          for (const phase of views) {
            if (shared && phase === 'top') break
            const label =
              'boarding-' +
              (entry ? 'entry-' : shared ? 'full-' : queue ? 'queue-' : '') +
              name +
              '-' +
              id +
              '-' +
              phase +
              '-' +
              dims
            const { seen, full, button, chair, canSkip } = await page.evaluate(
              (phase) => window.moveChair(phase),
              phase,
            )
            const share = seen.count / Math.max(1, full.count)
            // The frame and seat can hide part of a boot or jacket.
            // Hold a tighter limit for the helmet.
            if (full.count < 64 || share < 0.7) problems.push([label, 'blocked', share])
            if (!full.head || seen.head < 0.8 * full.head)
              problems.push([label, 'helmet', seen.head / Math.max(1, full.head)])
            if (full.hit > 0) problems.push([label, 'button', full.hit])
            if (canSkip !== button[2] > 0) problems.push([label, 'control', button[2]])
            if (full.x0 < 2 || full.x1 > width - 2 || full.y0 < 2 || full.y1 > height - 2)
              problems.push([label, 'cropped'])
            if (id === 0 || id === 5 || share < 0.7 || full.hit > 0 || seen.head < 0.8 * full.head)
              await page.screenshot({ path: 'tools/shots/' + label + '.png' })
            rows.push({ label, name, id, phase, width, height, seen, full, button, chair, share })
            checked.push(label)
          }
        }
      console.log(name, dims, checked.length, problems.length)
      await writeFile('boarding.json', JSON.stringify({ rows, problems }) + '\n')
    }
  }
  return { checked, problems }
}
