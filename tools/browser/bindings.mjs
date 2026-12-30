// Compare the same equipment and pose from the game camera and near the snow.
// Read the uploaded vertices here only. Riding never waits for a readback.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const { createHash } = await import('node:crypto')
  const problems = [],
    checked = [],
    counts = []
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
    for (const name of ['duck', 'forward', 'reset']) {
      const { shots, changes, bytes } = await page.evaluate(
        async ({ name, close }) => {
          const { aim } = await import('/tools/browser/studio.js')
          const { RUN, PRACTICE, TRAINING, FORWARD_STANCE, JUMP, SPIN_LEFT } = await import('/src/engine/module.ts')
          const { game: g, renderer: r, U } = window.japow
          const { gl, canvas } = r
          const stock = r.body.v,
            data = new Float32Array(stock.length)
          r.level = 0
          r.resize()
          const mode = RUN + PRACTICE + TRAINING + (name === 'forward' ? FORWARD_STANCE : 0)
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
          if ((name === 'forward') !== changes > 0) throw Error('unchanged setup or failed reset')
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
            new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
            r.freshTrail = r.freshEye = true
            r.draw(g, 1 / 60)
            if (!r.calls || !r.tris || gl.isContextLost() || gl.getError()) throw Error('could not draw ' + label)
            shots[label] = canvas.toDataURL()
            u.set(base)
          }
          ride(154)
          frame('flat')
          if (close) {
            frame('toes', [0, 0.092, 0], [0.16, 0.46, 1.08], 0.55)
            frame('heels', [-0.022, 0.19, 0], [-0.12, 0.4, -1.34], 0.59)
            frame('body', [0, 0.62, 0], [1.68, 1.38, 1.94], 0.67)
          }
          ride(211)
          frame('carve')
          ride(274)
          frame('heel')
          if (close) {
            frame('reach', [0, 0.63, 0.1], [2.65, 0.91, 1.05], 0.62)
            frame('inside', [0, 0.7, 0], [-1.85, 1.82, 0.64], 0.68)
          }
          ride(211, true)
          frame('switch')
          // The shoulder goes from yielding powder to a firm piste.
          const seed = 5 * 7717
          ride(482, true, seed)
          frame('soft')
          ride(559, true, seed)
          frame('packed')
          if (close) frame('reset-edge', [0, 0.18, 0], [0.55, -1.32, 1.15], 0.66)
          return { shots, changes, bytes: tail.byteLength }
        },
        { name, close: width === 1440 },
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
