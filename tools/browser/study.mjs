// Match the lens, snow and moving body in the game and a separate path tracer.
async (page) => {
  const { writeFile, mkdir } = await import('node:fs/promises')
  const problems = [],
    checked = [],
    rows = []
  await mkdir('tools/shots', { recursive: true })
  page.on('pageerror', (e) => problems.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 1
  })
  await page.setViewportSize({ width: 1152, height: 864 })
  await page.goto('http://localhost:4173/?practice')
  await page.waitForFunction(() => window.japow, null, { polling: 100, timeout: 15000 })
  const frames = await page.evaluate(async () => {
    const { D, M, U, TRAINING, RUN, PRACTICE, RIDER_FLOATS, RIDER_BONES } = await import('/src/engine/module.ts')
    const { aim } = await import('/tools/browser/studio.js')
    const { JACKETS } = await import('/src/engine/jackets.ts')
    const { renderer: r, game: g } = window.japow
    const { gl, canvas } = r
    r.level = 0
    r.resize()
    const { width: w, height: h } = canvas
    const samples = []
    g.start(4242, TRAINING | RUN | PRACTICE)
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
    const u = g.uni
    // A copy of each live vertex program writes its outputs before projection.
    // Copy its uniforms too. The snow comes from the same track and height maps.
    const source = (name, kind) => {
      const shader = gl.getAttachedShaders(r.p[name].p).find((s) => gl.getShaderParameter(s, gl.SHADER_TYPE) === kind)
      return gl.getShaderSource(shader)
    }
    const feed = (name, outputs, stride, uniforms) => {
      const vs = source(name, gl.VERTEX_SHADER)
      const p = r.program(vs, '#version 300 es\nprecision highp float;out vec4 o;void main(){o=vec4(0.0);}')
      gl.transformFeedbackVaryings(p, outputs.split(' '), gl.INTERLEAVED_ATTRIBS)
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
      gl.uniformBlockBinding(p, gl.getUniformBlockIndex(p, 'Frame'), 0)
      const v = gl.createBuffer()
      return (vao, count) => {
        gl.bindVertexArray(vao)
        const indices = new Uint16Array(count)
        gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, indices)
        let n = 0
        for (const i of indices) n = Math.max(n, i + 1)
        const vertices = new Float32Array(stride * n)
        gl.useProgram(p)
        const { p: live, u } = r.p[name]
        for (const [field, type] of Object.entries(uniforms)) {
          const value = gl.getUniform(live, u[field])
          gl[type](gl.getUniformLocation(p, field), value)
        }
        if (name === 'rider') gl.uniform4fv(gl.getUniformLocation(p, 'uBones'), g.uni, U.rider, RIDER_BONES * 12)
        gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, v)
        gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, vertices.byteLength, gl.STREAM_READ)
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, v)
        gl.enable(gl.RASTERIZER_DISCARD)
        gl.beginTransformFeedback(gl.POINTS)
        gl.drawArrays(gl.POINTS, 0, n)
        gl.endTransformFeedback()
        gl.disable(gl.RASTERIZER_DISCARD)
        gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, vertices)
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null)
        if (gl.getError() || !vertices.every(Number.isFinite) || !vertices.some(Boolean)) throw Error('missing ' + name)
        return { stride, vertices, indices }
      }
    }
    const body = feed('rider', 'vP vN vH', 10, {})
    const patch = feed('patch', 'vP vN vG', 7, {
      uRider: 'uniform4fv',
      uLattice: 'uniform1i',
      uTrail: 'uniform1i',
      uOffset: 'uniform2iv',
    })

    // Sample the material on the unlit mesh. No light, shadow or reflection
    // from the game gets baked into the path tracer's input.
    const frag = source('rider', gl.FRAGMENT_SHADER)
    const vs = source('rider', gl.VERTEX_SHADER)
    const material = frag.split('  // Cloth is never flat')[0]
    const base = frag.split('  // Light:')[0]
    if (material === frag || base === frag || !base.startsWith(material)) throw Error('missing material boundary')
    const paint = vs.replace(
      /gl_Position = view .*;/,
      'gl_PointSize=1.0; gl_Position=vec4((vec2(gl_VertexID%256,gl_VertexID/256+256*gl_InstanceID)+0.5)/vec2(128.0,256.0)-1.0,0.0,1.0);',
    )
    const ink =
      material.replace(/if \(piece == 1 && .* discard;/, '') +
      'o=gl_FragCoord.y < 256.0 ? vec4(sqrt(s.col),1.0) : vec4(s.rough,s.gloss,s.mirror,1.0);}'
    const kind =
      material +
      'float id=piece==0?1.0:piece==1?2.0:s.mirror>0.5?3.0:piece==5&&vH.w>2.76?4.0:piece==5?5.0:6.0; o=vec4(id/10.0,fract(id*0.43),fract(id*0.71),1.0);}'
    r.add({ cloth: [paint, ink], swatch: [vs, kind], albedo: [vs, base + ' o=vec4(sqrt(s.col),1.0);}'] })
    const materials = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.viewport(0, 0, 256, 512)
      gl.clear(gl.COLOR_BUFFER_BIT)
      const z = r.use('cloth')
      gl.uniform4fv(z.uBones, u, U.rider, RIDER_BONES * 12)
      gl.bindVertexArray(r.bodies[0].vao)
      const n = r.body.v.length / RIDER_FLOATS
      if (n > 65536) throw Error('more than one sheet')
      gl.drawArraysInstanced(gl.POINTS, 0, n, 2)
      const bytes = new Uint8Array(8 * 65536)
      gl.readPixels(0, 0, 256, 512, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      if (gl.getError() || !bytes[0] || !bytes[65536 * 4]) throw Error('empty paint')
      bytes.copyWithin(n * 4, 4 * 65536, 4 * (65536 + n))
      return bytes.subarray(0, n * 8)
    }

    const tag = (code) =>
      '#version 300 es\nprecision highp float;out vec4 o;void main(){float id=' +
      code +
      '*10.0;o=vec4(id/10.0,fract(id*0.43),fract(id*0.71),1.0);}'
    r.add({
      snowMask: [source('patch', gl.VERTEX_SHADER), tag('0.7')],
      skyMask: [source('sky', gl.VERTEX_SHADER), tag('0.8')],
    })
    const identify = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.disable(gl.BLEND)
      gl.enable(gl.DEPTH_TEST)
      gl.depthFunc(gl.LEQUAL)
      r.drawRider('albedo', g)
      const albedo = canvas.toDataURL()
      gl.clear(gl.COLOR_BUFFER_BIT)
      r.drawRider('swatch', g)
      gl.bindVertexArray(r.patchVao)
      const off = gl.getUniform(r.p.patch.p, r.p.patch.u.uOffset)
      const z = r.use('snowMask')
      gl.uniform2iv(z.uOffset, off)
      r.elements(r.patchCount)
      gl.bindVertexArray(r.bare)
      r.use('skyMask')
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.depthFunc(gl.LESS)
      return { mask: canvas.toDataURL(), albedo }
    }
    // The closest strips fill the rest of the frame. Use the same offsets
    // and the same hole under the higher resolution patch.
    const surrounds = () => {
      const rows = {}
      const d = g.draws
      for (let j = 0; j < d[0]; j++) {
        const at = D.strips + j * 4,
          id = d[at],
          level = d[at + 1]
        if (level > 0) continue
        const { count, first } = r.stripLods[level]
        gl.bindVertexArray(r.strips[id])
        const ix = new Uint16Array(count)
        gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER, first, ix)
        const offset = gl.getVertexAttribOffset(0, gl.VERTEX_ATTRIB_ARRAY_POINTER)
        let n = 0
        for (const i of ix) n = Math.max(n, i + 1)
        const v = new Float32Array(10 * n)
        gl.bindBuffer(gl.ARRAY_BUFFER, r.stripV)
        gl.getBufferSubData(gl.ARRAY_BUFFER, offset, v)
        const x = u[U.org],
          y = u[U.strips + j * 2],
          z = u[U.strips + j * 2 + 1]
        for (let i = 0; i < v.length; i += 10) {
          v[i] -= x
          v[i + 1] += y
          v[i + 2] += z
        }
        rows['strip' + j] = { vertices: v, indices: ix, stride: 10 }
      }
      return rows
    }
    const b64 = (a) => {
      const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
      let s = ''
      for (let j = 0; j < bytes.length; j += 8192) s += String.fromCharCode(...bytes.subarray(j, j + 8192))
      return btoa(s)
    }
    const pose = (name, a, b, c, lens, drop = 0) => {
      const B = U.rider
      const hip = [0, 4, 8].map((row) => u[B + row + 3] + 0.95 * u[B + row + 1])
      const f = [Math.sin(g.hud.dir), -0.3, -Math.cos(g.hud.dir)]
      const right = [-f[2], 0, f[0]]
      const to = [hip[0], hip[1] - drop, hip[2]]
      const eye = to.map((v, i) => v + f[i] * a + right[i] * b + (i === 1 ? c : 0))
      if (a || b) aim(g, U, eye, to, lens, r.aspect)
      r.freshTrail = r.freshEye = true
      r.draw(g, 0)
      if (gl.getError() || gl.isContextLost()) throw Error('failed draw ' + name)
      const png = canvas.toDataURL()
      const v4 = (k, n = 4) => [...u.subarray(k, k + n)]
      const m = g.motion()
      const data = {
        name,
        w,
        h,
        metres: g.hud.metres,
        heading: g.hud.dir,
        speed: g.hud.speed,
        roll: m[M.roll],
        firm: m[M.firm],
        load: m[M.normal],
        eye: v4(U.eye),
        basis: v4(U.basis, 12),
        sun: v4(U.sky),
        light: v4(U.sky + 4),
        zenith: v4(U.sky + 8),
        horizon: v4(U.sky + 12),
        jacket: r.jacket,
      }
      const person = body(r.bodies[0].vao, r.body.indices)
      const snow = patch(r.patchVao, r.patchCount)
      if (person.vertices.length !== (r.body.v.length / RIDER_FLOATS) * person.stride) throw Error('incomplete rider')
      const strips = surrounds()
      data.hole = v4(U.hole)
      const { albedo, mask } = identify()
      const paint = materials()
      const buffers = { paint }
      for (const [label, { stride, vertices, indices }] of Object.entries({ person, snow, ...strips })) {
        data[label] = { n: vertices.length / stride, stride, triangles: indices.length / 3 }
        buffers[label + '-v'] = vertices
        buffers[label + '-i'] = indices
      }
      data.mask = mask
      data.albedo = albedo
      data.buffers = Object.fromEntries(Object.entries(buffers).map(([k, v]) => [k, b64(v)]))
      samples.push({ ...data, png })
    }

    for (const [d, name, side, up, jacket] of [
      [35, 'morning', 0.56, 0.6, 0],
      [546, 'low', -1.42, 0.37, 0],
      [1080, 'night', 1.22, 0.66, 1],
      [2090, 'clear', -0.9, 0.53, 0],
    ]) {
      for (let i = 0; g.hud.metres < d || g.hud.air || g.hud.tumble; i++) {
        step(Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)))
        if (i > 3300) throw Error('missed ' + name)
      }
      const base = u.slice()
      r.jacket = JACKETS[jacket].flat()
      pose(name, name === 'morning' ? 2.9 : 2.55, side, up, 0.43, 0.105)
      u.set(base)
      if (name === 'morning') {
        pose('edge', 1.5, 2.25, -0.28, 0.416, 0.105)
        u.set(base)
      }
    }
    return samples
  })
  for (const { png, mask, albedo, buffers, ...row } of frames) {
    const base = 'tools/shots/study-' + row.name
    await writeFile(base + '.png', Buffer.from(png.split(',')[1], 'base64'))
    await writeFile(base + '-mask.png', Buffer.from(mask.split(',')[1], 'base64'))
    await writeFile(base + '-albedo.png', Buffer.from(albedo.split(',')[1], 'base64'))
    for (const [k, v] of Object.entries(buffers)) await writeFile(base + '-' + k + '.bin', Buffer.from(v, 'base64'))
    if (
      row.load <= 0 ||
      row.person.n < 1 ||
      row.snow.triangles < 1 ||
      !Object.keys(row).some((k) => k.startsWith('strip'))
    )
      problems.push(row.name + ' incomplete scene')
    rows.push(row)
    checked.push(row.name)
  }
  await writeFile('study.json', JSON.stringify(rows, null, 2) + '\n')
  return { checked, problems }
}
