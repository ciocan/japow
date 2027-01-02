import type { solo } from './fox-run'
import type { Game } from './module'
import type { Renderer } from './render'
import { riderVs } from './rider'
import ghost from './shaders/ghost.frag.glsl?raw'
import { HEAD, LIGHT } from './shaders'
import vertex from './shaders/paws.vert.glsl?raw'
import fragment from './shaders/paws.frag.glsl?raw'

/** One pass over the snow, before flying powder and behind the rider. */
export function tracks(renderer: Renderer, game: Game, fox: ReturnType<typeof solo>) {
  const { gl } = renderer
  renderer.add({ paws: [HEAD + vertex, HEAD + LIGHT + fragment], ghost: [riderVs(false), HEAD + ghost] })
  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12)
  }
  gl.bindVertexArray(null)
  return () => {
    const n = game.foxTracks()
    if (!n) return
    const u = renderer.use('paws')
    if (fox.jumps) gl.uniform1fv(u.uLips, fox.jumps)
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, game.stage, gl.DYNAMIC_DRAW, 0, n * 6)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, n)
    renderer.calls++
    renderer.tris += n - 2
  }
}
