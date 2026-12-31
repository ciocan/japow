// A rider facing away from a wall needs the whole way out in view.
// A round hole through the wall only shows the rider.
import { expect, test } from 'bun:test'
import { U } from '../src/engine/layout.gen'
import { platform } from '../src/engine/resort'
import { liftAxes, mountain, rusutsu } from './hill'

function inside(p: number[], x: number, z: number) {
  let yes = false
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    if (p[i + 1] > z !== p[j + 1] > z && x < p[i] + ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1])) yes = !yes
  }
  return yes
}

type Start = readonly [number, number, number]

for (const [name, { resort, made, ride }] of [
  ['Rusutsu', rusutsu],
  ['Hirafu', await mountain('hirafu')],
] as const) {
  if (!made) continue
  for (const d of [0.7, 1.32, 3.8, 0]) {
    const subject = d ? 'houses from ' + d + ' m' : 'halls and staff huts'
    test('the camera stays outside ' + subject + ' at ' + name, () => {
      let count = 0,
        hidden = 0,
        nearest = Infinity,
        heading = Infinity
      function check([x, z, dir]: Start, wall: (x: number, z: number) => boolean) {
        ride.startHill(x, z, dir)
        ride.setLifts(0, true)
        for (let j = 0; j < 2; j++) {
          ride.fillHill()
          ride.frame(1 / 60, 0, 0, 0, 390 / 844, 300, 1)
        }
        const h = ride.hud,
          u = ride.uni
        expect(ride.onFoot || h.chair >= 0 || wall(h.u, -h.world)).toBe(false)
        count++
        const dx = u[U.org] + u[U.eye] - h.u,
          dz = u[U.org + 2] + u[U.eye + 2] + h.world
        const dy = u[U.org + 1] + u[U.eye + 1] - h.y - 0.8
        const f = U.basis + 8
        heading = Math.min(heading, u[f] * Math.sin(dir) - u[f + 2] * Math.cos(dir))
        nearest = Math.min(nearest, -dx * u[f] - dy * u[f + 1] - dz * u[f + 2])
        for (let i = 1; i <= 32; i++) {
          if (wall(h.u + (dx * i) / 32, -h.world + (dz * i) / 32)) {
            hidden++
            break
          }
        }
      }
      if (d) {
        for (const { p } of resort.houses) {
          const a = (p[0] + p[2]) * 0.5,
            b = (p[1] + p[3]) * 0.5,
            dx = p[2] - p[0],
            dz = p[3] - p[1]
          const length = Math.hypot(dx, dz)
          if (!length) continue
          const side = inside(p, a - dz / length, b + dx / length) ? -1 : 1

          const x = a - (dz / length) * side * d,
            z = b + (dx / length) * side * d
          if (!inside(p, x, z)) check([x, z, Math.atan2(x - a, b - z)], (x, z) => inside(p, x, z))
        }
      } else {
        for (const l of resort.lifts) {
          if (l.way === 'back') continue
          for (const [k, h] of l.sheds.entries()) {
            const { at, local } = liftAxes(l, k),
              [cu, cv] = local(h.x, h.z)
            const [u, v] = platform(l, k).hut
            for (const side of [-1, 1]) {
              const yaw = Math.PI * 0.5 * side
              if (u)
                check(at(u + side * 3.35, v, yaw), (x, z) => {
                  const [a, b] = local(x, z)
                  return Math.abs(a - u) < 1.75 && Math.abs(b - v) < 2.2
                })
              if (['hall', 'gable', 'stilts'].includes(h.kind))
                check(at(cu + side * (h.wide / 2 + 2), cv + 0.3 * h.long, yaw), (x, z) => {
                  const [a, b] = local(x, z)
                  return Math.abs(a - cu) < h.wide / 2 && Math.abs(b - cv) < h.long / 2
                })
            }
          }
        }
      }
      // One point at 3.8 m would lie in another wing of the same house.
      const expected = d ? resort.houses.length - Number(d === 3.8 && name === 'Hirafu') : name === 'Rusutsu' ? 60 : 36
      expect(count).toBe(expected)
      expect(heading).toBeGreaterThan(0.06)
      expect(hidden).toBe(0)
      expect(nearest).toBeGreaterThan(2)
    })
  }
}

