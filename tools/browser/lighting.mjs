// Hold the same square of snow under the lens. Move only the viewing ray.
// Across an old distance boundary the crystal pattern used to change in one frame.
async (page) => {
  const { writeFile } = await import('node:fs/promises')
  const rows = [],
    checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const results = await page.evaluate(async () => {
    const { game: g, renderer: r, U } = window.japow
    const { gl } = r
    const { RUN, TRAINING, PRACTICE } = await import('/src/engine/module.ts')
    const { SKY_VS, stripFs } = await import('/src/engine/shaders.ts')
    const shader = stripFs(false)
    const source = shader.slice(0, shader.indexOf('in vec3 vP;'))
    if (!source.includes('vec3 toEye = eye.xyz - p;')) throw Error('missing view ray')
    const fragment =
      source
        .replace('vec3 shadeSnow(', 'uniform vec4 probe;\nvec3 shadeSnow(')
        .replace('vec3 toEye = eye.xyz - p;', 'vec3 toEye = probe.x * normalize(vec3(probe.y,0.6,0.8));') +
      `
      out vec4 o;
      void main(){
        vec2 cell=gl_FragCoord.xy/160.0;
        vec2 at=fract(cell)*1.25;
        vec3 p=vec3(at.x+probe.z,0.0,at.y+probe.w);
        vec3 n=vec3(0.0,1.0,0.0);
        float lit=1.0-floor(cell.x);
        vec3 c=shadeSnow(p,n,lit,1.0,0.0,0.0,floor(cell.y),at.x-0.65);
        o=vec4(develop(c),1.0);
      }`
    r.level = 0
    r.resize()
    r.add({ snowStudy: [SKY_VS, fragment] })
    g.start(4242, TRAINING | PRACTICE | RUN)
    for (let i = 0; ; i++) {
      const k = g.build(64)
      if (k === -2) break
      if (k >= 0) r.strip(k, g.stage)
      if (i > 5000) throw Error('no snow')
    }
    const step = (steer) => {
      const k = g.prepare()
      if (k >= 0) r.strip(k, g.stage)
      g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
    }
    step(0)
    const trial = []
    for (const [d, hour] of [
      [35, 'morning'],
      [546, 'low'],
      [1080, 'night'],
      [2090, 'clear'],
    ]) {
      for (let i = 0; g.hud.metres < d || g.hud.air || g.hud.tumble; i++) {
        step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
        if (i > 3300) throw Error('short run')
      }
      const u = g.uni,
        stock = u.slice()
      // Keep the square clear of the board and outside the shadow map. The
      // four quadrants use the baked light, without fog.
      u[U.sky + 15] = 0
      u[U.light + 12] = 1e4
      u[U.dye + 2] = 0
      gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.slope + 4)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, 320, 320)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.bindVertexArray(r.bare)
      const z = r.use('snowStudy')
      gl.uniform2f(z.uSize, 320, 320)
      gl.uniform4f(z.uRider, 0, 0, 0, 0)
      function sample(dist, angle = 0, x = 0, y = 0) {
        gl.uniform4f(z.probe, dist, angle, x, y)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const a = new Uint8Array(320 * 320 * 4)
        gl.readPixels(0, 0, 320, 320, gl.RGBA, gl.UNSIGNED_BYTE, a)
        if (gl.getError() || gl.isContextLost()) throw Error('lost sample ' + dist)
        return a
      }
      const compare = (a, b) => {
        let max = 0,
          steps = 0,
          total = 0
        for (let i = 0; i < a.length; i += 4) {
          const change = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
          max = Math.max(max, change)
          if (change > 3) steps++
          total += change
        }
        return { max, steps, mean: (total * 4) / a.length }
      }
      const surface = (a, q) => {
        let l = 0,
          r = 0,
          b = 0,
          detail = 0,
          clip = 0,
          n = 0,
          grain = 0,
          face = 0,
          sum = 0
        const gray = (i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2]
        for (let j = 2; j < 158; j++)
          for (let i = 2; i < 158; i++) {
            const k = 4 * ((j + (q & 2) * 80) * 320 + i + (q & 1) * 160)
            const light = gray(k),
              diff = Math.abs(gray(k + 4) - light)
            l += light
            r += a[k]
            b += a[k + 2]
            // The comb rises with sin(2 pi u / pitch). Its lit side has
            // a gradient that points away from the sun.
            const ridge = ((i + 0.5) * 1.25) / 160 - 0.65
            const toward = -Math.sign(u[U.sky]) * Math.cos((2 * Math.PI * ridge) / 0.055)
            face += toward * light
            sum += toward
            detail += diff
            if (diff > 22) grain++
            if (light >= 254.5) clip++
            n++
          }
        return { l: l / n, r: r / n, b: b / n, detail: detail / n, clip, grain, face: (face - sum * (l / n)) / n }
      }
      for (const dist of [2, 4, 8, 16, 32]) {
        const a = sample(dist - 0.0001),
          b = sample(dist + 0.0001)
        const step = compare(a, b)
        const shift = compare(a, sample(dist - 0.0001, 0, 32, -32))
        const look = compare(a, sample(dist - 0.0001, 0.001))
        const seen = [0, 1, 2, 3].map((q) => surface(a, q))
        trial.push({ hour, dist, step, shift, look, seen })
      }
      u.set(stock)
    }
    return trial
  })
  for (const row of results) {
    const name = row.hour + '-' + row.dist
    checked.push(name)
    if (row.step.max > 3) problems.push(name + ' reset by distance')
    if (row.shift.max > 3) problems.push(name + ' reset by origin')
    if (row.look.max > 10) problems.push(name + ' sparkle')
    if (row.seen.some((s) => s.clip > 0 || s.detail < 0.075)) problems.push(name + ' flat or clipped')
    if (row.seen[0].l <= row.seen[1].l || row.seen[2].l <= row.seen[3].l) problems.push(name + ' lost shade')
    if (row.seen[2].face <= 0.5) problems.push(name + ' wrong side of the ridge')
    rows.push(row)
  }
  await writeFile('lighting.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
