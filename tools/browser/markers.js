// Count the change when a marker goes away. Repeat without the rider,
// spray and nearer props. Leave the shadows in both pictures.
import { D } from '../../src/engine/module.ts'

export function markers(g, r, groups, front, keep) {
  const { gl, canvas } = r
  const rider = r.drawRider, cloud = g.draws[D.puffs]
  const read = () => {
    r.draw(g, 0)
    const b = new Uint8Array(canvas.width * canvas.height * 4)
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, b)
    return b
  }
  function put(list, on) {
    for (const [i, v] of list) g.inst[i] = on ? v : 0
  }
  function pixels(a, b) {
    let n = 0
    for (let j = 0; j < a.length; j += 4) {
      if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 12) n++
    }
    return n
  }
  function count(a, group) {
    put(group, false)
    const n = pixels(a, read())
    put(group, true)
    return n
  }
  r.freshTrail = r.freshEye = true
  const full = read()
  const png = keep ? canvas.toDataURL() : null
  try {
    const marks = groups.map((group) => ({ pixels: count(full, group) }))
    r.drawRider = (pass, game) => {
      if (pass !== 'rider') rider.call(r, pass, game)
    }
    const body = pixels(full, read())
    put(front, false)
    g.draws[D.puffs] = 0
    const empty = read()
    groups.forEach((group, i) => { marks[i].open = count(empty, group) })
    r.drawRider = rider
    const whole = pixels(empty, read())
    if (gl.getError() || gl.isContextLost()) throw Error('bad WebGL')
    return { marks, body, whole, png }
  } finally {
    r.drawRider = rider
    g.draws[D.puffs] = cloud
    put(front, true)
    for (const group of groups) put(group, true)
  }
}
