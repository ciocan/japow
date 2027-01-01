// Merge the model in a temporary workspace. Blood can grow its memory while it builds the cells.
import { RIDER_FLOATS } from './module'
import { Workspace } from './resort-module'

// The views last until the next merge. WebGL copies both arrays on upload.
export function simplify(v: Float32Array, ix: ArrayLike<number>, size: number, work = new Workspace()) {
  const counts = work.reserve(8 + v.byteLength + ix.length * 2),
    vertices = counts + 8,
    indices = vertices + v.byteLength
  new Float32Array(work.buffer, vertices, v.length).set(v)
  new Uint16Array(work.buffer, indices, ix.length).set(ix)
  work.e.jp_model(vertices, v.length, indices, ix.length, RIDER_FLOATS, size, counts, 2)
  const [n, m] = new Uint32Array(work.buffer, counts, 2)
  return { v: new Float32Array(work.buffer, vertices, n), ix: new Uint16Array(work.buffer, indices, m) }
}
