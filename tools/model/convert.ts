// Offline conversion of the six fixed parts made by powder_kit.blood.
// Reject a change of scene or coordinate system before putting the parts on a rider.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { load, RIDER_FLOATS } from '../../src/engine/module'

type V = [number, number, number]
type Accessor = { bufferView: number; count: number; byteOffset?: number; type: string; componentType: number }
type Primitive = { attributes: { POSITION: number; NORMAL: number }; indices: number }
type Scene = {
  nodes: { matrix: number[]; mesh: number }[]
  meshes: { primitives: Primitive[] }[]
  accessors: Accessor[]
  bufferViews: { byteOffset?: number; byteStride?: number; byteLength: number; buffer: number }[]
}

const [source, out = 'tools/shots/kit', wasm = 'src/engine/japow.wasm'] = Bun.argv.slice(2)
const b = readFileSync(source)
assert.equal(b.readUInt32LE(0), 0x46546c67)
assert.equal(b.readUInt32LE(4), 2)
assert.equal(b.readUInt32LE(8), b.length)
const length = b.readUInt32LE(12),
  start = 28 + length
assert.equal(b.readUInt32LE(16), 0x4e4f534a)
assert.equal(b.readUInt32LE(start - 4), 0x004e4942)
assert.equal(b.readUInt32LE(start - 8), b.length - start)
const glb = JSON.parse(b.toString('utf8', 20, 20 + length)) as Scene
assert.equal(glb.nodes.length, 6)
assert.equal(glb.meshes.length, 6)
const skin = (await load(await Bun.file(wasm).arrayBuffer())).body(0)
assert.equal(RIDER_FLOATS, 15)
mkdirSync(out, { recursive: true })

function access(id: number, vector: boolean) {
  const a = glb.accessors[id],
    view = glb.bufferViews[a.bufferView]
  assert.equal(view.buffer, 0)
  assert.equal(a.type, vector ? 'VEC3' : 'SCALAR')
  assert(vector ? a.componentType === 5126 : [5125, 5123].includes(a.componentType))
  const width = vector ? 12 : a.componentType === 5125 ? 4 : 2
  const p = start + (view.byteOffset ?? 0) + (a.byteOffset ?? 0),
    stride = view.byteStride ?? width
  assert(
    stride >= width &&
      stride <= 252 &&
      a.count > 0 &&
      (a.byteOffset ?? 0) + (a.count - 1) * stride + width <= view.byteLength,
  )
  return Array.from({ length: a.count }, (_, i) => p + stride * i)
}

const vectors = (id: number) =>
  access(id, true).map((p): V => [b.readFloatLE(p), b.readFloatLE(p + 4), b.readFloatLE(p + 8)])
