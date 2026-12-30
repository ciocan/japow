// Compare the same equipment and pose from the game camera and near the snow.
// Read the uploaded vertices here only. Riding never waits for a readback.
async (page) => {
  const { readFile, writeFile, mkdir } = await import('node:fs/promises')
  const { createHash } = await import('node:crypto')
  const problems = [],
    checked = [],
    counts = []
  const { hz, captures } = JSON.parse(await readFile('../joints/poses.json', 'utf8'))
  const moves = ['japan', 'nollie', 'ollie'].map((name) => captures.find((c) => c.name === name))
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    const seen = new Set()
    const tag = width + 'x' + height
    for (const name of [
      'duck',
      'forward',
      'right',
      'right-forward',
      'stock',
      'nose',
      'taper',
      'setback',
      'flex',
      'reset',
    ]) {
      const { shots, changes, bytes } = await page.evaluate(
        async ({ name, close, moves, hz }) => {
          const { aim } = await import('/tools/browser/studio.js')
          const {
            M,
            RUN,
            PRACTICE,
            TRAINING,
            FORWARD_STANCE,
            RIGHT_FOOT,
            POWDER_NOSE,
            TAPERED_TAIL,
            SET_BACK,
            RIDING,
            JUMP,
            SPIN_LEFT,
          } = await import('/src/engine/module.ts')
          const { game: g, renderer: r, U } = window.japow
          const { gl, canvas } = r
          const stock = r.body.v,
            data = new Float32Array(stock.length)
          r.level = 0
          r.resize()
          const right = name.startsWith('right'),
            forward = name.endsWith('forward')
          const powder = ['stock', 'nose', 'taper', 'setback', 'flex'].includes(name)
          const { POWDER_BOARD } = await import('/src/engine/mode.ts')
          const setup =
            name === 'flex'
              ? POWDER_BOARD
              : name === 'setback'
                ? POWDER_NOSE + TAPERED_TAIL + SET_BACK
                : name === 'taper'
                  ? POWDER_NOSE + TAPERED_TAIL
                  : name === 'nose'
                    ? POWDER_NOSE
                    : 0
          const mode =
            RUN +
            (powder ? RIDING : PRACTICE) +
            TRAINING +
            setup +
            (forward ? FORWARD_STANCE : 0) +
            (right ? RIGHT_FOOT : 0)
          r.equip(mode)
          const tail = g.fit(stock, mode)
          gl.bindBuffer(gl.ARRAY_BUFFER, r.riderV)
          gl.getBufferSubData(gl.ARRAY_BUFFER, 0, data)
          const at = data.length - tail.length
          let changes = 0
          for (let i = 0; i < data.length; i++) {
            if (data[i] !== stock[i]) changes++
            if (data[i] !== (i >= at ? tail[i - at] : stock[i])) throw Error('wrong equipment at ' + i)
          }
          if ((right || forward || setup !== 0) !== changes > 0) throw Error('unchanged setup or failed reset')
          if (name === 'reset') return { shots: {}, changes, bytes: tail.byteLength }
          const shots = {}
          const build = (n) => {
            const k = g.build(n)
            if (k >= 0) r.strip(k, g.stage)
            return k
          }
          function ride(end, back = false, seed = 4242) {
            g.start(seed, mode)
            for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('Unfinished mountain')
            for (let i = 0; i <= end; i++) {
              build(3)
              build(3)
              const steer = i < 154 ? 0 : Math.floor((i - 154) / 63) % 2 === 0 ? 0.92 : -0.92
              g.frame(1 / 60, steer, 0, back && i === 72 ? JUMP | SPIN_LEFT : 0, r.aspect, 330, 1)
            }
            if (Math.cos(g.hud.spin) < 0 !== back || g.hud.air || g.hud.tumble) throw Error('wrong stance')
          }
          function frame(label, target, eye, fov) {
            const u = g.uni,
              base = u.slice()
            if (target) {
              const point = (xyz) =>
                [0, 4, 8].map((row) => {
                  const b = U.rider + 16 * 12 + row
                  return u[b] * xyz[0] + u[b + 1] * xyz[1] + u[b + 2] * xyz[2] + u[b + 3]
                })
              aim(g, U, point(eye), point(target), fov, r.aspect)
            }
            if (label === 'japan') {
              // Check the whole gesture, including the free hand. The
              // eye for this study is below the ordinary chase camera.
              const screen = (x, y, z) => {
                const row = (k) =>
                  u[U.view + k] * x + u[U.view + k + 4] * y + u[U.view + k + 8] * z + u[U.view + k + 12]
                const w = row(3)
                return [row(0) / w, row(1) / w, w]
              }
              const part = (n, x, y, z) => {
                const pt = [0, 4, 8].map((row) => {
                  const k = U.rider + n * 12 + row
                  return u[k] * x + u[k + 1] * y + u[k + 2] * z + u[k + 3]
                })
                const p = screen(...pt)
                if (!(p[2] > 0 && Math.abs(p[0]) < 0.9 && Math.abs(p[1]) < 0.87))
                  throw Error('cropped pose ' + name + ' ' + n)
                return p
              }
              const head = part(2, 0, 1.55, -0.01)
              part(14, 0.532, 0.974, 0.178)
              part(15, -0.532, 0.974, 0.178)
              part(17, 0.78, 0.05, 0)
              part(18, -0.78, 0.05, 0)
              const off = window.japow.D.counts
              let first = 0
              for (let j = 0; j < 21; j++) first += g.draws[off + j]
              for (let j = first; j < first + g.draws[off + 21]; j++) {
                const [x, y, z, s] = g.inst.subarray(j * 8, j * 8 + 4)
                const [a, b, w] = screen(x, y, z)
                if (w <= 0) continue
                const gap =
                  Math.hypot((a - head[0]) * r.aspect, b - head[1]) * head[2] * u[U.basis + 3] -
                  (0.24 * s * head[2]) / w
                if (gap < 0.17) throw Error('bird over the helmet ' + name + ' ' + gap)
              }
            }
            new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
            r.freshTrail = r.freshEye = true
            r.draw(g, 1 / 60)
            if (!r.calls || !r.tris || gl.isContextLost() || gl.getError()) throw Error('could not draw ' + label)
            if (label === 'profile' || label === 'tail') {
              // An eye on the low side of a turn can be under the snow.
              // Require the navy top sheet in the centre of the study.
              const area = new Uint8Array(384 * 192 * 4)
              gl.readPixels(canvas.width / 2 - 192, canvas.height / 2 - 96, 384, 192, gl.RGBA, gl.UNSIGNED_BYTE, area)
              let blue = 0
              for (let i = 0; i < area.length; i += 4) if (area[i] < 105 && area[i + 2] > area[i] + 26) blue++
              if (blue < 1000) throw Error('missing top sheet ' + name + ' ' + label + ' ' + blue)
            }
            shots[label] = canvas.toDataURL()
            u.set(base)
          }
          if (powder) {
            const { Recorder } = await import('/src/engine/recording.ts')
            const tape = new Recorder(g)
            for (const back of [false, true]) {
              g.start(7717, mode)
              tape.reset()
              for (let k = 0; build(64) !== -2; k++) if (k > 5000) throw Error('Unfinished mountain')
              for (let i = 0; i <= 536; i++) {
                build(6)
                const steer = i < 154 || i > 476 ? 0 : Math.floor((i - 154) / 63) % 2 === 0 ? 0.92 : -0.92
                g.frame(1 / 60, steer, 0, back && i === 72 ? JUMP | SPIN_LEFT : 0, r.aspect, 330, 1, tape.at)
                if (i === 416 && !back && name === 'taper') frame('entry')
                if (i === 145 && !back && close) {
                  if (name === 'stock' || name === 'nose') frame('profile', [0.578, 0.052, 0], [0.87, 0.27, 0.93], 0.39)
                  if (name === 'nose' || name === 'taper') frame('tail', [-0.555, 0.038, 0], [-0.82, 0.27, 0.9], 0.39)
                  if (name === 'setback' || name === 'taper') frame('boots', [0, 0.065, 0], [0.09, 1.56, 0.52], 0.49)
                  if (name !== 'flex') frame('plan', [0.075, 0.23, 0], [0.3, 1.93, 1.06], 0.62)
                }
              }
              if (tape.moves || g.hud.groom > 0.32 || g.hud.tumble || g.hud.air || Math.cos(g.hud.spin) < 0 !== back)
                throw Error('wrong powder line')
              if (back || name !== 'taper') frame(back ? 'reverse' : 'glide')
              if (close) {
                if (back || name !== 'taper')
                  frame(back ? 'trail' : 'leading', [0.62, 0.02, 0], [0.71, 0.32, 1.25], 0.55)
                if (back && name !== 'stock') frame('kick', [-0.62, 0.02, 0], [-0.71, 0.32, 1.25], 0.55)
              }
            }
            if (name === 'setback' || name === 'flex')
              for (const run of moves.slice(1)) {
                const nose = run.name === 'nollie'
                g.start(run.seed, run.mode + setup)
                for (let k = 0; build(64) !== -2; k++) if (k > 5000) throw Error('unfinished mountain')
                for (const [steer, hold, flags, dt = 1 / hz] of run.moves.slice(0, run.marks.extend - 3)) {
                  build(6)
                  g.frame(dt, steer, hold, flags, r.aspect, 330, 1)
                }
                const sample = g.motion()
                if (sample[M.coiled] < 0.28 || sample[M.centre] > 0 !== nose) throw Error('unloaded jump')
                frame(run.name)
                if (close) frame(run.name + '-edge', [0, 0.07, 0], [0.1, 0.48, 1.9], 0.57)
              }
            return { shots, changes, bytes: tail.byteLength }
          }
          ride(154)
          frame('flat')
          if (close) {
            frame('toes', [0, 0.092, 0], [0.16, 0.46, 1.08], 0.55)
            frame('heels', [-0.022, 0.19, 0], [-0.12, 0.4, -1.34], 0.59)
            frame('body', [0, 0.62, 0], [1.68, 1.38, 1.94], 0.67)
          }
          ride(right ? 274 : 211)
          frame('carve')
          ride(right ? 211 : 274)
          frame('heel')
          if (close) {
            frame('reach', [0, 0.63, 0.1], [right ? -2.65 : 2.65, 0.91, 1.05], 0.62)
            frame('inside', [0, 0.7, 0], [right ? 1.85 : -1.85, 1.82, 0.64], 0.68)
          }
          ride(211, true)
          frame('switch')
          // The shoulder goes from yielding powder to a firm piste.
          const seed = 5 * 7717
          ride(482, true, seed)
          frame('soft')
          ride(559, true, seed)
          frame('packed')
          if (close) frame('reset-edge', [0, 0.18, 0], [0.55, -1.32, right ? -1.15 : 1.15], 0.66)
          if (close)
            for (const run of moves.slice(0, 2)) {
              const grab = run.name === 'japan'
              g.start(run.seed, run.mode + (right ? RIGHT_FOOT : 0) + (forward ? FORWARD_STANCE : 0))
              for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('Unfinished mountain')
              const show = grab ? run.marks.grip + 10 : run.marks.nose + 20
              for (const [steer, hold, flags, dt = 1 / hz] of run.moves.slice(0, show + 1)) {
                build(3)
                build(3)
                g.frame(dt, steer, hold, flags, r.aspect, 330, 1)
              }
              const m = g.motion()
              const first = right ? -1 : 1
              if (grab) {
                if (m[M.held] < 0.18 || m[M.grip_kind] !== 5) throw Error('missed grip')
                frame('japan', [0.06 * first, 0.58, 0], [1.99 * first, 1.3, 1.48], 0.5)
              } else {
                if (m[M.centre] < 0.21 || m[M.normal] <= 0) throw Error('missed press')
                frame('nollie', [0.025 * first, 0.35, 0], [0.4 * first, 0.58, 2.1], 0.58)
              }
            }
          return { shots, changes, bytes: tail.byteLength }
        },
        { name, close: width === 1440, moves, hz },
      )
      counts.push([name, tag, changes, bytes])
      for (const [label, png] of Object.entries(shots)) {
        const data = Buffer.from(png.split(',')[1], 'base64')
        const key = 'bindings-' + name + '-' + label + '-' + tag
        const sha = createHash('sha256').update(data).digest('hex')
        if (data.length < 12000 || seen.has(sha)) problems.push('empty or repeated ' + key)
        seen.add(sha)
        await writeFile('tools/shots/' + key + '.png', data)
        checked.push(key)
      }
    }
  }
  await writeFile('tools/shots/bindings.json', JSON.stringify(counts))
  return { checked, problems }
}
