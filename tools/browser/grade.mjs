// Put a row of neutral patches, blue shade and warm sun in
// front of the same lens. Include values beyond the first white.
async (page) => {
  const { writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const rows = await page.evaluate(async () => {
    const { stand } = await import('/tools/browser/stand.js')
    const { SKY_VS, DISPLAY_FS } = await import('/src/engine/shaders.ts')
    const { r, u, U, dispose } = stand()
    dispose()
    const { gl } = r
    const fs = DISPLAY_FS.replace('uniform sampler2D uScene;', 'uniform vec3 uSwatch;').replace(
      /vec3 c = texelFetch\(uScene,[^;]*;/,
      'vec3 c = uSwatch;',
    )
    if (fs.includes('uScene') || !fs.includes('develop(c)')) throw Error('missing lens')
    r.add({ stripTest: [SKY_VS, fs] })
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    const size = 24
    gl.viewport(0, 0, size, size)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(r.bare)
    const loc = r.use('stripTest')
    // Keep the change in exposure across each patch under a tenth of a stop.
    gl.uniform2f(loc.uSize, size, size)
    const pixels = new Uint8Array(4 * size * size)
    const rows = []
    for (const [clock, exposure] of [
      [0, 0.47],
      [0.5, 0.615],
      [1, 0.76],
    ]) {
      u.set([0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, clock, 1, 1, 1, 0], U.sky)
      gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
      for (const [name, dye] of [
        ['snow', [1, 1, 1]],
        ['sun', [1.28, 1, 0.69]],
        ['shade', [0.69, 1, 1.28]],
      ]) {
        const sample = []
        for (const y of [0, 0.01, 0.03, 0.18, 0.36, 1, 2, 4, 6, 8, 12, 16]) {
          gl.uniform3fv(
            loc.uSwatch,
            dye.map((c) => (c * y) / exposure),
          )
          gl.drawArrays(gl.TRIANGLES, 0, 3)
          gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          const col = [0, 0, 0]
          for (let j = 8; j < 16; j++)
            for (let i = 8; i < 16; i++) for (let k = 0; k < 3; k++) col[k] += pixels[(j * size + i) * 4 + k] / 64
          sample.push(col)
        }
        if (gl.getError() || gl.isContextLost()) throw Error('lost the strip')
        rows.push({ clock, name, sample })
      }
    }
    return rows
  })
  for (const { clock, name, sample } of rows) {
    const key = clock + '-' + name
    for (const [i, [r, g, b]] of sample.entries()) {
      if (!i) {
        if (r + g + b > 0) problems.push([key, 'black'])
        continue
      }
      if (g <= sample[i - 1][1]) problems.push([key, 'merged', i, g])
      if (name === 'snow' && (r !== g || b !== g)) problems.push([key, 'cast', i])
      if ((name === 'shade' && b < r + 0.25) || (name === 'sun' && r < b + 0.25)) problems.push([key, 'colour', i])
    }
    const middle = sample[3][1],
      high = sample.at(-1)[1]
    if (middle < 134 || middle > 146 || high < 250 || high >= 255) problems.push([key, middle, high])
    checked.push(key)
  }
  await writeFile('grade.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
