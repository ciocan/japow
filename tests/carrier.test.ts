import { expect, test } from 'bun:test'
import { still } from '../src/engine/lift'
import { WALK_CM } from '../src/engine/layout.gen'
import { liftAxes, rusutsu } from './hill'
import { Shape } from '../src/engine/shape'
import { chair } from '../src/engine/carrier'
import { CABIN, PAIR, QUAD, SINGLE, SIX } from '../src/engine/resort'
import { Workspace } from '../src/engine/resort-module'

const work = new Workspace()

function measure(kind: number, close: boolean) {
  const shape = chair(work.e.jp_width(kind), kind, close)
  const { v, ix } = shape.build(work)
  expect(v.every(Number.isFinite)).toBe(true)
  let normal = 0,
    pan = -Infinity,
    width = 0,
    back = 0,
    bottom = 0
  for (let i = 0; i < v.length; i += 10) {
    const x = v[i],
      y = v[i + 1],
      z = v[i + 2]
    normal = Math.max(normal, Math.abs(1 - Math.hypot(v[i + 3], v[i + 4], v[i + 5])))
    if (v[i + 9] === 41) {
      if (z < 0.42) pan = Math.max(pan, y)
      else back = Math.max(back, z)
      width = Math.max(width, Math.abs(x))
    }
    bottom = Math.min(bottom, y)
  }
  expect(normal).toBeLessThan(0.00001)
  let min = Infinity,
    facing = 1
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 10,
      b = ix[i + 1] * 10,
      c = ix[i + 2] * 10
    const x = v[b] - v[a],
      y = v[b + 1] - v[a + 1],
      z = v[b + 2] - v[a + 2]
    const dx = v[c] - v[a],
      dy = v[c + 1] - v[a + 1],
      dz = v[c + 2] - v[a + 2]
    const nx = y * dz - z * dy,
      ny = z * dx - x * dz,
      nz = x * dy - y * dx
    const twice = Math.hypot(nx, ny, nz)
    min = Math.min(min, twice)
    const dot = (k: number) => nx * v[k + 3] + ny * v[k + 4] + nz * v[k + 5]
    const direction = (dot(a) + dot(b) + dot(c)) / (3 * twice)
    facing = Math.min(facing, direction)
  }
  expect(min).toBeGreaterThan(1e-8)
  expect(facing).toBeGreaterThan(0)
  return { pan, width, back, bottom, tris: ix.length / 3 }
}

for (const kind of [QUAD, PAIR, SIX, SINGLE]) {
  test('close and distant chairs leave the hips and shins in the same place, type ' + kind, () => {
    const a = measure(kind, true),
      b = measure(kind, false)
    expect(a.tris).toBeLessThan(5200)
    expect(b.tris).toBeLessThan(300)
    expect(a.width).toBeCloseTo(work.e.jp_width(kind), 1)
    expect(a.pan).toBeCloseTo(-3.36, 1)
    for (const key of ['width', 'pan', 'back', 'bottom'] as const) {
      expect(Math.abs(a[key] - b[key])).toBeLessThan(0.021)
    }
  })
}

function grip(fine: boolean, hand: number) {
  const { v } = chair(work.e.jp_width(QUAD), QUAD, fine, 'none', undefined, hand).build(work)
  const points = []
  for (let i = 0; i < v.length; i += 10) if (v[i + 9] === 37) points.push([v[i], v[i + 1], v[i + 2]])
  expect(points.length).toBeGreaterThan(0)
  return points
}

test('the grip stays in view when the chair changes detail at 38 m', () => {
  // Look across the cable from seat height, with the portrait lens at rest.
  const focal = 844 / (2 * 0.655)
  // The grip alone follows the pitch of the cable. See carrier.vert.glsl.
  function project(points: number[][], pitch: number, yaw: number) {
    const c = Math.cos(pitch),
      s = Math.sin(pitch),
      a = Math.cos(yaw),
      b = Math.sin(yaw)
    return points.map(([x, y, z]) => {
      const along = s * y + c * z
      const scale = focal / (38 + b * x - a * along)
      return [(a * x + b * along) * scale, (2.7 + c * y - s * z) * scale]
    })
  }
  const angles = Array.from({ length: 24 }, (_, i) => (Math.PI * i) / 12)
  let worst = 0
  for (const hand of [-1, 1]) {
    const near = grip(true, hand),
      far = grip(false, hand)
    for (const pitch of [-Math.PI / 12, 0, Math.PI / 12])
      for (const yaw of angles) {
        const a = project(near, pitch, yaw),
          b = project(far, pitch, yaw)
        for (const angle of angles) {
          const c = Math.cos(angle),
            s = Math.sin(angle)
          const edge = (points: number[][]) => Math.max(...points.map(([x, y]) => c * x + s * y))
          worst = Math.max(worst, Math.abs(edge(a) - edge(b)))
        }
      }
  }
  expect(worst).toBeLessThan(2)
})

