// The same weighted joints as rider.vert.glsl, before wind and the gap at the waist.
function dot(b: Float32Array, i: number, j: number) {
  return b[i] * b[j] + b[i + 1] * b[j + 1] + b[i + 2] * b[j + 2]
}

function at(b: Float32Array, i: number, x: number, y: number, z: number) {
  return x * b[i] + y * b[i + 1] + z * b[i + 2] + b[i + 3]
}

export function skin(b: Float32Array, v: Float32Array, j: number, row: number) {
  const x = v[j],
    y = v[j + 1],
    z = v[j + 2]
  const i = 12 * v[j + 10] + row,
    k = 12 * v[j + 11] + row,
    l = 12 * v[j + 12] + row
  const a = v[j + 13],
    w = v[j + 14]
  const first = at(b, i, x, y, z), last = at(b, k, x, y, z)
  const linear = a * first + w * last + (1 - a - w) * at(b, l, x, y, z)
  if ((v[j + 10] !== 3 && v[j + 10] !== 5) || a * w <= 0) return linear

  // Relative rotation of the forearm. The antisymmetric part gives
  // the cross product in the two-bone dual quaternion blend.
  let trace = 0, cross = 0, gap = 0
  for (let n = 0; n < 12; n += 4) {
    const upper = i - row + n, lower = k - row + n
    trace += dot(b, upper, lower)
    const p = at(b, upper, x, y, z), d = at(b, lower, x, y, z) - p
    cross += d * (dot(b, lower, i) - dot(b, k, upper))
    // Let the inside of a sleeve fold against the middle of the thigh.
    const thigh = at(b, upper + 4 * 12, Math.sign(x) * 0.166, 0.664, 0.079)
    gap += (p + w * d - thigh) ** 2
  }
  const c = 0.5 * Math.sqrt(Math.max(0, 1 + trace))
  if (c <= 0.001) return linear
  const t = Math.min(1, Math.max(0, (Math.sqrt(gap) - 0.10) / 0.05))
  const scale = t * t * (3 - 2 * t) * a * w / (1 - 2 * a * w * (1 - c))
  return linear + scale * (cross / (4 * c) + (first - last) * (a - w) * (1 - c))
}
