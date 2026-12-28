// A rider's pose as the live server passes it on: 80 bytes that become the 22 bones of the model. live/PROTOCOL.md
// describes them. Nothing here reads or sends anything.
//
// The bytes come from other people's pages, so any 80 of them have to give a body made of real numbers.

import { RIDER_BONES } from './module'

export const POSE_BYTES = 80
/** Numbers in a pose between the bytes and the bones: the pelvis, 18 rotations as w, x, y, z, and the two bends. */
export const PARTS = 77
/** Numbers in the bones: three rows of four for each. */
export const BONES = RIDER_BONES * 12

const BOARD = 16,
  PELVIS = 0,
  NOSE = 17,
  TAIL = 18,
  HINGE = 0.26, // metres from the middle of the board to where its ends bend
  SMALL = 1023 / Math.SQRT2, // steps for each 1 of a rotation's parts
  BEND = 200, // steps to a radian
  REACH = 2 // metres that a pelvis can be from its board

type Joint = [bone: number, from: number, x: number, y: number, z: number]
/** Every bone that has a rotation of its own, after the one it hangs from, and the joint they share in the model. */
const CHAIN: Joint[] = [
  [BOARD, -1, 0, 0, 0],
  [PELVIS, -1, 0, 0.893, 0],
  [13, 0, 0, 0.985, 0],
  [1, 13, 0, 1.105, 0],
  [2, 1, 0, 1.44, -0.01],
  [19, 0, 0, 0.86, 0],
  ...([1, -1] as const).flatMap((s): Joint[] => {
    const f = s > 0
    return [
      [f ? 20 : 21, 1, 0.03 * s, 1.335, 0],
      [f ? 3 : 5, f ? 20 : 21, 0.185 * s, 1.338, 0],
      [f ? 4 : 6, f ? 3 : 5, 0.401 * s, 1.131, 0.015],
      [f ? 14 : 15, f ? 4 : 6, 0.532 * s, 0.974, 0.178],
      [f ? 7 : 9, 0, 0.09 * s, 0.843, 0],
      [f ? 8 : 10, f ? 7 : 9, 0.2419 * s, 0.4842, 0.1571],
    ]
  }),
]

type Numbers = ArrayLike<number>

/** The rotation of a bone as w, x, y, z. */
function turnOf(b: Numbers, o: number): number[] {
  const [a, d, g, , h, e, f, , c, i, k] = Array.from({ length: 11 }, (_, n) => b[o + n])
  // Whichever part is largest is worked out from the diagonal, and the others from it.
  const four = [1 + a + e + k, 1 + a - e - k, 1 - a + e - k, 1 - a - e + k],
    most = four.indexOf(Math.max(...four)),
    s = 0.5 / Math.sqrt(four[most])
  return [
    [four[0], i - f, g - c, h - d],
    [i - f, four[1], d + h, g + c],
    [g - c, d + h, four[2], f + i],
    [h - d, g + c, f + i, four[3]],
  ][most].map((v) => v * s)
}

const hold = (n: number, most: number) => Math.min(Math.max(Math.round(n), -most), most)

/** The 80 bytes of the bones at `o` in `b`. */
export function pack(b: Numbers, o = 0): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(POSE_BYTES),
    v = new DataView(out.buffer),
    board = o + BOARD * 12
  for (let r = 0; r < 3; r++) {
    // The board's joint is the model's origin, so its place is its bone's last column.
    const pelvis = b[o + r * 4 + 1] * CHAIN[1][3] + b[o + r * 4 + 3]
    v.setInt16(r * 2, hold((pelvis - b[board + r * 4 + 3]) * 1000, 32767), true)
  }
  CHAIN.forEach(([bone], i) => {
    const q = turnOf(b, o + bone * 12),
      most = q.reduce((m, p, k) => (Math.abs(p) > Math.abs(q[m]) ? k : m), 0),
      flip = q[most] < 0 ? -1 : 1
    let bits = most
    q.forEach((p, k) => {
      if (k !== most) bits = bits * 1024 + Math.min(Math.max(Math.round((p * flip * Math.SQRT2 + 1) * 511.5), 0), 1023)
    })
    v.setUint32(6 + i * 4, bits, true)
  })
  // How far each end points up from the board, along the board's own x and y.
  ;[NOSE, TAIL].forEach((bone, i) => {
    const end = o + bone * 12,
      along = (axis: number) => [0, 4, 8].reduce((sum, r) => sum + b[end + r] * b[board + r + axis], 0)
    v.setInt8(78 + i, hold(Math.atan2(along(1), along(0)) * BEND * (i ? -1 : 1), 127))
  })
  return out
}

/** Read the bytes into `out`, which has room for `PARTS` numbers. */
export function unpack(bytes: Uint8Array, out: Float32Array) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, POSE_BYTES)
  for (let i = 0; i < 3; i++) out[i] = v.getInt16(i * 2, true) / 1000
  for (let i = 0; i < CHAIN.length; i++) {
    const bits = v.getUint32(6 + i * 4, true),
      most = bits >>> 30,
      o = 3 + i * 4
    let left = 1,
      shift = 20
    for (let k = 0; k < 4; k++) {
      if (k === most) continue
      const p = ((bits >>> shift) & 1023) / SMALL - Math.SQRT1_2
      out[o + k] = p
      left -= p * p
      shift -= 10
    }
    // Made-up bytes can leave less than nothing for the largest part, so the length is put right in any case.
    out[o + most] = Math.sqrt(Math.max(left, 0))
    if (left <= 0) even(out, o)
  }
  out[75] = v.getInt8(78) / BEND
  out[76] = v.getInt8(79) / BEND
  return out
}

