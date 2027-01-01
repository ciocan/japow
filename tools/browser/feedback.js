import { U, RIDER_BONES } from '../../src/engine/module.ts'

export function feedback(r, g) {
  const { gl } = r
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
      if (name === 'rider' || name === 'riderD') gl.uniform4fv(gl.getUniformLocation(p, 'uBones'), g.uni, U.rider, RIDER_BONES * 12)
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
  return { source, feed }
}
