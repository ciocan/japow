// Try the static boot and the weighted sleeve independently. Each uses the game's own
// bones, paint, shadow pass and cameras. Only this local check reads converted parts.
async (page) => {
  const { readFile, mkdir, writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = []
  page.on('pageerror', (e) => problems.push(e.message))
  await mkdir('tools/shots', { recursive: true })
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?edge=run')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const parts = {}
  for (const key of ['boot', 'sleeve']) parts[key] = (await readFile('../kit/' + key + '.bin')).toString('base64')
  const costs = await page.evaluate((data) => {
    const { renderer: r } = window.japow
    const { gl, body } = r
    const source = r.bodies[0]
    const models = { native: source }
    const stats = { native: [body.verts, body.indices / 3] }
    for (const [part, raw] of Object.entries(data)) {
      const buf = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)).buffer
      const [nv, ni] = new Uint32Array(buf, 0, 2)
      const add = new Float32Array(buf, 8, nv * 15),
        index = new Uint16Array(buf, 8 + add.byteLength, ni)
      const map = new Int32Array(body.verts).fill(-1)
      const v = [],
        ix = []
      for (let i = 0; i < body.verts; i++) {
        const j = i * 15,
          piece = body.v[j + 6],
          joint = body.v[j + 10]
        if (part === 'boot' ? piece === 4 : piece === 0 && joint >= 3 && joint <= 6) continue
        map[i] = v.length / 15
        for (let k = 0; k < 15; k++) v.push(body.v[j + k])
      }
      for (let i = 0; i < body.ix.length; i += 3) {
        const a = map[body.ix[i]],
          b = map[body.ix[i + 1]],
          c = map[body.ix[i + 2]]
        if (a >= 0 && b >= 0 && c >= 0) ix.push(a, b, c)
      }
      const start = v.length / 15,
        verts = start + nv
      if (verts >= 40000) throw Error('Vertex budget exceeded')
      for (const x of add) v.push(x)
      for (const k of index) ix.push(k + start)
      if (ix.length >= 240000 || ix.some((k) => k >= verts) || !v.every(Number.isFinite)) throw Error('Invalid model')
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      r.buffer(gl.ARRAY_BUFFER, new Float32Array(v))
      for (const [a, n, off] of [
        [0, 3, 0],
        [1, 3, 3],
        [2, 4, 6],
        [3, 3, 10],
        [4, 2, 13],
      ])
        r.attrib(a, n, 15, off)
      r.buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix))
      gl.bindVertexArray(null)
      models[part] = { vao, count: ix.length }
      stats[part] = [verts, ix.length / 3]
    }
    window.testParts = models
    window.reference = {}
    return stats
  }, parts)
  const jump = { script: 'jump', chunk: 4, off: 27, at: 200, grab: 1, times: [0.45, 0.63, 0.82, 1.02, 1.18] }
  const sheets = {
    binding: {
      script: 'straight',
      at: 34,
      times: [0.3],
      drop: 0.61,
      cams: [
        [0.3, 1.25, 0.23, 0.32],
        [-0.4, -1.25, 0.17, 0.32],
        [1.0, 0.54, 0.37, 0.3],
      ],
      w: 640,
      h: 400,
    },
    bend: { ...jump, cams: ['left', 'right', 'behind'] },
    turn: {
      script: 'carve',
      half: 0.95,
      at: 30,
      times: [0.5, 0.9, 1.08, 1.14, 1.28],
      cams: ['behind', 'ahead', 'left'],
    },
    distance: { script: 'carve', half: 0.95, at: 30, times: [0.75, 1.13, 1.5], cams: ['chase'], w: 800, h: 500 },
  }
  for (const name of ['native', 'boot', 'sleeve']) {
    for (const [scene, spec] of Object.entries(sheets)) {
      if (scene === 'binding' && name === 'sleeve') continue
      const { png, log, calls, difference } = await page.evaluate(
        async ({ name, spec, scene }) => {
          const { game, renderer: r } = window.japow
          r.bodies[0] = window.testParts[name]
          r.freshEye = true
          new Uint8Array(game.e.memory.buffer, r.drift, game.e.jp_drift_size()).fill(0)
          const studio = await import('/tools/browser/studio.js')
          const result = await studio.shoot({ w: 320, h: 330, plain: true, ...spec })
          if (result.shot !== spec.times.length || r.gl.getError() || r.gl.isContextLost())
            throw Error('Kit did not draw')
          const sheet = document.querySelector('#sheet')
          const pixels = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data
          const reference = (window.reference[scene] ??= pixels)
          // Count pixels with a difference of at least eight levels in one channel.
          let difference = 0
          for (let i = 0; i < pixels.length; i += 4)
            if (
              Math.max(
                Math.abs(pixels[i] - reference[i]),
                Math.abs(pixels[i + 1] - reference[i + 1]),
                Math.abs(pixels[i + 2] - reference[i + 2]),
              ) >= 8
            )
              difference++
          return { png: sheet.toDataURL(), log: result.log, calls: r.calls, difference }
        },
        { name, spec, scene },
      )
      const key = 'kit-' + name + '-' + scene
      if (name !== 'native' && !difference) throw Error('Part missing in ' + key)
      costs[key] = difference
      checked.push(key)
      const bytes = Buffer.from(png.split(',')[1], 'base64')
      if (bytes.length < 12000) throw Error('Empty picture')
      if (name === 'native') costs[scene] = { log, calls }
      if (JSON.stringify(costs[scene]) !== JSON.stringify({ log, calls })) throw Error('Unmatched pose or extra draws')
      await writeFile('tools/shots/' + key + '.png', bytes)
    }
  }
  await writeFile('kit.json', JSON.stringify(costs, null, 2) + '\n')
  return { problems, checked }
}
