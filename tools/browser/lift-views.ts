// Stay with the rider when the lift takes up the weight, turns
// past a tower or sets them back on snow. Check every frame before
// and after a skip. Ride the full length at 30 Hz.
import assert from 'node:assert/strict'
import { GRAB, U, RIDER_BONES, type Game } from '../../src/engine/module'
import { heightAt } from '../../src/engine/resort'
import { mountain, rusutsu, toward } from '../../tests/hill'

const dressed = new Float32Array(RIDER_BONES * 12)
function margin(g: Game) {
  const u = g.uni
  dressed.set(u.subarray(U.rider, U.rider + dressed.length))
  if (g.liftPosition >= 0) g.onBench(dressed)
  let room = 1
  for (const [bone, x, y, z] of [
    [2, 0, 1.708, -0.01],
    [16, 0.8, 0, 0],
    [16, -0.8, 0, 0],
    [16, 0, 0, 0],
  ]) {
    const [a, b, c] = [0, 4, 8].map((row) => {
      const i = bone * 12 + row
      return dressed[i] * x + dressed[i + 1] * y + dressed[i + 2] * z + dressed[i + 3]
    })
    const axis = (j: number) => u[U.view + j] * a + u[U.view + j + 4] * b + u[U.view + j + 8] * c + u[U.view + j + 12]
    const depth = axis(3)
    assert(depth > 0.5, 'the camera passed the rider')
    room = Math.min(room, 0.5 - (0.5 * Math.max(Math.abs(axis(0)), Math.abs(axis(1)))) / depth)
  }
  return room
}

const sizes = [
  [390, 844, 60, 0],
  [844, 390, 60, -1],
  [1440, 900, 60, 0],
  [390, 699, 30, 0],
  [844, 280, 120, 1],
]
const hills = [rusutsu, await mountain('hirafu')]
const misses: string[] = []
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
for (const [w, h, hz, look] of sizes) {
  let steps = 0,
    routes = 0,
    room = 1,
    clear = Infinity,
    turn = 0,
    speed = 0,
    change = 0
  for (const { resort, made, ride: g } of hills) {
    assert(made, 'both maps must be present')
    for (const [id, l] of resort.lifts.entries()) {
      const { line, gauge } = l
      const a = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!)
      const x = line[0] + (Math.cos(a) * gauge) / 2,
        z = line[2] + (Math.sin(a) * gauge) / 2
      g.startHill(x - 2 * Math.sin(a), z + 2 * Math.cos(a), a)
      g.setLifts(0, true)
      const steer = toward(x + 24 * Math.sin(a), z - 24 * Math.cos(a))
      let start = -1,
        end = -1,
        skip = -1,
        bad = false
      let pos: number[] | undefined, velocity: number[] | undefined, face: number[] | undefined
      const limit = hz === 30 ? Math.ceil(90 + 2 * l.stay + ((line.length / 3) * l.gap) / l.full) : 120
      for (let i = 0; i < limit * hz; i++) {
        // Let go before getting off. Reverse the thumb at full speed.
        const around = hz === 30 ? [1, -1, 0][Math.floor((i - start) / (6 * hz)) % 3] : look
        const [side, brake] = start < 0 ? steer(g.hud) : ([end < 0 ? around : 0, false] as const)
        g.fillHill()
        g.frame(1 / hz, side, brake ? 2 : 0, brake ? GRAB : 0, w / h, 300, 1)
        const u = g.uni,
          read = g.hud
        if (start < 0 && read.chair >= 0) {
          assert.equal(read.lift, id)
          start = i
        }
        if (start >= 0 && end < 0 && read.chair < 0) end = i
        const eye = [0, 1, 2].map((j) => u[U.eye + j] + u[U.org + j])
        const dir = [0, 1, 2].map((j) => u[U.basis + 8 + j])
        const pad = margin(g)
        const air = eye[1] - heightAt(resort, eye[0], eye[2])
        const cut = skip >= 0 && i === skip + 1
        const last = pos
        const v: number[] | undefined = last && !cut ? eye.map((value, j) => (value - last[j]) * hz) : undefined
        const run = v ? Math.hypot(...v) : 0
        const accel = velocity && v ? dist(velocity, v) * hz : 0
        const angle = face && !cut ? dist(dir, face) * hz : 0
        steps++
        clear = Math.min(clear, air)
        room = Math.min(room, pad)
        speed = Math.max(speed, run)
        change = Math.max(change, accel)
        turn = Math.max(turn, angle)
        if (!bad && !(pad >= 0.08 && air >= 0.7 && angle < 2.17 && run < 14 && accel < 99)) {
          misses.push([l.name, w, h, hz, i, start, skip, end, pad, air, angle, run, accel].join(' '))
          bad = true
        }
        pos = eye
        velocity = v
        face = dir
        if (start >= 0 && hz !== 30 && i === start + 18 * hz && end < 0) {
          g.skipLift()
          skip = i
        }
        if (end >= 0 && i >= end + 4 * hz) break
      }
      assert(end > start && start > 0, l.name + ' failed to board or leave')
      routes++
    }
  }
  console.log(w, h, hz, { routes, steps, room, clear, turn, speed, change })
}
assert.deepEqual(misses, [])