test('King No.4 has one pole and no back or side rails', () => {
  for (const fine of [true, false]) {
    const { v } = chair(work.e.jp_width(SINGLE), SINGLE, fine).build(work)
    let pole = 0,
      back = 0,
      wire = 0
    for (let i = 0; i < v.length; i += 10) {
      const x = v[i],
        y = v[i + 1],
        z = v[i + 2]
      if (y > -3.32 && y < -1.99) {
        expect(x).toBeGreaterThan(0.295)
        expect(x).toBeLessThan(0.393)
        expect(Math.abs(z)).toBeLessThan(0.06)
        pole++
      }
      if (y > -3.33 && z > 0.408) back++
      if (Math.hypot(x, y) < 0.1 && Math.abs(z) < 0.3) wire++
    }
    expect(back).toBe(0)
    expect(pole).toBeGreaterThan(0)
    expect(wire).toBeGreaterThan(0)
  }
})

// The hand is clear of the bar before the rider stands.
test('the safety bar swings on its own bolts and clears the rider', () => {
  for (const kind of [QUAD, PAIR, SIX, SINGLE]) {
    const { v } = chair(work.e.jp_width(kind), kind, true).build(work)
    let pieces = 0,
      reach = 0,
      height = -Infinity,
      front = Infinity
    for (let i = 0; i < v.length; i += 10) {
      if (v[i + 9] !== 46 && v[i + 9] !== 47) continue
      pieces++
      if (Math.abs(v[i]) > 0.38) continue
      const y = v[i + 1] + 2.9,
        z = v[i + 2] - 0.55
      height = Math.max(height, 0.84 + Math.cos(1.22) * y - Math.sin(1.22) * z)
      front = Math.min(front, v[i + 2])
      reach = Math.max(reach, Math.hypot(y, z))
    }
    if (kind === SINGLE) expect(pieces).toBe(0)
    else {
      expect(pieces).toBeGreaterThan(0)
      expect(height).toBeGreaterThan(1.65)
      expect(front).toBeLessThan(-0.318)
      expect(reach).toBeLessThan(0.9)
    }
  }
})

// These halls extend past the flat part of the cable. Check the
// opening where the cable crosses the wall, not at the platform.
if (rusutsu.made)
  for (const lift of rusutsu.resort.lifts.slice(0, 2)) {
    test(lift.name + ' and its cable fit through the hall', () => {
      const { v } = still(lift).build(work)
      const {
        line,
        sheds: [hall],
      } = lift
      const a = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
      const u = Math.sin(a),
        w = -Math.cos(a)
      const along = (x: number, z: number) => (x - hall.x) * u + (z - hall.z) * w - hall.long / 2
      let opening = Infinity
      for (let i = 0; i < v.length; i += 10) {
        const x = v[i],
          z = v[i + 2]
        if (Math.abs(along(x, z)) < 0.01 && Math.abs((x - hall.x) * w - (z - hall.z) * u) < 0.01) {
          opening = Math.min(opening, v[i + 1])
        }
      }
      expect(Number.isFinite(opening)).toBe(true)
      let i = 3
      while (i < line.length && along(line[i], line[i + 2]) < 0) i += 3
      const from = along(line[i - 3], line[i - 1]),
        to = along(line[i], line[i + 2])
      const wire = line[i - 2] + ((line[i + 1] - line[i - 2]) * from) / (from - to)
      expect(opening - wire).toBeGreaterThan(0.54)
    })
  }

if (rusutsu.made)
  test('the exit through the rail on West No.1 Quad is open', () => {
    const lift = rusutsu.resort.lifts.find((l) => l.sheds[1].kind === 'deck')!
    const { v, ix } = still(lift).build(work)
    const {
      line,
      sheds: [, top],
    } = lift
    const x = line.at(-3)!,
      z = line.at(-1)!
    const a = Math.atan2(x - line[0], line[2] - z),
      c = Math.cos(a),
      s = Math.sin(a)
    let before = Infinity,
      after = Infinity
    for (let i = 0; i < ix.length; i += 3) {
      const tri = ix.slice(i, i + 3)
      if (
        !tri.every(
          (k) =>
            Math.abs((v[10 * k] - x) * c + (v[10 * k + 2] - z) * s - 5.3) < 0.06 && v[10 * k + 1] > top.floor + 0.9,
        )
      )
        continue
      // The automatic exit crosses this rail 2.6 m past the end of the survey.
      const zed = Array.from(tri, (k) => (v[10 * k] - x) * s - (v[10 * k + 2] - z) * c - 2.6)
      if (Math.max(...zed) < 0) before = Math.min(before, -Math.max(...zed))
      else after = Math.min(after, Math.min(...zed))
    }
    for (const gap of [before, after]) {
      expect(gap).toBeGreaterThan(1.65)
      expect(gap).toBeLessThan(3)
    }
  })

