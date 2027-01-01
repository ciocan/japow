// Photograph one object at a time through the same lens and lighting
// as the ride. Move the rider and the shadow map out of the picture.
import { TRAINING, RUN, PRACTICE } from '../../src/engine/module.ts'
import { aim } from './studio.js'

export function stand() {
  const { renderer: r, game: g, U, D } = window.japow
  const { gl, canvas } = r
  r.level = 0
  r.resize()
  const { width: w, height: h } = canvas
  g.start(4242, TRAINING | RUN | PRACTICE)
  for (let j = 0; ; j++) {
    const k = g.build(64)
    if (k === -2) break
    if (k >= 0) r.strip(k, g.stage)
    if (j > 5000) throw Error('short mountain')
  }
  g.frame(1 / 60, 0, 0, 0, r.aspect, r.quality.far, r.quality.detail)
  r.draw(g, 0)
  const u = g.uni
  u[U.light + 12] = 10
  u[U.shade + 4] = 500
  const instance = gl.createBuffer()

  const point = ({
    yaw = 0,
    d,
    detail = 1,
    height,
    tall,
    glow = 0,
    to = height,
    seed = yaw - Math.floor(yaw),
    tilt = 0,
    at = [0, 0, 0],
  }) => {
    aim(g, U, [0, height, d], [0, to, 0], tall, r.aspect)
    u[U.basis + 11] = detail
    gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
    gl.bindBuffer(gl.ARRAY_BUFFER, instance)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...at, 1, yaw, glow, tilt, seed]), gl.STREAM_DRAW)
  }
  const draw = (kind, lod, save) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, r.film.target)
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.clearColor(0, 0, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const loc = r.use(lod === 0 ? 'close' : 'prop')
    gl.uniform1f(loc.uFlap, 0)
    gl.uniform1f(loc.uTilt, kind === 13 || kind === 15 ? 1 : 0)
    r.standing(instance, kind * 3 + lod, 0, 1)
    r.present()
    const px = new Uint8Array(4 * w * h)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    if (gl.getError() || gl.isContextLost()) throw Error('lost object')
    return { px, png: save ? canvas.toDataURL() : null }
  }

  const ride = (metres, check) => {
    for (let i = 0; g.hud.metres < metres || g.hud.air || g.hud.tumble; i++) {
      const k = g.prepare()
      if (k >= 0) r.strip(k, g.stage)
      g.frame(
        1 / 60,
        Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)),
        0,
        0,
        r.aspect,
        r.quality.far,
        r.quality.detail,
      )
      check?.()
      if (i > 5200) throw Error('short run')
    }
    u[U.light + 12] = 10
    u[U.shade + 4] = 500
  }
  const dispose = () => gl.deleteBuffer(instance)
  return { r, g, U, D, w, h, u, point, draw, ride, dispose }
}

// Include the silhouette in the error. A lost pixel counts even if
// no new surface takes its place.
export function compare(a, b) {
  let cover = 0,
    lost = 0,
    diff = 0,
    large = 0
  for (let i = 0; i < a.length; i += 4) {
    const x = Math.max(a[i], a[i + 1], a[i + 2]),
      y = Math.max(b[i], b[i + 1], b[i + 2])
    const step = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
    if (x < 8 && y < 8) continue
    cover++
    if (x < 8 || y < 8) lost++
    if (step > 30) large++
    diff += step
  }
  return { cover, lost, large, error: diff / cover }
}