const sub = (a: V, c: V): V => [a[0] - c[0], a[1] - c[1], a[2] - c[2]]
const dot = (a: V, c: V) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2]
const cross = (a: V, c: V): V => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]
const parts = glb.nodes.map(({ matrix, mesh }, k) => {
  assert.deepEqual(matrix, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  assert.equal(k, mesh)
  const { primitives } = glb.meshes[mesh]
  assert.equal(primitives.length, 1)
  const { attributes, indices } = primitives[0]
  const p = vectors(attributes.POSITION),
    n = vectors(attributes.NORMAL)
  const ix = access(indices, false).map((at) =>
    glb.accessors[indices].componentType === 5125 ? b.readUInt32LE(at) : b.readUInt16LE(at),
  )
  assert.equal(p.length, n.length)
  assert.equal(ix.length % 3, 0)
  assert(ix.every((i) => i < p.length))
  for (const [i, v] of p.entries()) {
    assert(v.every(Number.isFinite) && Math.abs(dot(n[i], n[i]) - 1) < 0.0001)
    if (k < 5) assert(Math.abs(v[0]) < 0.09 && v[1] >= -0.0001 && v[1] < 0.27 && Math.abs(v[2]) < 0.16)
    else assert(v[0] > 0 && v[0] < 0.64 && v[1] > 0.88 && v[1] < 1.46)
  }
  for (let i = 0; i < ix.length; i += 3) {
    const [a, c, d] = ix.slice(i, i + 3)
    const face = cross(sub(p[c], p[a]), sub(p[d], p[a]))
    assert(dot(face, face) > 1e-20 && dot(face, n[a]) + dot(face, n[c]) + dot(face, n[d]) > 0, 'Invalid face')
  }
  return { p, n, ix }
})
const shoe = parts.slice(0, 5).flatMap((part) => part.p)
assert(Math.abs(Math.min(...shoe.map((v) => v[1]))) < 0.0001)
assert(Math.max(...shoe.map((v) => v[2])) > 0.145 && Math.min(...shoe.map((v) => v[2])) < -0.12)

function boot(p: V, side: number, normal = false): V {
  const angle = 0.26 * side,
    c = Math.cos(angle),
    s = Math.sin(angle)
  return [c * p[0] + s * p[2] + (normal ? 0 : 0.26 * side), p[1], c * p[2] - s * p[0]]
}

const mirror = (p: V, side: number): V => [p[0] * side, p[1], p[2]]
const smooth = (t: number) => Math.max(0, Math.min(1, t)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, t)))
function sleeve(p: V, back: number) {
  // Project onto the two arm bones. Let each end of a bend share the next bone.
  const along = (a: V, c: V) => dot(sub(p, a), sub(c, a)) / dot(sub(c, a), sub(c, a))
  const root: V = [0.185, 1.338, 0],
    bend: V = [0.401, 1.131, 0.015],
    wrist: V = [0.532, 0.974, 0.178]
  const shoulder = smooth((0.33 - along(root, bend)) / 0.42)
  const low = smooth((along(bend, wrist) + 0.22) / 0.46) * (1 - shoulder)
  const k = 3 + back * 2
  return [20 + back, k, k + 1, shoulder, 1 - shoulder - low]
}

// Transfer baked occlusion, cloth looseness and the room left for bending from the nearest
// vertex of the same piece on the same side. Do this once offline, well away from the render loop.
function material(piece: number, p: V) {
  let nearest = -1,
    d = Infinity
  const a = skin.v
  for (let i = 0; i < a.length; i += 15) {
    if (a[i + 6] !== piece || p[0] * a[i] < 0) continue
    const t = (p[0] - a[i]) ** 2 + (p[1] - a[i + 1]) ** 2 + (p[2] - a[i + 2]) ** 2
    if (t < d) {
      nearest = i
      d = t
    }
  }
  assert(nearest >= 0 && d < 0.01, 'Part outside the original silhouette')
  return [...a.subarray(nearest + 6, nearest + 10)]
}

for (const kind of ['boot', 'sleeve']) {
  const rigid = kind === 'boot'
  const vertices: number[] = [],
    indices: number[] = []
  for (const back of [0, 1]) {
    const side = 1 - 2 * back,
      foot = 11 + back
    for (const part of rigid ? parts.slice(0, 5) : parts.slice(5)) {
      const first = vertices.length / 15
      for (const [i, p] of part.p.entries()) {
        const pos = rigid ? boot(p, side) : mirror(p, side)
        const normal = rigid ? boot(part.n[i], side, true) : mirror(part.n[i], side)
        const weight = rigid ? [foot, foot, foot, 1, 0] : sleeve(p, back)
        assert(weight[3] >= 0 && weight[4] >= 0 && weight[3] + weight[4] <= 1.00001)
        vertices.push(...pos, ...normal, ...material(rigid ? 4 : 0, pos), ...weight)
      }
      for (let j = 0; j < part.ix.length; j += 3) {
        const [a, c, d] = part.ix.slice(j, j + 3)
        if (!rigid && back) indices.push(first + a, first + d, first + c)
        else indices.push(first + a, first + c, first + d)
      }
    }
  }
  assert(vertices.every(Number.isFinite) && vertices.length / 15 < 65536)
  const header = new Uint32Array([vertices.length / 15, indices.length])
  const file = Buffer.concat([
    Buffer.from(header.buffer),
    Buffer.from(new Float32Array(vertices).buffer),
    Buffer.from(new Uint16Array(indices).buffer),
  ])
  writeFileSync(join(out, kind + '.bin'), file)
  console.log(
    kind,
    vertices.length / 30,
    'vertices,',
    indices.length / 6,
    'triangles per side,',
    file.length,
    'bytes for both',
  )
}
