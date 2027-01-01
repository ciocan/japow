// Check both vertex programs against the mesh used by the grab and snow checks.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const problems = [], checked = [], rows = []
  await mkdir('tools/shots', { recursive: true })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => { window.requestAnimationFrame = () => 1 })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  await page.evaluate(async () => {
    const { U, RIDER_FLOATS, TRAINING, RUN, PRACTICE, RIGHT_FOOT, FORWARD_STANCE } = await import('/src/engine/module.ts')
    const { aim } = await import('/tools/browser/studio.js')
    const { feedback } = await import('/tools/browser/feedback.js')
    const { skin } = await import('/tools/browser/skin.ts')
    const { renderer: r, game: g } = window.japow
    const { feed } = feedback(r, g)
    const coat = feed('rider', 'vP vN', 6, {})
    const depth = feed('riderD', 'vP', 3, {})
    const { v, indices } = r.body
    const vao = r.bodies[0].vao
    const elbows = []
    for (let j = 0; j < v.length; j += RIDER_FLOATS) {
      if ((v[j + 10] === 3 || v[j + 10] === 5) && v[j + 13] * v[j + 14] > 0) elbows.push(j)
    }
    if (elbows.length < 1000) throw Error('missing sleeve')
    window.sleeves = (side, forward) => {
      r.level = 0
      r.resize()
      const mode = TRAINING | RUN | PRACTICE | (side > 0 ? RIGHT_FOOT : 0) | (forward ? FORWARD_STANCE : 0)
      g.start(4242, mode)
      r.equip(mode)
      for (let i = 0; ; i++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (i > 5000) throw Error('short mountain')
      }
      for (let i = 0; i <= 150; i++) {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        g.frame(1 / 60, i < 129 ? 0 : (side * 108) / 127, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      }
      const bones = g.uni.subarray(U.rider)
      const point = (joint, x, y, z) => [0, 4, 8].map(row => {
        const i = 12 * joint + row
        return x * bones[i] + y * bones[i + 1] + z * bones[i + 2] + bones[i + 3]
      })
      const elbow = point(side > 0 ? 4 : 6, side * 0.401, 1.131, 0.015)
      const chest = point(1, 0, 1.15, 0)
      const eye = [elbow[0] + (elbow[0] - chest[0]) * 4, elbow[1] + 0.55, elbow[2] + (elbow[2] - chest[2]) * 4]
      aim(g, U, eye, elbow, Math.max(0.27, 0.24 / r.aspect), r.aspect)
      // Compare the same resting fabric as the clearance tests, with no wind.
      g.uni[U.misc + 1] = 0
      r.freshTrail = r.freshEye = true
      r.draw(g, 0)
      const png = r.canvas.toDataURL()
      const body = coat(vao, indices).vertices, shadow = depth(vao, indices).vertices
      let error = 0, split = 0, shortest = 1
      for (const j of elbows) {
        const i = j / RIDER_FLOATS
        shortest = Math.min(shortest, Math.hypot(body[6*i+3], body[6*i+4], body[6*i+5]))
        for (let k = 0; k < 3; k++) {
          const p = body[6*i+k]
          split = Math.max(split, Math.abs(p - shadow[3*i+k]))
          error = Math.max(error, Math.abs(p - skin(bones, v, j, 4*k)))
        }
      }
      return { png, error, split, shortest, vertices: elbows.length }
    }
  })
  for (const [width, height] of [[390, 844], [844, 390], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    for (const side of [-1, 1]) for (const forward of [false, true]) {
      const name = 'sleeve-' + [width, side > 0 ? 'right' : 'left', forward ? 'forward' : 'duck'].join('-')
      const { png, ...row } = await page.evaluate(([s, f]) => window.sleeves(s, f), [side, forward])
      await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
      if (!(row.error < 0.0001 && row.split < 0.00001 && row.shortest > 0.85)) problems.push({ name, ...row })
      rows.push({ name, ...row })
      checked.push(name)
    }
  }
  await writeFile('tools/shots/sleeves.json', JSON.stringify(rows, null, 2))
  return { problems, checked }
}
