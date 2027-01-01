// Composite two layers in the real snow pass. At the same distance
// from the centre of the lens, a solid patch of their mixture must match.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  await mkdir('tools/shots', { recursive: true })
  const checked = [],
    problems = [],
    rows = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
    if (!location.search.includes('native')) {
      const proto = WebGL2RenderingContext.prototype
      const get = proto.getExtension
      proto.getExtension = function (name) {
        if (
          /color_buffer_float/i.test(name) ||
          (location.search.includes('fixed') && /color_buffer_half_float/i.test(name))
        )
          return null
        return get.call(this, name)
      }
    }
  })
  for (const path of ['native', 'half', 'fixed']) {
    await page.goto('http://localhost:4173/?practice&' + path)
    await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
    for (const [width, height] of [
      [390, 844],
      [844, 390],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      const pictures = await page.evaluate(async () => {
        const { game: g, renderer: r } = window.japow
        const { gl, canvas } = r
        const { RUN, TRAINING, PRACTICE } = await import('/src/engine/module.ts')
        const { HEAD, LIGHT, SKY_VS } = await import('/src/engine/shaders.ts')
        if (!r.p.mixTest) {
          const fragment =
            HEAD +
            LIGHT +
            `
            uniform float layer;
            out vec4 o;
            void main(){
              vec2 at=gl_FragCoord.xy/uSize;
              int row=int(at.y*5.0);
              vec3 base=vec3(0.018,0.036,0.080);
              vec3 cloud=vec3(3.0,2.1,1.22);
              float a=0.25;
              if(row==1){vec3 t=base;base=cloud;cloud=t;a=0.75;}
              if(row==2){base=vec3(0.06,0.20,0.68);cloud=vec3(0.97,0.15,0.04);a=0.53;}
              if(row==3){base=vec3(0.005,0.018,0.07);cloud=vec3(0.065,0.12,0.09);a=0.40;}
              if(row==4){base=vec3(0.031);cloud=vec3(3.8,3.8,3.7);a=0.10;}
              if(at.x>0.5){
                if(layer>0.0)discard;
                o=vec4(finish(mix(base,cloud,a)),1.0);
              }else o=layer>0.0?vec4(finish(cloud)*a,a):vec4(finish(base),1.0);
            }`
          r.add({ mixTest: [SKY_VS, fragment] })
        }
        r.level = 0
        r.resize()
        const { width: w, height: h } = canvas
        const fixed = location.search.includes('fixed')
        const formats = new Map([
          [gl.R11F_G11F_B10F, 'packed'],
          [gl.RGBA16F, 'half'],
          [gl.SRGB8_ALPHA8, 'fixed'],
        ])
        const format = formats.get(r.film.format)
        if (!format || (fixed && format !== 'fixed')) throw Error('missing colour buffer')
        g.start(4242, TRAINING | PRACTICE | RUN)
        for (let i = 0; ; i++) {
          const k = g.build(64)
          if (k === -2) break
          if (k >= 0) r.strip(k, g.stage)
          if (i > 5000) throw Error('short mountain')
        }
        const step = (steer) => {
          const k = g.prepare()
          if (k >= 0) r.strip(k, g.stage)
          g.frame(1 / 60, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
        }
        step(0)
        const out = []
        const draw = gl.drawArraysInstanced
        for (const at of [35, 1080]) {
          for (let i = 0; g.hud.metres < at; i++) {
            step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
            if (i > 3300) throw Error('short run')
          }
          r.freshTrail = r.freshEye = true
          r.draw(g, 0)
          const png = canvas.toDataURL()
          let samples = 0
          gl.drawArraysInstanced = function (...args) {
            if (gl.getParameter(gl.CURRENT_PROGRAM) !== r.p.flake.p) return draw.apply(gl, args)
            samples = gl.getParameter(gl.SAMPLES)
            if (
              !gl.isEnabled(gl.BLEND) ||
              gl.getParameter(gl.BLEND_SRC_RGB) !== gl.ONE ||
              gl.getParameter(gl.BLEND_DST_RGB) !== gl.ONE_MINUS_SRC_ALPHA
            )
              throw Error('missing blend')
            gl.disable(gl.DEPTH_TEST)
            const u = r.use('mixTest')
            for (const l of [0, 1]) {
              gl.uniform1f(u.layer, l)
              gl.drawArrays(gl.TRIANGLES, 0, 3)
            }
          }
          try {
            r.draw(g, 0)
          } finally {
            delete gl.drawArraysInstanced
          }
          const sample = (x, y) => {
            const a = new Uint8Array(4)
            gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a)
            return [...a].slice(0, 3)
          }
          const layers = []
          for (let j = 0; j < 5; j++) {
            const x = Math.floor(w / 4),
              y = Math.floor(((j + 0.5) * h) / 5)
            const blend = sample(x, y),
              expected = sample(w - x - 1, y)
            layers.push({ blend, expected, delta: Math.max(...blend.map((c, i) => Math.abs(c - expected[i]))) })
          }
          if (gl.getError() || gl.isContextLost()) throw Error('lost picture')
          out.push({ at, w, h, png, samples, layers, format })
        }
        return out
      })
      for (const { png, ...row } of pictures) {
        const name = 'linear-' + path + '-' + width + 'x' + height + '-' + row.at
        await writeFile('tools/shots/' + name + '.png', Buffer.from(png.split(',')[1], 'base64'))
        rows.push({ name, ...row })
        checked.push(name)
        if (row.samples < 4) problems.push(name + ' lost smoothing')
        for (const [j, l] of row.layers.entries()) {
          if (l.delta > 4 || Math.max(...l.expected) < 20 || Math.min(...l.expected) > 248)
            problems.push(name + ' layer ' + j + ' ' + l.blend + ' vs ' + l.expected)
        }
      }
    }
  }
  await writeFile('linear.json', JSON.stringify(rows))
  return { checked, problems }
}