/** Give a rotation the length 1 again. */
function even(q: Float32Array, o: number) {
  const l = Math.hypot(q[o], q[o + 1], q[o + 2], q[o + 3])
  if (l < 1e-6) q.set([1, 0, 0, 0], o)
  else for (let k = 0; k < 4; k++) q[o + k] /= l
}

/** Whether these can be a body. The server never looks, so somebody could send a pelvis far from its board. */
export const real = (p: Float32Array) => Math.hypot(p[0], p[1], p[2]) < REACH

/** The pose between two others, `k` of the way from `a` to `b`. */
export function mix(a: Float32Array, b: Float32Array, k: number, out: Float32Array) {
  for (let i = 0; i < 3; i++) out[i] = a[i] + (b[i] - a[i]) * k
  for (let o = 3; o < 75; o += 4) {
    // A rotation and its negative are the same turn. Blend with the nearer one.
    const near = a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2] + a[o + 3] * b[o + 3] < 0 ? -k : k
    for (let i = o; i < o + 4; i++) out[i] = a[i] * (1 - k) + b[i] * near
    even(out, o)
  }
  for (let i = 75; i < PARTS; i++) out[i] = a[i] + (b[i] - a[i]) * k
  return out
}

/** Turn a whole pose to the right, by an angle in radians. */
export function turn(p: Float32Array, by: number, out: Float32Array) {
  const c = Math.cos(by),
    s = Math.sin(by),
    a = Math.cos(by / 2),
    b = -Math.sin(by / 2)
  const x = p[0],
    z = p[2]
  out.set(p)
  // North is -z, so a turn to the right goes from x to z.
  out[0] = x * c - z * s
  out[2] = x * s + z * c
  for (let o = 3; o < 75; o += 4) {
    const [w, i, j, k] = [p[o], p[o + 1], p[o + 2], p[o + 3]]
    out[o] = a * w - b * j
    out[o + 1] = a * i + b * k
    out[o + 2] = a * j + b * w
    out[o + 3] = a * k - b * i
  }
  return out
}

/** Work out the bones for a board at x, y, z, and write them to `out` from `o` on. */
export function stand(p: Float32Array, x: number, y: number, z: number, out: Float32Array, o = 0) {
  for (let i = 0; i < CHAIN.length; i++) {
    const [bone, from, jx, jy, jz] = CHAIN[i],
      q = 3 + i * 4,
      a = p[q],
      b = p[q + 1],
      c = p[q + 2],
      d = p[q + 3],
      at = o + bone * 12
    let tx = x,
      ty = y,
      tz = z
    if (from >= 0) {
      const f = o + from * 12
      tx = out[f] * jx + out[f + 1] * jy + out[f + 2] * jz + out[f + 3]
      ty = out[f + 4] * jx + out[f + 5] * jy + out[f + 6] * jz + out[f + 7]
      tz = out[f + 8] * jx + out[f + 9] * jy + out[f + 10] * jz + out[f + 11]
    } else if (bone === PELVIS) {
      tx += p[0]
      ty += p[1]
      tz += p[2]
    }
    const xx = 1 - 2 * (c * c + d * d),
      xy = 2 * (b * c - a * d),
      xz = 2 * (b * d + a * c),
      yx = 2 * (b * c + a * d),
      yy = 1 - 2 * (b * b + d * d),
      yz = 2 * (c * d - a * b),
      zx = 2 * (b * d - a * c),
      zy = 2 * (c * d + a * b),
      zz = 1 - 2 * (b * b + c * c)
    out[at] = xx
    out[at + 1] = xy
    out[at + 2] = xz
    out[at + 3] = tx - xx * jx - xy * jy - xz * jz
    out[at + 4] = yx
    out[at + 5] = yy
    out[at + 6] = yz
    out[at + 7] = ty - yx * jx - yy * jy - yz * jz
    out[at + 8] = zx
    out[at + 9] = zy
    out[at + 10] = zz
    out[at + 11] = tz - zx * jx - zy * jy - zz * jz
  }
  const board = o + BOARD * 12
  // The feet are strapped to the board.
  out.copyWithin(o + 11 * 12, board, board + 12)
  out.copyWithin(o + 12 * 12, board, board + 12)
  for (let i = 0; i < 2; i++) {
    const at = o + (NOSE + i) * 12,
      bend = i ? -p[76] : p[75],
      hinge = i ? -HINGE : HINGE,
      c = Math.cos(bend),
      s = Math.sin(bend)
    for (let r = 0; r < 12; r += 4) {
      const bx = out[board + r],
        by = out[board + r + 1]
      out[at + r] = bx * c + by * s
      out[at + r + 1] = by * c - bx * s
      out[at + r + 2] = out[board + r + 2]
      out[at + r + 3] = out[board + r + 3] + (bx - out[at + r]) * hinge
    }
  }
}

const body = new Float32Array(BONES),
  HEAD = 2 * 12,
  CROWN = 1.72 // metres, the top of the helmet in the model

/** The top of the helmet of a rider whose board is at x, y, z. */
export function crown(p: Float32Array, x: number, y: number, z: number) {
  stand(p, x, y, z, body)
  return [0, 4, 8].map((r) => body[HEAD + r + 1] * CROWN + body[HEAD + r + 3])
}
