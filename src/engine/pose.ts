// A rider's pose as the live server passes it on: 80 bytes that become the 22 bones of the model. live/PROTOCOL.md
// describes them. Nothing here reads or sends anything.
//
// The bytes come from other people's pages, so any 80 of them have to give a body made of real numbers.

import { RIDER_BONES, PARTS, POSE_BYTES } from './layout.gen'
import { Workspace } from './resort-module'

export { PARTS, POSE_BYTES }

/** Numbers in the bones: three rows of four for each. */
export const BONES = RIDER_BONES * 12

// None of these calls allocate. Copy the result before the next pose uses the same workspace.
const work = new Workspace(),
  start = work.reserve(POSE_BYTES + (PARTS * 3 + BONES) * 4 + 24),
  head = new Float64Array(work.buffer, start, 3),
  wire = new Uint8Array(work.buffer, start + 24, POSE_BYTES),
  first = new Float32Array(work.buffer, wire.byteOffset + POSE_BYTES, PARTS),
  second = new Float32Array(work.buffer, first.byteOffset + first.byteLength, PARTS),
  pose = new Float32Array(work.buffer, second.byteOffset + second.byteLength, PARTS),
  body = new Float32Array(work.buffer, pose.byteOffset + pose.byteLength, BONES)

export function pack(b: ArrayLike<number>, o = 0): Uint8Array<ArrayBuffer> {
  for (let i = 0; i < BONES; i++) body[i] = b[o + i]
  work.e.jp_pack(body.byteOffset, BONES, wire.byteOffset, POSE_BYTES)
  return wire.slice()
}

export function unpack(bytes: Uint8Array, out: Float32Array) {
  if (bytes.length !== POSE_BYTES) throw new RangeError('Wrong pose length')
  wire.set(bytes)
  work.e.jp_unpack(wire.byteOffset, POSE_BYTES, pose.byteOffset, PARTS)
  out.set(pose)
  return out
}

export function real(p: Float32Array) {
  first.set(p)
  return !!work.e.jp_real(first.byteOffset, PARTS)
}

export function mix(a: Float32Array, b: Float32Array, k: number, out: Float32Array) {
  first.set(a)
  second.set(b)
  work.e.jp_mix(first.byteOffset, PARTS, second.byteOffset, PARTS, k, pose.byteOffset, PARTS)
  out.set(pose)
  return out
}

export function turn(p: Float32Array, by: number, out: Float32Array) {
  first.set(p)
  work.e.jp_turn(first.byteOffset, PARTS, by, pose.byteOffset, PARTS)
  out.set(pose)
  return out
}

function bones(p: Float32Array, x: number, y: number, z: number) {
  first.set(p)
  work.e.jp_stand(first.byteOffset, PARTS, x, y, z, body.byteOffset, BONES)
}

export function stand(p: Float32Array, x: number, y: number, z: number, out: Float32Array, o = 0) {
  bones(p, x, y, z)
  out.set(body, o)
}

export function crown(p: Float32Array, x: number, y: number, z: number) {
  bones(p, x, y, z)
  work.e.jp_crown(body.byteOffset, BONES, head.byteOffset, 3)
  return Array.from(head)
}
