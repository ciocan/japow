// Compare the surface that lights a ridge with the triangles you see.
// Count only powder thrown above the old surface, away from the deck.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const rows = [],
    problems = [],
    checked = []
  page.on('pageerror', (e) => problems.push(e.message))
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
    const frames = await page.evaluate(async () => {
      const { renderer: r, game: g } = window.japow
      const { PRACTICE, PIC } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      g.start(4242, PRACTICE)
      for (let j = 0; ; j++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (j > 5000) throw Error('short mountain')
      }
      const step = (steer) => {
        const k = g.prepare()
        if (k >= 0) r.strip(k, g.stage)
        g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
      }
      step(0)
      const shots = []
      const { PATCH_VS, PATCH_FS } = await import('/src/engine/shaders.ts')
      const { masks } = await import('/tools/browser/studio.js')
      const ids = masks(r)
      const fragment =
        PATCH_FS.split('  float ao = vL.y')[0] +
        `
        vec3 face=normalize(cross(dFdx(vP),dFdy(vP)));
        if(face.y<0.0)face=-face;
        float on=step(0.055,t.r)*step(1.0,distance(vP.xz,uRider.xz));
        o=vec4(on, on * dot(n,face), on * step(0.82, dot(n,face)), 1.0);
      }`
      if (!r.p.lip) r.add({ lip: [PATCH_VS, fragment] })
      const seen = new Uint8Array(4 * w * h)
      const shotsAt = [720, 733, 749, 10580, 10584, 10588, 11096, 11100, 11105]
      const steps = [...new Set([...shotsAt, ...Array.from({ length: 22 }, (_, j) => 11091 + j)])].sort((a, b) => a - b)
      let f = 0
      for (const i of steps) {
        while (f < i) {
          step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
          f++
        }
        r.freshTrail = r.freshEye = true
        r.draw(g, 0)
        const png = shotsAt.includes(i) ? canvas.toDataURL() : null
        const loc = r.use('lip')
        gl.uniform2i(loc.uOffset, Math.max(0, g.picture[PIC.column]), g.picture[PIC.row])
        gl.enable(gl.DEPTH_TEST)
        gl.depthFunc(gl.LEQUAL)
        gl.disable(gl.BLEND)
        gl.clearColor(0, 0, 0, 1)
        ids.begin()
        gl.bindVertexArray(r.patchVao)
        r.elements(r.patchCount)
        ids.end()
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, seen)
        if (gl.getError() || gl.isContextLost()) throw Error('missing snow')
        const mask = png ? canvas.toDataURL() : null
        let lip = 0,
          dot = 0,
          ok = 0
        for (let j = 0; j < seen.length; j += 4) {
          lip += seen[j]
          dot += seen[j + 1]
          ok += seen[j + 2]
        }
        shots.push({
          i,
          sink: g.hud.sink,
          air: g.hud.air,
          lip: lip / 255,
          dot: lip ? dot / lip : 0,
          ok: lip ? ok / lip : 0,
          png,
          mask,
        })
      }
      return shots
    })
    for (const { png, mask, ...r } of frames) {
      const name = 'pillows-' + r.i + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      // On this jump the last ridge has passed behind the patch.
      if (r.i === 749) {
        if (!r.air || r.lip > 0) problems.push(name + ' raised lip in midair')
      } else if (r.lip < 500 || !(r.dot > 0.95 && r.ok > 0.94)) problems.push(name + ' rough lip')
      if (png)
        for (const [suffix, shot] of [
          ['', png],
          ['-mask', mask],
        ])
          await writeFile('tools/shots/' + name + suffix + '.png', Buffer.from(shot.split(',')[1], 'base64'))
    }
  }
  await writeFile('pillows.json', JSON.stringify(rows))
  return { checked, problems }
}
