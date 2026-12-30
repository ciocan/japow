// Hold the same pose and light while changing the jacket. Use the actual 22 bones
// for the close cameras, including the hand on the board, the head and the binding.
async (page) => {
  const { readFile, mkdir, writeFile } = await import('node:fs/promises')
  const { createHash } = await import('node:crypto')
  const { lines } = JSON.parse(await readFile('../lines/recordings.json', 'utf8'))
  const problems = [],
    checked = []
  const record = {}
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.setViewportSize({ width: 1200, height: 1000 })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?edge=run')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const save = async (label, png) => {
    const data = Buffer.from(png.split(',')[1], 'base64')
    if (data.length < 12000) throw Error('Empty picture ' + label)
    checked.push(label)
    await writeFile('tools/shots/outfit-' + label + '.png', data)
    return createHash('sha256').update(data).digest('hex')
  }
  for (const [name, tag, width, height] of [
    ['short', 'change'],
    ['grab', 'grab'],
    ['mountain', 'night'],
    ['grab', 'grab', 390, 844],
    ['grab', 'grab', 844, 390],
    ['grab', 'grab', 1440, 900],
  ]) {
    if (width) await page.setViewportSize({ width, height })
    const chase = width ? 'grab-' + width + 'x' + height : ''
    const line = lines.find((r) => r.name === name)
    const { summary, views } = await page.evaluate(
      async ({ line, tag, chase }) => {
        const { aim } = await import('/tools/browser/studio.js')
        const { JACKETS } = await import('/src/engine/jackets.ts')
        const { game: g, renderer: r, U } = window.japow
        const { gl, canvas } = r
        r.level = 0
        r.resize()
        const data = new DataView(Uint8Array.from(atob(line.controls), (c) => c.charCodeAt(0)).buffer)
        g.start(line.seed, line.mode)
        const build = (n) => {
          const k = g.build(n)
          if (k >= 0) r.strip(k, g.stage)
          return k
        }
        for (let j = 0; build(64) !== -2; j++) if (j > 5000) throw Error('Unfinished mountain')
        const end = line.marks[tag] + (tag === 'grab' ? 10 : 0)
        for (let i = 0; i <= end; i++) {
          build(3)
          build(3)
          const o = i * 4
          g.frame(
            data.getUint16(o, true) / 10000,
            data.getInt8(o + 2) / 127,
            data.getUint8(o + 3) & 3,
            data.getUint8(o + 3) >> 2,
            r.aspect,
            330,
            1,
          )
        }
        const u = g.uni,
          copy = u.slice(),
          views = {}
        const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
        const at = (joint, point, offset = true) =>
          [0, 4, 8].map((row) => {
            const i = U.rider + 12 * joint + row
            return dot(u.subarray(i, i + 3), point) + (offset ? u[i + 3] : 0)
          })
        const lens = (bone, local, offset, fov) => {
          const to = at(bone, local),
            shift = at(bone, offset, false)
          const from = to.map((v, i) => v + shift[i])
          aim(g, U, from, to, fov, r.aspect)
        }
        function paint(label, jacket = 0) {
          r.jacket = JACKETS[jacket].flat()
          new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
          r.freshTrail = r.freshEye = true
          r.draw(g, 1 / 60)
          if (!r.calls || !r.tris || gl.isContextLost() || gl.getError()) throw Error('Failed to draw ' + label)
          views[label] = canvas.toDataURL()
          u.set(copy)
        }
        if (tag === 'change') {
          lens(2, [0, 1.572, 0], [0.12, 0.12, 0.83], 0.255)
          paint('lens')
          lens(2, [0, 1.58, 0], [-0.53, 0.38, -0.69], 0.27)
          paint('helmet')
          lens(16, [0.26, 0.14, 0], [0.48, 0.27, 0.54], 0.32)
          paint('binding')
          lens(1, [0, 1.14, 0], [0.77, 0.27, 1.35], 0.325)
          paint('jacket')
          lens(1, [0, 1.13, 0], [-0.8, 0.27, -1.34], 0.395)
          paint('back')
          lens(16, [0, 0.1, 0], [0, 1.56, 0.76], 0.48)
          paint('deck')
        }
        if (chase) paint(chase)
        else if (tag === 'grab') {
          lens(16, [0, 0.1, 0.12], [0, 0.32, 0.98], 0.34)
          paint('glove')
          lens(16, [0, 0, 0], [0, -1.85, 0.32], 0.45)
          paint('base')
          lens(16, [0, 0.35, 0], [0.58, 0.14, 1.9], 0.48)
          paint('reach')
        } else {
          const dark = tag === 'night'
          if (dark !== u[U.sky + 3] > 0.85) throw Error('Wrong light')
          for (let i = 0; i < JACKETS.length; i++) {
            lens(1, [0, 1.06, 0], [0.31, 0.05, -2.16], 0.4)
            paint((dark ? 'night-' : 'day-') + i, i)
          }
        }
        return {
          summary: {
            end,
            night: u[U.sky + 3],
            detail: r.quality.detail,
            vertices: r.body.verts,
            triangles: r.body.indices / 3,
          },
          views,
        }
      },
      { line, tag, chase },
    )
    const seen = new Set()
    for (const [label, png] of Object.entries(views)) {
      const key = await save(label, png)
      if (seen.has(key)) throw Error('Repeated picture ' + label)
      seen.add(key)
    }
    record[chase || name] = summary
  }
  await writeFile('outfit.json', JSON.stringify(record, null, 2) + '\n')
  return { problems, checked }
}
