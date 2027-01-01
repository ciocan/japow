// Put a stand of firs in the real shadow map. Compare the air
// before and beyond a known depth, then move the eye past the trees.
async (page) => {
  const { writeFile } = await import('node:fs/promises')
  const problems = [],
    checked = []
  const rows = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
    if (!location.search.includes('manual')) return
    const proto = WebGL2RenderingContext.prototype,
      set = proto.texParameteri
    proto.texParameteri = function (t, k, v) {
      set.call(this, t, k, k === this.TEXTURE_COMPARE_FUNC && v === this.LEQUAL ? this.NEVER : v)
    }
  })
  await page.setViewportSize({ width: 390, height: 844 })
  for (const method of ['normal', 'manual']) {
    await page.goto('http://localhost:4173/?practice&' + method)
    await page.waitForFunction(() => window.japow, null, { polling: 100 })
    const results = await page.evaluate(async () => {
      const { HEAD, LIGHT, SKY_VS, SKY_FS } = await import('/src/engine/shaders.ts')
      const { renderer: r, game: g, U } = window.japow
      const { gl } = r
      r.level = 0
      r.resize()
      const u = g.uni
      // Isolate the scattered light in linear colour. Double it before
      // reading bytes to keep faint shafts above the rounding step.
      const probe =
        HEAD +
        LIGHT +
        `
      in vec3 vD;
      out vec4 o;
      uniform float metres;
      void main() {
        vec3 d = normalize(vD);
        vec3 c = sunShafts(vec3(0.0),d,metres,dot(d,sunDir.xyz));
        o = vec4(c*2.0,1.0);
      }`
      const fine = probe.replace(/const int STEPS = \d+;/, 'const int STEPS = 48;')
      if (fine === probe) throw Error('missing steps in the mist')
      r.add({
        rays: [SKY_VS, probe],
        fineRays: [SKY_VS, fine],
        air: [SKY_VS, SKY_FS.replace('finish(c)', 'develop(c)')],
      })
      const w = 256,
        h = 144
      const firs = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, firs)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([
          -5.8, -1, -13, 1.2, 0.9, 0, 0, 0.9, -2.2, -1, -16, 1.3, 0.2, 0, 0, 0.2, 1.5, -1, -18, 1.2, 2.8, 0, 0, 0.8,
          5.3, -1, -14, 1.1, 1.5, 0, 0, 0.5,
        ]),
        gl.STATIC_DRAW,
      )
      function eye(x = 0, y = 0.2, night = 0, snow = 0.1, turn = 1) {
        // As in the run, the light looks across a 60 m square,
        // with 60 m in front of the centre and 60 m behind.
        const z = Math.sqrt(1 - y * y)
        u.set([-1 / 30, 0, 0, 0, 0, z / 30, -y / 60, 0, 0, y / 30, z / 60, 0, 0, 0, 0, 1], U.light)
        u.set([x, 0, 0, 17], U.eye)
        u.set([0, y, -z, night, 3.5, 1.72, 0.74, 0.45, 0.13, 0.19, 0.44, snow, 0.98, 0.55, 0.36, 0.0026], U.sky)
        u.set([turn, 0, 0, 0.35, 0, z, y * turn, w / h, 0, y, -z * turn, 1], U.basis)
        gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
      }
      function shadow(depth, grove = false) {
        gl.activeTexture(gl.TEXTURE2)
        gl.bindTexture(gl.TEXTURE_2D, null)
        gl.bindFramebuffer(gl.FRAMEBUFFER, r.shadow)
        gl.viewport(0, 0, 1024, 1024)
        gl.enable(gl.DEPTH_TEST)
        gl.depthMask(true)
        gl.clearDepth(depth)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.clearDepth(1)
        if (grove) {
          const z = r.use('propD')
          gl.uniform1f(z.uFar, 140)
          r.standing(firs, 0, 0, 4)
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.bindTexture(gl.TEXTURE_2D, r.shadowTexture)
        gl.disable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.viewport(0, 0, w, h)
        gl.bindVertexArray(r.bare)
      }
      function look(length = 32, pass = 'rays') {
        const z = r.use(pass)
        if (pass === 'air') gl.uniform2f(z.uSize, w, h)
        else gl.uniform1f(z.metres, length)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const px = new Uint8Array(4 * w * h)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
        if (gl.getError() || gl.isContextLost()) throw Error('lost sun shafts')
        return px
      }
      function gap(a, b) {
        let sum = 0
        for (let i = 0; i < a.length; i += 4) sum += Math.abs(a[i] - (b ? b[i] : 0))
        return sum / (w * h)
      }
      eye()
      shadow(1)
      const open = look(),
        free = gap(open)
      const close = gap(look(2)),
        beyond = gap(open, look(120)),
        half = gap(look(16))
      const bright = look(32, 'air')
      shadow(0)
      const blocked = gap(look()),
        dark = look(32, 'air'),
        sky = gap(bright, dark)
      // An opaque plane 12 m towards the sun. Even a ray that
      // looks directly at it must find no sunlight before it.
      shadow(0.5 - 12 / 120)
      const before = gap(look(11)),
        after = gap(look())
      shadow(1, true)
      const trees = look(),
        covered = gap(open, trees),
        still = gap(trees, look())
      const error = gap(trees, look(32, 'fineRays'))
      // Cross one helmet width to either side. Subtract the motion
      // in the finer picture so a real change in light does not
      // count as flicker in the cheaper pass.
      let previous,
        fineBefore,
        worst = 0,
        flicker = 0
      for (let i = -16; i <= 16; i++) {
        eye(i * 0.0175)
        const picture = look(),
          reference = look(32, 'fineRays')
        worst = Math.max(worst, gap(picture, reference))
        if (previous) {
          let sum = 0
          for (let j = 0; j < picture.length; j += 4) {
            sum += Math.abs(picture[j] - previous[j] - (reference[j] - fineBefore[j]))
          }
          flicker = Math.max(flicker, sum / (w * h))
        }
        previous = picture
        fineBefore = reference
      }
      eye()
      const grove = look(32, 'air'),
        shade = gap(bright, grove),
        sun = gap(dark, grove)
      eye(0.01)
      const tick = gap(trees, look())
      eye(1)
      const move = gap(trees, look())
      shadow(1)
      eye(0, 0.6)
      const noon = gap(look())
      eye(0, 0.2, 1)
      const night = gap(look())
      eye(0, 0.2, 0, 1)
      const storm = gap(look())
      eye(0, 0.2, 0, 0.1, -1)
      const away = gap(look())
      eye(70)
      const outside = gap(look())
      gl.deleteBuffer(firs)
      return {
        manual: r.manualDepth,
        error,
        worst,
        flicker,
        free,
        close,
        beyond,
        half,
        blocked,
        sky,
        shade,
        sun,
        before,
        after,
        covered,
        still,
        tick,
        move,
        noon,
        night,
        storm,
        away,
        outside,
      }
    })
    const check = (key, ok) => {
      if (!ok) problems.push([method, key, results])
      checked.push(method + '-' + key)
    }
    const r = results
    if (method === 'manual' && !r.manual) problems.push([method, 'no fallback'])
    rows.push({ method, ...results })
    check('low sun', r.free > 8 && r.free < 120)
    check('distance', r.half > 0.25 * r.free && r.half < 0.6 * r.free)
    check('sky', r.sky > 0.3)
    check('visible gaps', r.shade > 0.1 * r.sky && r.sun > 0.1 * r.sky && r.shade + r.sun < 1.05 * r.sky)
    check('behind the plane', r.after > 0.3 * r.free && r.after < 0.8 * r.free)
    check('48 steps', r.error < 0.075 * r.free)
    check('moving reference', r.worst < 0.05 * r.free)
    check('flicker', r.flicker < 0.01 * r.free)
    check('tree gaps', r.covered > 0.05 * r.free && r.covered < 0.9 * r.free)
    check('moving eye', r.move > 0.4 && r.tick < r.move * 0.2)
    for (const key of ['close', 'beyond', 'blocked', 'before', 'still', 'noon', 'night', 'storm', 'away', 'outside'])
      check(key, r[key] === 0)
  }
  await writeFile('shafts.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
