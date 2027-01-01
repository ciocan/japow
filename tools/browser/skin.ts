// The three weighted joints in the rider shader. Use the same bones
// and vertex indices as the frame being drawn.
export function skin(b: Float32Array, v: Float32Array, j: number, row: number) {
  const x = v[j],
    y = v[j + 1],
    z = v[j + 2]
  const i = 12 * v[j + 10] + row,
    k = 12 * v[j + 11] + row,
    l = 12 * v[j + 12] + row
  const a = v[j + 13],
    w = v[j + 14]
  return (
    a * (x * b[i] + y * b[i + 1] + z * b[i + 2] + b[i + 3]) +
    w * (x * b[k] + y * b[k + 1] + z * b[k + 2] + b[k + 3]) +
    (1 - a - w) * (x * b[l] + y * b[l + 1] + z * b[l + 2] + b[l + 3])
  )
}