// Glide along one face, then cross the line of the next wall
// beyond the actual corner.
test.skipIf(!rusutsu.made)('the board slides past a corner without catching the end of the other wall', () => {
  const { ride: g, resort } = rusutsu
  const { p } = resort.houses[40]
  const dir = Math.atan2(p[1] - p[3], p[0] - p[2])
  const dx = Math.sin(dir),
    dz = -Math.cos(dir)
  const x = (p[0] + p[2]) * 0.5,
    z = (p[1] + p[3]) * 0.5
  g.startHill(x + dx * 0.7, z + dz * 0.7, dir + 0.92)
  g.setLifts(0, true)
  let previous = g.hud,
    jump = 0
  let along = -Infinity,
    room = Infinity
  for (let j = 0; j < 240; j++) {
    g.fillHill()
    g.frame(1 / 60, j < 58 || j >= 125 ? 0 : 0.66, 0, 0, 844 / 390, 300, 1)
    const h = g.hud
    if (j) jump = Math.max(jump, Math.hypot(previous.u - h.u, previous.world - h.world))
    previous = h
    // The wall ends at p[0]. Include the distance to the corner
    // once the middle of the board is past it.
    const a = h.u - p[0],
      b = -h.world - p[1]
    const end = b * dx - a * dz
    along = Math.max(along, end)
    room = Math.min(room, Math.hypot(a * dx + b * dz, Math.max(0, end)))
  }
  expect(jump).toBeLessThan(0.12)
  expect(room).toBeGreaterThan(0.9)
  expect(along).toBeGreaterThan(0.25)
})

// Glide out along the fence, brush its inside corner and turn past the
// staff hut. The board turns faster than a camera on springs.
for (const [w, h] of [
  [390, 844],
  [844, 390],
  [1440, 900],
]) {
  if (!rusutsu.made) continue
  test('the board and helmet stay in view round a staff hut at ' + w + ' by ' + h, () => {
    const { ride: g, resort } = rusutsu
    const l = resort.lifts[3],
      { at } = liftAxes(l, 0),
      [a, b] = platform(l, 0).hut
    g.startHill(...at(a + 3.35, b, Math.PI * 0.5 - 1.31))
    g.setLifts(0, true)
    let edge = 0,
      step = 0
    const last = [0, 0, 0]
    for (let i = 0; i < 165; i++) {
      g.fillHill()
      g.frame(1 / 60, i < 58 || i >= 125 ? 0 : -0.66, 0, 0, w / h, 300, 1)
      const u = g.uni,
        board = U.rider + 192,
        head = U.rider + 24
      const points = [-1, 1].map((side) => [0, 4, 8].map((row) => u[board + row + 3] + side * 0.81 * u[board + row]))
      points.push([0, 4, 8].map((row) => u[head + row + 3] + 1.615 * u[head + row + 1]))
      for (const p of points) {
        const axis = (j: number) => p.reduce((t, v, k) => t + v * u[U.view + 4 * k + j], u[U.view + 12 + j])
        expect(axis(3)).toBeGreaterThan(1.5)
        edge = Math.max(edge, Math.abs(axis(0) / axis(3)), Math.abs(axis(1) / axis(3)))
      }
      const right = [0, 1, 2].map((k) => u[U.basis + k])
      if (i) step = Math.max(step, Math.hypot(...right.map((r, j) => r - last[j])))
      last.splice(0, 3, ...right)
    }
    expect(edge).toBeLessThan(0.88)
    expect(step).toBeLessThan(0.09)
  })
}
