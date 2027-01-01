// Ride the park on lap two. Check boot shadows and the comb under both kinds of light.
async (page) => {
  const { mkdir, writeFile } = await import('node:fs/promises')
  const rows = [],
    checked = [],
    problems = []
  await mkdir('tools/shots', { recursive: true })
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
      const { renderer: r, game: g, U } = window.japow
      const { PRACTICE } = await import('/src/engine/module.ts')
      const { gl, canvas } = r
      const rows = []
      r.level = 0
      r.resize()
      const { width: w, height: h } = canvas
      const steps = [16467, 16580, 16635, 16800, 16879, 16880, 16881, 17000]
      g.start(4242, PRACTICE)
      for (let j = 0; ; j++) {
        const k = g.build(64)
        if (k === -2) break
        if (k >= 0) r.strip(k, g.stage)
        if (j > 5000) throw Error('short mountain')
      }
      let i = 0
      for (const target of steps) {
        for (; i <= target; i++) {
          const k = g.prepare()
          if (k >= 0) r.strip(k, g.stage)
          const steer = i ? Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)) : 0
          g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        }
        const u = g.uni
        const pixels = () => {
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
          const a = new Uint8Array(4 * w * h)
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
          if (gl.getError() || gl.isContextLost()) throw Error('lost park')
          return a
        }
        const frame = pixels(),
          png = canvas.toDataURL(),
          lamps = u[U.lamp + 7]
        const keep = u.slice(U.shade, U.shade + 24)
        for (let j = 0; j < 6; j++) u[U.shade + j * 4 + 3] = 0
        const unshaded = pixels()
        u.set(keep, U.shade)
        let deep = 0,
          peak = 0,
          total = 0
        for (let j = 0; j < frame.length; j += 4) {
          const dy = unshaded[j + 1] - frame[j + 1]
          if (dy >= 23) deep++
          peak = Math.max(peak, dy)
          total += Math.max(0, dy)
        }
        rows.push({ key: target, deep, peak, total, lamps, night: u[U.sky + 3], air: g.hud.air, png })
      }
      // One patch of corduroy. Hold the light and the slope still.
      // Compare a foot's shadow with the same snow in the open.
      const { SKY_VS, stripFs } = await import('/src/engine/shaders.ts')
      if (!r.p.beam) {
        const source = stripFs(false).split('in vec3 vP;')[0]
        r.add({
          beam: [
            SKY_VS,
            source +
              `
          uniform float strength;
          out vec4 o;
          void main(){
            vec2 uv=gl_FragCoord.xy/320.0;
            vec3 p=vec3(uv.x-0.5,0.0,uv.y-0.5)*2.0;
            vec3 n=vec3(0.0,1.0,0.0);
            o=vec4(develop(shadeSnow(p,n,0.0,underBody(p,n),strength,0.0,1.0,p.x)),1.0);
          }`,
          ],
        })
      }
      const u = g.uni
      u[U.sky + 15] = 0
      u[U.light + 12] = 1e4
      u[U.dye + 2] = 0
      u.fill(0, U.deck, U.deck + 16)
      u.set([1, 0, 0, 1], U.deck)
      u.set([0, 2.4, 2.1], U.eye)
      gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, 320, 320)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.bindVertexArray(r.bare)
      const z = r.use('beam')
      gl.uniform2f(z.uSize, 320, 320)
      gl.uniform4f(z.uRider, 0, 0, 0, 0)
      function sample(power, radius, load = 0, height = 0) {
        u[U.deck + 7] = load
        for (const i of [6, 10, 14]) u[U.deck + i] = height
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
        gl.uniform1f(z.strength, power)
        const pose = new Float32Array(24)
        pose.set([0, 0.146, 0, radius])
        gl.uniform4fv(z.uShade, pose)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const a = new Uint8Array(320 * 320 * 4)
        gl.readPixels(0, 0, 320, 320, gl.RGBA, gl.UNSIGNED_BYTE, a)
        if (gl.getError() || gl.isContextLost()) throw Error('lost corduroy')
        return a
      }
      for (const [key, power] of [
        ['white', -0.52],
        ['warm', 1.14],
      ]) {
        const lit = sample(power, 0),
          under = sample(power, 0.125)
        const deck = sample(power, 0, 1),
          high = sample(power, 0, 1, 0.29)
        let contact = 0,
          tips = 0,
          beyond = 0,
          gap = 0
        let shade = 0,
          step = 0,
          ridge = 0,
          count = 0,
          pairs = 0,
          clip = 0
        for (let y = 8; y < 312; y++)
          for (let x = 8; x < 312; x++) {
            const i = 4 * (y * 320 + x) + 1
            if ((x - 160) ** 2 + (y - 160) ** 2 < 15 * 15) {
              shade += lit[i] - under[i]
              count++
            }
            // In the two metre square there are 160 pixels to the metre.
            // Compare a flat underfoot section, the bent tips and bare snow.
            const reach = Math.abs(x - 159.5)
            if (Math.abs(y - 159.5) < 9) {
              const depth = lit[i] - deck[i]
              if (reach > 48 && reach < 65) contact += depth
              if (reach > 103 && reach < 110) tips += depth
              if (reach > 132) beyond = Math.max(Math.abs(depth), beyond)
            }
            gap = Math.max(gap, Math.abs(lit[i] - high[i]))
            step += Math.abs(lit[i] - lit[i + 4])
            if (lit[i - 1] > 251) clip++
            ridge += lit[i] * Math.sin((((x + 0.5) / 160 - 1) * Math.PI * 2) / 0.055)
            pairs++
          }
        rows.push({
          key,
          contact: contact / (34 * 18),
          tips: tips / (14 * 18),
          beyond,
          gap,
          shade: shade / count,
          step: step / pairs,
          ridge: ridge / pairs,
          clip: clip / pairs,
        })
      }
      gl.viewport(0, 0, w, h)
      return rows
    })
    for (const { png, ...r } of frames) {
      const name = 'beams-' + r.key + '-' + width + 'x' + height
      rows.push({ name, ...r })
      checked.push(name)
      if ('shade' in r) {
        if (r.contact < 23 || r.tips < 9 || r.tips > r.contact || r.beyond || r.gap)
          problems.push(name + ' loose shadow')
        if (r.shade < 42 || r.step < 1 || Math.abs(r.ridge) < 0.38 || r.clip > 0.002) problems.push(name + ' flat comb')
      } else if (r.key >= 16879 && r.key <= 16881) {
        if (r.air || r.night < 0.99 || r.lamps < 0.19 || r.peak < 30 || r.deep < 20)
          problems.push(name + ' lost contact')
      }
      if (png) await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
    }
  }
  await writeFile('beams.json', JSON.stringify(rows))
  return { checked, problems }
}
