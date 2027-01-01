// Look over the same half-metre rows sent to WebGL. Each fresh strip replaces
// the previous one in its slot, even if the camera has moved to a new origin.
import { D, U, STRIPS, STRIP_FLOATS, COLS, type Game } from '../../src/engine/module'

export function sightline(g: Game) {
  const u = g.uni
  const stage = Array.from({ length: STRIPS }, () => new Float32Array(STRIP_FLOATS))
  const slots = new Int32Array(STRIPS)
  function save(k: number) {
    if (k >= 0) {
      stage[k % STRIPS].set(g.stage.subarray((k % 2) * STRIP_FLOATS, ((k % 2) + 1) * STRIP_FLOATS))
      slots[k % STRIPS] = k
    }
    return k
  }

  function height(x: number, s: number) {
    const k = Math.floor(s / 16)
    let idx = 0
    while (idx < g.draws[0] && g.draws[D.strips + idx * 4 + 3] !== k) idx++
    if (idx === g.draws[0] || slots[k % STRIPS] !== k) throw Error('Missing strip ' + k)
    const strip = stage[k % STRIPS],
      at = (s - k * 16) * 2
    function read(line: number) {
      const o = 10 * (COLS * line + (COLS - 1) / 2)
      const shift = 2 * (x - strip[o]),
        j = Math.floor(shift)
      if (Math.abs(j) > 78) throw Error('Outside the course')
      return strip[o + j * 10 + 1] * (1 - shift + j) + strip[o + j * 10 + 11] * (shift - j)
    }
    const a = Math.floor(at),
      f = at - a
    return u[U.strips + 2 * idx] + u[U.org + 1] + read(a) * (1 - f) + read(a + 1) * f
  }

  function sight(x: number, s: number) {
    const y = height(x, s)
    const a = u[U.org] + u[U.eye],
      b = u[U.org + 1] + u[U.eye + 1],
      q = -u[U.org + 2] - u[U.eye + 2]
    // How high above the snow at the target is the skyline?
    let hidden = 0
    for (let p = Math.floor(q * 2) + 1; p <= s * 2; p++) {
      const t = (p * 0.5 - q) / (s - q)
      const ground = height(a + (x - a) * t, p * 0.5)
      hidden = Math.max(hidden, (ground - b) / t + b - y)
    }
    const dx = x - u[U.org],
      dy = y + 0.9 - u[U.org + 1],
      dz = -s - u[U.org + 2]
    const axis = (j: number) => u[U.view + j] * dx + u[U.view + j + 4] * dy + u[U.view + j + 8] * dz + u[U.view + j + 12]
    const w = axis(3),
      px = 0.5 + (axis(0) * 0.5) / w,
      py = 0.5 - (axis(1) * 0.5) / w
    const inside = w > 0 && px > 0.01 && px < 0.99 && py > 0.01 && py < 0.99
    return { x, y, px, py, hidden, inside, clear: inside && hidden <= 0.9 }
  }
  return { save, sight, reset: () => slots.fill(-1) }
}
