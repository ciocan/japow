// The board moves for 1/48 s. Accumulate scene light across the exposure.
export const scenes = [
  {
    d: 577,
    id: 'gate',
    orbit: [2.97, 1.02, -0.35],
    at: [0, 0.54, 0.15],
    tall: 0.384,
    turn: -0.58,
    add: 16,
    follow: 0.45,
    portrait: 1.9,
  },
  {
    d: 1117,
    id: 'sparks',
    orbit: [2.86, 1.3, 0.42],
    at: [0, 0.54, 0.15],
    tall: 0.384,
    turn: -0.58,
    add: 16,
    follow: 0.45,
    portrait: 1.9,
  },
  {
    d: 1110,
    id: 'shadow',
    orbit: [2.64, 0.8, -2.46],
    at: [0, 0.54, 0.1],
    tall: 0.38,
    turn: -0.59,
    add: 16,
    follow: 0.62,
    portrait: 1.65,
  },
]

export async function setup({ scenes, level, index }) {
  const mod = await import('/player.js')
  const { load, U, D, Renderer, TRAINING, RUN, PRACTICE, aim } = mod
  const g = await load(fetch('/japow.wasm'))
  const canvas = document.querySelector('canvas'),
    r = new Renderer(canvas, g, true)
  r.level = level
  r.resize()
  const { gl } = r,
    { width: w, height: h } = canvas
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const driver = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)
  if (!driver || /swiftshader|software|basic render|llvmpipe|softpipe|virtualbox/i.test(driver))
    throw Error('Missing GPU')
  const pixel = new Uint8Array(4)
  const wait = () => {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    if (gl.getError() || gl.isContextLost()) throw Error('Lost image')
  }
  const ride = (seed, mode) => {
    r.equip(mode)
    g.start(seed, mode)
    // A camera cut keeps the wind moving. Each independent shot
    // needs the same wind it would have on a fresh page.
    new Uint8Array(g.e.memory.buffer, r.drift, g.e.jp_drift_size()).fill(0)
    for (let j = 0; ; j++) {
      const k = g.build(64)
      if (k === -2) break
      if (k >= 0) r.strip(k, g.stage)
      if (j > 5000) throw Error('No start')
    }
    r.freshTrail = r.freshEye = true
  }
  const step = (steer, dt = 1 / 60) => {
    const k = g.prepare()
    if (k >= 0) r.strip(k, g.stage)
    g.frame(dt, steer, 0, 0, r.aspect, r.quality.far, r.quality.detail)
    u = g.uni
  }
  let u = g.uni
  const pin = (bone, q) =>
    [0, 4, 8].map((row) => {
      const b = U.rider + 12 * bone + row
      return u[b] * q[0] + u[b + 1] * q[1] + u[b + 2] * q[2] + u[b + 3]
    })
  const stamp = () => [
    g.hud.metres,
    g.hud.speed,
    g.hud.sink,
    g.hud.air,
    g.hud.tumble,
    ...u.slice(U.view, U.view + 16),
    ...u.slice(U.rider + 192, U.rider + 204),
  ]
  const bag = []

  // The play shaders already stretch snow over 11 milliseconds. Each
  // sample here catches only an instant. The shutter supplies the streak.
  function shutter(r, w, h, S) {
    const { gl } = r
    if (!gl.getExtension('EXT_color_buffer_float') || r.film.scale !== 1) throw Error('Float colour required')
    const puff = S.PUFF_VS.replace(/const float SHUTTER = [0-9.]+;/, 'const float SHUTTER = 0.0;')
    const flake = S.FLAKE_VS.replaceAll('uRush * 0.5', 'uRush * 0.0')
    if (puff === S.PUFF_VS || flake === S.FLAKE_VS) throw Error('Duplicate snow exposure')

    // Add in full precision. Reading one texture and writing the
    // other works on devices without float blending.
    const buffers = [0, 1].map(() => {
      const texture = gl.createTexture(),
        output = gl.createFramebuffer()
      gl.activeTexture(gl.TEXTURE11)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, output)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete shutter')
      return { texture, output }
    })
    r.add({
      puff: [puff, S.PUFF_FS],
      flake: [flake, S.FLAKE_FS],
      gather: [
        S.SKY_VS,
        S.HEAD +
          `
       uniform sampler2D uScene;
       uniform sampler2D uLast;
       uniform float share;
       out vec4 o;
       void main() {
         ivec2 p=ivec2(gl_FragCoord.xy);
         vec3 c=texelFetch(uScene,p,0).rgb;
         // Keep a count of the light collected as a separate channel.
         o=texelFetch(uLast,p,0)+vec4(c,step(0.0,eye.w))*share;
       }
    `,
      ],
    })

    // Independently average the middle row in double precision. This is
    // linear scene light, before white balance and the display curve.
    const pixels = new Float32Array(w * 4),
      sum = new Float64Array(w * 4)
    const read = (target) => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target)
      gl.readPixels(0, Math.floor(h / 2), w, 1, gl.RGBA, gl.FLOAT, pixels)
      if (gl.getError() || !pixels.every(Number.isFinite)) throw Error('Missing linear light')
    }
    let source, weight, added, witness
    function begin() {
      source = added = 0
      sum.fill(0)
      witness = []
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[source].output)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.activeTexture(gl.TEXTURE11)
      gl.bindTexture(gl.TEXTURE_2D, r.film.texture)
    }
    r.present = () => {
      r.film.resolve()
      r.film.release()
      read(r.film.image)
      let signal = 0
      for (let i = 0; i < pixels.length; i++) {
        sum[i] += weight * pixels[i]
        if (i % 4 !== 3) signal += pixels[i] * (1 + (i % 17))
      }
      witness.push(signal)
      if (weight <= 0) return
      gl.activeTexture(gl.TEXTURE18)
      gl.bindTexture(gl.TEXTURE_2D, buffers[source].texture)
      source = 1 - source
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffers[source].output)
      gl.bindVertexArray(r.bare)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      const loc = r.use('gather')
      gl.uniform1i(loc.uLast, 18)
      gl.uniform1f(loc.share, weight)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      added++
    }
    function finish(mid, U, samples) {
      read(buffers[source].output)
      let error = 0
      for (let i = 0; i < pixels.length; i++) {
        const expected = i % 4 === 3 ? 1 : sum[i]
        error = Math.max(error, Math.abs(pixels[i] - expected) / Math.max(1, expected))
      }
      if (error > 5e-6 || added !== samples || new Set(witness).size < 2) throw Error('Wrong exposure ' + error)
      gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, mid, 0, U.lamp + 8)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.activeTexture(gl.TEXTURE11)
      gl.bindTexture(gl.TEXTURE_2D, buffers[source].texture)
      gl.bindVertexArray(r.bare)
      r.use('display')
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      return { error, witness }
    }
    return {
      begin,
      finish,
      expose: (q) => {
        weight = q
      },
    }
  }
  const kit = shutter(r, w, h, mod.S)
  const steer = () => Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6))
  const world = (p) => p.map((x, k) => x + u[U.org + k])
  const local = (p) => p.map((x, k) => x - u[U.org + k])
  function pixelAt(p) {
    const at = (i) => u[U.view + 12 + i] + p.reduce((x, k, j) => x + u[U.view + 4 * j + i] * k, 0)
    return [(at(0) * w) / (2 * at(3)), (at(1) * h) / (2 * at(3))]
  }
  const difference = (a, b) => Math.hypot(...a.map((v, k) => v - b[k]))
  for (const s of scenes) {
    // Every cut starts afresh. A different selection or order of shots
    // must not change the approach or reset the clock between samples.
    const seed = s.seed ?? 4242
    ride(seed, RUN + TRAINING + PRACTICE)
    step(0)
    for (let i = 0; g.hud.metres < s.d || g.hud.air || g.hud.tumble; i++) {
      if (i > 5200) throw Error('short run ' + s.d)
      step(steer())
    }
    for (let i = 0; i < (s.add || 0); i++) step(s.turn ?? 0.7)
    // The samples lie at the centres of equal time intervals. The
    // smallest step Blood accepts is half a millisecond.
    const n = s.n ?? 33,
      mid = (n - 1) / 2,
      duration = s.duration ?? 1 / 48,
      dt = duration / n
    if (n < 3 || !Number.isInteger(mid) || dt < 0.0005 || dt > 0.01) throw Error('shutter interval')
    const input = s.turn ?? steer(),
      samples = index ? n : 1
    const motion = [],
      stationary = [],
      helmets = [],
      cameras = []
    // Anchor a fixed point at the board before the first step.
    const fixed = world(pin(16, [0, 0, 0]))
    const tall = s.tall * (r.aspect < 0.8 ? (s.portrait ?? 1.48) : 1)
    let centre, mark, counters
    kit.begin()
    r.freshTrail = r.freshEye = true
    for (let j = 0; j < n; j++) {
      step(input, dt)
      const saved = u.slice(0, U.lamp + 8)
      const p = pin(16, [0, 0, 0]),
        head = pin(2, [0, 1.55, 0])
      // Track some of the upper body as well as the board. The
      // helmet stands about 1.27 m above the board in this turn.
      const at = p.map((v, k) => v + (s.follow ?? 0) * (head[k] - v - (k === 1 ? 1.27 : 0)))
      const eye = at.map((v, k) => v + s.orbit[k])
      const to = at.map((v, k) => v + s.at[k])
      aim(g, U, eye, to, tall, r.aspect)
      if (j === mid) {
        mark = stamp()
        centre = u.slice(0, U.lamp + 8)
      }
      const time = u[U.eye + 3]
      if (j && time !== Math.fround(motion[j - 1][0] + Math.fround(dt))) throw Error('Uneven shutter clock')
      motion.push([time, ...world(p), ...pixelAt(p)])
      stationary.push(pixelAt(local(fixed)))
      helmets.push(pixelAt(head))
      cameras.push([...u.slice(U.view, U.view + 16), ...u.slice(U.eye, U.org + 3)])
      kit.expose(index ? 1 / n : j === mid ? 1 : 0)
      r.draw(g, dt)
      if (j === mid) counters = [r.calls, r.tris, g.draws[D.puffs]]
      u.set(saved, 0)
    }
    const span = (xs) => difference(xs[0], xs.at(-1))
    const travel = span(motion.map((q) => q.slice(1, 4)))
    const shift = { board: span(motion.map((q) => q.slice(4))), helmet: span(helmets), fixed: span(stationary) }
    const elapsed = motion.at(-1)[0] - motion[0][0]
    if (
      !centre ||
      ![...mark, ...motion.flat(), ...cameras.flat(), ...Object.values(shift)].every(Number.isFinite) ||
      !(travel > 0.025) ||
      !(shift.fixed > 1) ||
      Math.abs(elapsed - dt * (n - 1)) > duration * 0.01
    )
      throw Error('Incomplete motion')
    const { witness, error } = kit.finish(centre, U, samples)
    wait()
    const image = canvas.toDataURL('image/png').split(',')[1]
    bag.push({
      id: s.id,
      mark,
      costs: [],
      image,
      details: counters,
      motion,
      duration,
      samples,
      seed,
      input,
      dt,
      elapsed,
      travel,
      shift,
      cameras,
      witness,
      error,
      sky: Array.from(centre.slice(U.sky, U.sky + 16)),
    })
  }
  return { driver, w, h, bag }
}
