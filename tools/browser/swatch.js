// Put flat swatches in the same daylight and read them before
// the display curve. Each square keeps its own surface shader.
import { SKY_VS } from '../../src/engine/shaders.ts'
import { stand } from './stand.js'

export function swatches(fragment, size, columns, lines) {
  const { r, u, U, w, h, dispose } = stand()
  dispose()
  const { gl } = r
  const width = size * columns,
    height = size * lines
  if (width > w || height > h) throw Error('short canvas')
  r.add({ sample: [SKY_VS, fragment] })
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.viewport(0, 0, width, height)
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.BLEND)
  gl.bindVertexArray(r.bare)
  const z = r.use('sample'),
    px = new Uint8Array(4 * width * height)
  // Leave the shadow map, course dye, lamps and body out of the picture.
  u[U.light + 12] = 1e4
  u[U.dye + 2] = 0
  u.fill(0, U.lamp, U.lamp + 8)
  if (z.uRider) gl.uniform4f(z.uRider, 0, 0, 0, 0)
  if (z.uShade) gl.uniform4fv(z.uShade, new Float32Array(24))
  if (!z.probe) throw Error('missing test eye')
  function light(slope) {
    const across = Math.sqrt(1 - slope * slope)
    u.set([across, slope, 0, 0, 1.25, 1.2, 1.16, 0, 0.12, 0.22, 0.46, 0, 0.49, 0.59, 0.79, 0], U.sky)
    gl.bindBuffer(gl.UNIFORM_BUFFER, r.frameBuffer)
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, u, 0, U.lamp + 8)
    return (dist, turn, sun = 1) => {
      gl.uniform4f(z.probe, -across * Math.cos(turn) * dist, slope * dist, across * Math.sin(turn) * dist, sun)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px)
      if (gl.getError() || gl.isContextLost()) throw Error('no swatches')
      return Array.from({ length: columns * lines }, (_, q) => {
        let n = 0,
          r = 0,
          b = 0,
          s = 0,
          ss = 0,
          clip = 0
        const x = size * (q % columns),
          y = size * Math.floor(q / columns)
        // Leave two pixels between the sample and the next material.
        for (let j = 2; j < size - 2; j++)
          for (let i = 2; i < size - 2; i++) {
            const k = ((j + y) * width + i + x) * 4
            const l = 0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2]
            n++
            r += px[k]
            b += px[k + 2]
            s += l
            ss += l * l
            if (px[k] === 255 || px[k + 1] === 255 || px[k + 2] === 255) clip++
          }
        return { r: r / n, b: b / n, y: s / n, sd: Math.sqrt(Math.max(0, ss / n - (s / n) ** 2)), clip: clip / n }
      })
    }
  }
  return { light, z, gl }
}
