// Send a round dent, then a raised bank, under both snow shaders.
// Follow the centre from the fine patch to the end of the track.
async (page) => {
  const { writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = []
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const rows = await page.evaluate(async () => {
    const { stand } = await import('/tools/browser/stand.js')
    const { SKY_VS, PATCH_FS, stripFs } = await import('/src/engine/shaders.ts')
    const { r, u, U, dispose } = stand()
    dispose()
    const { gl } = r
    // Each row is a diameter through texel (288,288).
    const main = `
      bool across=gl_FragCoord.y<1.0;
      float delta=gl_FragCoord.x-20.5;
      vP=vec3(288.5+(across?delta:0.),0.,288.5+(across?0.:delta))/32.0;
      vL=vec4(1.,1.,0.,1.);
      vN=vec2(0.);`
    const probe = (source, fine) => {
      const body =
        source.slice(0, source.indexOf('in vec3 vP;')) +
        source
          .slice(
            source.indexOf('in vec3 vP;'),
            source.indexOf(fine ? '  vec3 snow = shadeSnow' : '  o = vec4(finish(shadeSnow'),
          )
          .replaceAll('in vec', 'vec').replace('in float vU;', 'float vU;')
          .replace('void main() {', 'void main() {\n' + main + (fine ? 'vG=vec2(0.);' : 'vU=0.0;'))
      if (!body.includes('bool across=') || body.includes('  o = vec4(finish')) throw Error('missing track')
      return body + '  o=vec4((across?n.x:n.z)*0.5+0.5,ao,' + (fine ? 't.g' : 'churn') + ',1.);}'
    }
    r.add({ closeTrack: [SKY_VS, probe(PATCH_FS, true)], distantTrack: [SKY_VS, probe(stripFs(true), false)] })
    const px = new Uint8Array(41 * 2 * 4)
    u.fill(0, U.hole, U.hole + 4)
    gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, 41, 2)
    gl.disable(gl.DEPTH_TEST)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(r.bare)
    function read(fine, d) {
      const z = r.use(fine ? 'closeTrack' : 'distantTrack')
      gl.uniform4f(z.uRider, 288.5 / 32 - d, 0, 288.5 / 32 - d, 0)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, 41, 2, gl.RGBA, gl.UNSIGNED_BYTE, px)
      if (gl.getError() || gl.isContextLost()) throw Error('no track')
      return Array.from({ length: 82 }, (_, i) => [px[4 * i], px[4 * i + 1], px[4 * i + 2]])
    }
    gl.activeTexture(gl.TEXTURE3)
    const result = []
    for (const [depth, radius] of [
      [-0.014, 0.038],
      [-0.098, 0.124],
      [0.073, 0.091],
    ]) {
      const height = new Float32Array(65 * 65 * 2)
      for (let j = 0; j < 65; j++)
        for (let i = 0; i < 65; i++) {
          const shape = Math.exp(-((i - 32) ** 2 + (j - 32) ** 2) / (32 * radius) ** 2)
          const k = (j * 65 + i) * 2
          height[k] = depth * shape
          height[k + 1] = 0.9 * shape
        }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 256, 256, 65, 65, gl.RG, gl.FLOAT, height)
      result.push({
        depth,
        close: read(true, 6),
        edge: read(false, 6),
        middle: read(false, 12),
        fade: read(false, 14.25),
        far: read(false, 16.3),
      })
    }
    return result
  })
  for (const { depth, close, edge, middle, fade, far } of rows) {
    for (const axis of [0, 1]) {
      const key = depth + '-' + axis
      const centre = 20 + 41 * axis
      const high = (a) => Math.max(...Array.from({ length: 41 }, (_, j) => Math.abs(a[centre - 20 + j][0] - 127.5)))
      if (high(close) < 14 || high(fade) >= high(middle) || high(far) > 1)
        problems.push([key, 'slope', high(close), high(middle), high(fade), high(far)])
      for (const [name, samples] of Object.entries({ close, edge, middle })) {
        let gap = 0,
          tilt = 0
        for (let i = -20; i <= 20; i++) {
          const [slope, sky, cut] = samples[centre + i]
          tilt = Math.max(tilt, Math.abs(slope + samples[centre - i][0] - 255))
          const [x, y, z] = close[centre + i]
          gap = Math.max(gap, Math.abs(x - slope), Math.abs(y - sky), Math.abs(z - cut))
        }
        if (gap > 2 || tilt > 2) problems.push([key, name, gap, tilt])
      }
      if (close[centre][2] < 220 || fade[centre][2] < 110 || fade[centre][2] > 120 || far[centre][2] !== 0)
        problems.push([key, 'cut'])
      checked.push(key)
    }
  }
  await writeFile('grooves.json', JSON.stringify(rows))
  return { checked, problems }
}