if (rusutsu.made)
  test('the way back from East Mountain has a side gate past the wheel', () => {
    const lifts = rusutsu.resort.lifts
    const slot = lifts.findIndex((l) => l.way === 'back' && l.seat === CABIN)
    const home = lifts[slot],
      hall = home.sheds[1]
    // The automatic exit crosses this wall 4.3 m beyond the cable.
    const { v, ix } = still(lifts[slot - 1], home).build(work)
    const x = home.line.at(-3)!,
      z = home.line.at(-1)!
    const dir = Math.atan2(x - home.line[0], home.line[2] - z),
      c = Math.cos(dir),
      s = Math.sin(dir)
    let room = Infinity
    for (let i = 0; i < ix.length; i += 3) {
      const tri = ix.subarray(i, i + 3)
      if (
        !tri.every(
          (k) => Math.abs((v[10 * k] - hall.x) * c + (v[10 * k + 2] - hall.z) * s - (home.door * hall.wide) / 2) < 0.08,
        )
      )
        continue
      if (tri.every((k) => v[10 * k + 1] > hall.floor + 2.35) || tri.every((k) => v[10 * k + 1] < hall.floor - 0.1))
        continue
      const axis = Array.from(tri, (k) => (v[10 * k] - x) * s - (v[10 * k + 2] - z) * c - 4.3)
      room = Math.min(room, Math.max(0, Math.min(...axis), -Math.max(...axis)))
    }
    expect(Number.isFinite(room)).toBe(true)
    expect(room).toBeGreaterThan(1.0)
  })

for (const [kind, cover] of [
  [QUAD, 'white'],
  [QUAD, 'cream'],
  [PAIR, 'cream'],
  [QUAD, 'smoke'],
  [SIX, 'smoke'],
] as const) {
  test('the ' + cover + ' screen folds over the back window, type ' + kind, () => {
    // Check both models, including visor locations on the distant cable.
    for (const near of [true, false]) {
      const w = work.e.jp_width(kind)
      const panes = near ? new Shape() : undefined
      const chairModel = chair(w, kind, near, cover, panes)
      const count = chairModel.build(work).ix.length / 3
      const glass = (panes ?? chairModel).build(work)
      let fixed = 0,
        moving = 0,
        front = Infinity,
        back = -Infinity,
        open = Infinity,
        low = Infinity
      const angle = 1.565,
        c = Math.cos(angle),
        s = Math.sin(angle)
      const v = glass.v
      for (let i = 0; i < v.length; i += 10) {
        const mat = v[i + 9] - (near ? 32 : 0)
        if (mat === 39) {
          fixed++
          back = Math.max(back, v[i + 2])
        }
        if (mat === 44) {
          moving++
          if (Math.abs(v[i]) > w - 0.2) continue
          const y = v[i + 1] + 2.84,
            z = v[i + 2] - 0.184
          front = Math.min(front, z + 0.184)
          low = Math.min(low, y + 0.9)
          if (0.184 + s * y + c * z < 0.45) open = Math.min(open, 0.9 + c * y - s * z)
        }
      }
      expect(fixed).toBeGreaterThan(near ? 180 : 7)
      expect(moving).toBeGreaterThan(near ? 180 : 7)
      expect(front).toBeLessThan(-0.71)
      expect(back).toBeGreaterThan(0.95)
      expect(low).toBeLessThan(0.82)
      expect(open).toBeGreaterThan(1.76)
      expect(Number.isFinite(open)).toBe(true)
      expect(count + (near ? glass.ix.length / 3 : 0)).toBeLessThan(near ? 8600 : 344)
    }
  })
}
if (rusutsu.made)
  test('the end wall of Gondola 1 clears the full width of the queue', () => {
    const lifts = rusutsu.resort.lifts
    const id = lifts.findIndex((l) => l.way === 'both' && l.seat === CABIN)
    const l = lifts[id],
      s = l.sheds[0]
    const { v, ix } = still(l, lifts[id + 1], lifts).build(work)
    const { local } = liftAxes(l, 0)
    const [, centre] = local(s.x, s.z)
    const u = l.gauge / 2 + (Math.sign(l.gauge) * WALK_CM) / 100
    let gap = Infinity
    for (let i = 0; i < ix.length; i += 3) {
      const ids = ix.subarray(i, i + 3)
      if (!ids.every((j) => Math.abs(local(v[10 * j], v[10 * j + 2])[1] - centre - s.long / 2) < 0.01)) continue
      if (!ids.some((j) => v[10 * j + 1] < s.floor + 1.9)) continue
      for (const j of ids) gap = Math.min(gap, Math.abs(local(v[10 * j], v[10 * j + 2])[0] - u))
    }
    expect(Number.isFinite(gap)).toBe(true)
    expect(gap).toBeGreaterThan(0.94)
  })
