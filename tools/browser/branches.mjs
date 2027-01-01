// Put a straight shadow from a tree or a tower. Move only the thing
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
      const { SKY_VS, HEAD, LIGHT } = await import('/src/engine/shaders.ts')
      const { r, u, U, dispose } = stand()
      dispose()
      const { gl } = r
      const w = 256,
        h = 128
      r.add({
        pen: [
          SKY_VS,
          HEAD +
            LIGHT +
            `
       uniform vec3 testPoint;
       uniform vec2 rail;
       out vec4 paint;
       void main(){
         float across=(gl_FragCoord.x-128.0)*0.0035;
         float slash=testPoint.y;
         vec3 p=vec3(across*(1.0-slash),across*slash,testPoint.x);
         if (rail.x>0.0) {
           vec2 at=(gl_FragCoord.xy-vec2(128.0,64.0))/vec2(16.0,6.0);
           p.xy=(rail*(at.x+0.27)+vec2(-rail.y,rail.x)*at.y)*60.0/1024.0;
         }
         float s=shadow4(vec3(p.xy/60.0 + 0.5, (p.z+1.5)/testPoint.z));
         paint=vec4(s,s,s,sunDir.w);
       }
     `,
        ],
      })
      const measure = (gap, axis, span, angle) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, r.shadow)
        gl.depthMask(true)
        gl.clearDepth(1)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        // The tree map covers 60 m even on a resort. Only the depth changes.
        gl.enable(gl.SCISSOR_TEST)
        gl.clearDepth(1.5 / span)
        const nx = angle === undefined ? 0 : Math.cos(angle),
          ny = angle === undefined ? 0 : Math.sin(angle)
        if (!nx) {
          gl.scissor(0, 0, axis ? 1024 : 512, axis ? 512 : 1024)
          gl.clear(gl.DEPTH_BUFFER_BIT)
        } else {
          // A pipe 11 cm in diameter. Slide it off the centre of a
          // texel and follow it lengthwise through the same depth map.
          const radius = (0.055 * 1024) / 60
          for (let j = 480; j < 544; j++) {
            const centre = 511.5 + (0.27 - ny * (j - 511.5)) / nx
            const left = Math.ceil(centre - radius / nx)
            gl.scissor(left, j, Math.ceil(centre + radius / nx) - left, 1)
            gl.clear(gl.DEPTH_BUFFER_BIT)
          }
        }
        gl.clearDepth(1)
        gl.disable(gl.SCISSOR_TEST)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.disable(gl.BLEND)
        gl.disable(gl.DEPTH_TEST)
        gl.viewport(0, 0, w, h)
        const loc = r.use('pen')
        u.fill(0, U.light, U.light + 16)
        u[U.light + 10] = 2 / span
        gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
        gl.uniform3f(loc.testPoint, gap, axis, span)
        gl.uniform2f(loc.rail, nx, ny)
        gl.bindVertexArray(r.bare)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const out = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out)
        if (gl.getError() || gl.isContextLost()) throw Error('no shadow')
        if (nx) {
          // At the high side of a step one tap can see the sky
          // while its neighbour, under a cm away, sees the full rail.
          const shade = (i, j) => 1 - out[4 * (j * w + i)] / 255
          let total = 0,
            peak = 0,
            across = 0,
            along = 0
          for (let j = 0; j < h; j++) {
            let darkest = 0
            for (let i = 1; i < w; i++) {
              const s = shade(i, j)
              total += s
              darkest = Math.max(darkest, s)
              across = Math.max(across, Math.abs(s - shade(i - 1, j)))
              if (j) along = Math.max(along, Math.abs(s - shade(i, j - 1)))
            }
            peak += darkest
          }
          return { angle, span, manual: r.manualDepth, peak: peak / h, mm: (total * 60000) / (h * 16 * 1024), across, along }
        }
        const line = Array.from({ length: w }, (_, x) => {
          let a = 0
          for (let y = 0; y < h; y++) a += out[4 * (y * w + x)]
          return a / (255 * h)
        })
        const count = line.filter((v) => v > 0.1 && v < 0.9).length
        const share = line.reduce((a, b) => a + b) / w
        const drop = Math.max(...line.slice(1).map((v, i) => line[i] - v))
        return { gap, axis, span, share, drop, mm: count * 3.5, a: line[0], b: line.at(-1), manual: r.manualDepth }
      }
      return [120, 278].flatMap((span) => [
        ...[0, 1].flatMap((axis) => [0.15, 12, 24, 36].map((gap) => measure(gap, axis, span))),
        ...[-0.74, -0.43, -0.19, 0, 0.19, 0.43, 0.74].map((angle) => measure(0.55, 0, span, angle)),
      ])
    })
    for (const row of result) {
      if (row.manual !== (method === 'manual')) problems.push([method, 'wrong filter', row])
      if (row.angle !== undefined) {
        const key = method + '-rail-' + row.span + '-' + row.angle
        if (row.peak < 0.73 || row.mm < 92 || row.mm > 129) problems.push([key, 'lost the pipe', row])
        if (row.across > 0.11 || row.along > 0.15) problems.push([key, 'broken edge', row])
        checked.push(key)
        continue
      }
      const key = method + '-' + row.span + '-' + row.axis + '-' + row.gap
      if (row.a > 0.002 || row.b < 0.998 || Math.abs(row.share - 0.5) > 0.019 || row.drop > 0.05)
        problems.push([key, 'edge', row])
      if (
        method === 'manual' &&
        Math.abs(rows.find((x) => x.gap === row.gap && x.axis === row.axis && x.span === row.span).mm - row.mm) > 7.1
      )
        problems.push([key, 'changed shape', row])
      if (row.gap < 1 ? row.mm > 62 || row.mm < 43 : row.mm < 5.2 * row.gap || row.mm > 10.2 * row.gap + 10)
        problems.push([key, 'width', row])
      const short = result.find((x) => x.gap === row.gap && x.axis === row.axis && x.span === 120)
      if (Math.abs(row.mm - short.mm) > 3.6) problems.push([key, 'projection changed width', row])
      checked.push(key)
    }
    rows.push(...result)
  }
  await writeFile('branches.json', JSON.stringify(rows, null, 2))
  return { checked, problems }
}
