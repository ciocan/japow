// The survey uses a fixed morning light. These small hills put the
// sun, the eave and a point on the edge of the shade in one plane.
import { expect, test } from 'bun:test'
import { shadows, type House, type Resort } from '../src/engine/resort'

const hall: House = { look: 'plain', floor: 5, high: 8.6, p: [20, 20, 30, 20, 30, 30, 20, 30] }
const empty = new Float32Array(0)
const side = 51,
  size = side * side
function light(sun: Resort['light'], houses = [hall], rise = 0, lean?: Resort['lean']) {
  const heights = Uint16Array.from(
    { length: size },
    (_, i) =>
      500 +
      Math.round(
        100 * (rise * ((i % side) - 20) - (lean ? lean[0] + lean[1] * (i % side) + lean[2] * Math.floor(i / side) : 0)),
      ),
  )
  const map = {
    cols: side,
    rows: side,
    step: 1,
    x0: 0,
    z0: 0,
    light: sun,
    heights,
    lean,
    shade: new Uint8Array(size).fill(255),
    trees: { x: empty, z: empty, tall: empty, kind: new Uint8Array(0) },
    houses,
  }
  const cover = shadows(map)
  return (x: number, z: number) => cover[z * side + x]
}

for (const [x, z] of [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]) {
  test('ten metres of wall give ten metres of shade away from the sun at ' + x + ', ' + z, () => {
    const at = light([x, 1, z])
    const lee = (d: number, q = 0) => at(25 - (5 + d) * x - q * z, 25 - (5 + d) * z + q * x)
    expect(lee(8)).toBe(0)
    expect(lee(12)).toBe(255)
    expect(lee(6, 7)).toBe(255)
    expect(lee(-12)).toBe(255)
  })
}
test('the edge rises sooner on a bank and later on a dip', () => {
  expect(light([1, 1, 0], [hall], -0.1)(10, 25)).toBe(255)
  expect(light([1, 1, 0], [hall], 0.2)(9, 25)).toBe(0)
})
test('the ridge of a lodge stands above its eaves', () => {
  const end = light([1, 1, 0], [{ ...hall, look: 'lodge' }])
  expect(end(8, 25)).toBe(0)
  expect(end(8, 20)).toBe(255)
  expect(end(5, 25)).toBe(255)
})
test('a diagonal shadow follows the corner and respects the survey boundary', () => {
  const at = light([1, 1, 1])
  expect(at(13, 13)).toBe(0)
  expect(at(21, 12)).toBe(0)
  expect(at(25, 12)).toBe(255)
  const near = light([1, 0.5, 1], [{ ...hall, p: [-1, 4, 9, 4, 9, 9, -1, 9] }])
  expect(near(2, 2)).toBe(0)
  expect(near(50, 1)).toBe(255)
})
test('changing the plane under the survey leaves the same shadow', () => {
  for (const [x, z] of [
    [1, -0.5],
    [-1, 0.5],
    [0.5, 1],
    [-0.5, -1],
  ]) {
    const sun: Resort['light'] = [x, 0.75, z]
    const flat = light(sun, [hall], 0.125)
    const tilt = light(sun, [hall], 0.125, [-130, 1.25, 1])
    let miss = 0
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) if (Math.abs(flat(i, j) - tilt(i, j)) > 1) miss++
    expect(miss).toBe(0)
  }
})
test('the projected edge splits a cell and two adjoining walls leave no seam', () => {
  const at = light([1, 1, 0])
  expect(at(14, 20)).toBeGreaterThan(108)
  expect(at(14, 20)).toBeLessThan(148)
  const other = { ...hall, p: hall.p.map((p, i) => (i % 2 ? p - 10 : p)) }
  const both = light([1, 1, 0], [hall, other])
  expect(both(14, 20)).toBe(0)
  expect(both(14, 19)).toBe(0)
  expect(both(14, 21)).toBe(0)
  expect(both(14, 9)).toBe(255)
})
// Check a long shadow against a ray from each sample, including
// the last partial square in the cache of low ground.
test('a shadow crosses survey squares in either direction', () => {
  const cols = 177,
    rows = 165,
    n = cols * rows
  const heights = Uint16Array.from(
    { length: n },
    (_, i) => 20000 + Math.round(600 * Math.sin(i * 0.25) + (i % cols) * 40),
  )
  const lean: Resort['lean'] = [-220, -0.125, 0.25]
  const houses = [{ ...hall, high: 113.6, floor: 5, p: [147, 141, 179, 141, 179, 173, 147, 173] }]
  const trees = { x: empty, z: empty, tall: empty, kind: new Uint8Array(0) }
  const shade = new Uint8Array(n).fill(255)
  const dx = [-7, 1, 7, -1, 3, -5, 5, -3],
    dz = [-3, -7, 3, 7, -1, 5, -5, 1]
  for (const [a, b] of [
    [1, -0.38],
    [-1, 0.38],
    [0.38, 1],
    [-0.38, -1],
  ]) {
    const across = Math.abs(b) > Math.abs(a)
    const sun = shadows({ cols, rows, step: 2, x0: 0, z0: 0, heights, lean, trees, shade, houses, light: [a, 0.61, b] })
    let miss = 0,
      partial = 0
    for (let i = 0; i < n; i++) {
      const x = 2 * (i % cols),
        z = 2 * Math.floor(i / cols)
      if (x > 145 && x < 181 && z > 139 && z < 175) continue
      const top = (120 - heights[i] * 0.01 - lean[0] - x * lean[1] - z * lean[2]) / 0.61
      let lit = 8
      for (let j = 0; j < 8; j++) {
        const sx = x + (across ? dx : dz)[j] / 8,
          sz = z + (across ? dz : dx)[j] / 8
        const enter = Math.max(0, ((a > 0 ? 147 : 179) - sx) / a, ((b > 0 ? 141 : 173) - sz) / b)
        const leave = Math.min(top, ((a > 0 ? 179 : 147) - sx) / a, ((b > 0 ? 173 : 141) - sz) / b)
        if (enter < leave) lit--
      }
      if (lit > 0 && lit < 8) partial++
      if (Math.round((lit * 255) / 8) !== sun[i]) miss++
    }
    expect(partial).toBeGreaterThan(40)
    expect(miss).toBe(0)
  }
})
