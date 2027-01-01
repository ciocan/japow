// Put a straight shadow over a strip of snow. Move only the thing
// blocking the sun. Check the average over the edge in both directions.
async (page) => {
  const { writeFile } = await import('node:fs/promises')
  const checked = [],
    problems = [],
    rows = []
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
    const result = await page.evaluate(async () => {
      const { stand } = await import('/tools/browser/stand.js')
      const { SKY_VS, HEAD, LIGHT, BODY_SHADOW } = await import('/src/engine/shaders.ts')
      const { r, dispose } = stand()
      dispose()
      const { gl } = r
      const w = 256,
        h = 128
      r.add({
        pen: [
          SKY_VS,
          HEAD +
            LIGHT +
            BODY_SHADOW +
            `
       uniform vec3 testPoint;
       out vec4 paint;
       void main(){
         float across=(gl_FragCoord.x-128.0)*0.00055;
         float slash=testPoint.y;
         vec3 p=vec3(across*(1.0-slash),across*slash,testPoint.x);
         float s=pastBody(p,testPoint.z);
         paint=vec4(s,s,s,sunDir.w);
       }
     `,
        ],
      })
      const measure = (gap, axis, soft) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, r.bodyShadow)
        gl.depthMask(true)
        gl.clearDepth(1)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        // Each body texel is 3.125 mm across and sees a 60 m deep slice.
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(0, 0, axis ? 1024 : 512, axis ? 512 : 1024)
        gl.clearDepth(2.5 / 60)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.clearDepth(1)
        gl.disable(gl.SCISSOR_TEST)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.disable(gl.BLEND)
        gl.disable(gl.DEPTH_TEST)
        gl.viewport(0, 0, w, h)
        const loc = r.use('pen')
        gl.uniform4fv(loc.uSelf, new Float32Array([1 / 3.2, 0, 0, 0.5, 0, 1 / 3.2, 0, 0.5, 0, 0, 1 / 60, 2.5 / 60]))
        gl.uniform3f(loc.testPoint, gap, axis, soft)
        gl.bindVertexArray(r.bare)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const out = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
        if (gl.getError() || gl.isContextLost()) throw Error('no shadow')
        const line = Array.from({ length: w }, (_, x) => {
          let a = 0
          for (let y = 0; y < h; y++) a += out[4 * (y * w + x)]
          return a / (255 * h)
        })
        const count = line.filter((v) => v > 0.1 && v < 0.9).length
        const share = line.reduce((a, b) => a + b) / w
        const drop = Math.max(...line.slice(1).map((v, i) => line[i] - v))
        return { gap, axis, soft, share, drop, mm: count * 0.55, a: line[0], b: line.at(-1), manual: r.manualDepth }
      }
      return [0, 1].flatMap((axis) => [0.05, 0.72, 2.6, 6.0].map((gap) => measure(gap, axis, 0.007)))
    })
    for (const row of result) {
      const key = method + '-' + row.axis + '-' + row.gap
      if (row.a > 0.002 || row.b < 0.998 || Math.abs(row.share - 0.5) > 0.019 || row.drop > 0.05)
        problems.push([key, 'edge', row])
      if (method === 'manual' && !row.manual) problems.push([key, 'no fallback'])
      if (
        method === 'manual' &&
        Math.abs(rows.find((x) => x.gap === row.gap && x.axis === row.axis).mm - row.mm) > 1.11
      )
        problems.push([key, 'changed shape', row])
      if (row.gap < 0.1 ? row.mm > 5.5 : row.mm < 4.2 * row.gap || row.mm > 11 * row.gap + 1)
        problems.push([key, 'width', row])
      checked.push(key)
    }
    rows.push(...result)
  }
  await writeFile('penumbra.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
