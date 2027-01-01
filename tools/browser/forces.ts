// Run after lines.ts. Sample the exact same inputs, including the frame that releases each edge.
// Derive path acceleration from the velocity, independently of the forces reported by the model.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { LOCK, M, MOTION, MOVE, TICK, TRAINING, load } from '../../src/engine/module'
import { start } from '../../tests/ride'

type Line = { name: string; mode: number; seed: number; marks: Record<string, number>; controls: string }
const folder = Bun.argv[2] ?? 'tools/shots/lines'
const bytes = await Bun.file('src/engine/japow.wasm').arrayBuffer()
const { source, target, aspect, far, detail, lines } = (await Bun.file(folder + '/recordings.json').json()) as {
  source: string
  target: string
  aspect: number
  far: number
  detail: number
  lines: Line[]
}
assert.equal(
  target,
  createHash('sha256').update(new Uint8Array(bytes)).digest('hex'),
  'Run lines.ts with this build first',
)
assert.equal(lines.length, 11)
const game = await load(bytes)
const fields = Object.entries(M).sort((a, b) => a[1] - b[1])
assert.deepEqual(
  fields.map(([, i]) => i),
  Array.from({ length: MOTION }, (_, i) => i),
)
const header = [
  'frame',
  'time',
  'dt',
  'steer',
  'hold',
  'flags',
  ...fields.map(([name]) => name),
  'ax',
  'ay',
  'az',
  'yaw',
  'radius',
  'mode',
  'how',
  'flock',
  'score',
]
// Rounding one height sample at 2 km costs up to 0.002 J/kg. Allow ten
// times that for both endpoints and the running single precision sums.
function account(p: Float32Array) {
  return (
    p[M.kinetic] +
    p[M.potential] +
    p[M.stored] +
    p[M.wind] +
    p[M.snow] +
    p[M.damper] +
    p[M.brake] +
    p[M.impact] +
    p[M.brush] -
    p[M.work]
  )
}
const names = new Set<string>()
const totals = []
for (const line of lines) {
  const { name, mode, seed, controls, marks } = line
  assert(/^[a-z]+$/.test(name) && !names.has(name))
  names.add(name)
  const data = Buffer.from(controls, 'base64')
  assert(data.length > 0 && data.length % MOVE === 0)
  for (const t of Object.values(marks)) assert(Number.isInteger(t) && t >= 0 && t * MOVE < data.length)
  for (const training of [false, true]) {
    const path = folder + (training ? '/practice' : '/standard')
    mkdirSync(path, { recursive: true })
    start(game, seed, mode + (training ? TRAINING : 0))
    let time = 0,
      last: Float32Array | undefined
    const rows = [header.join(',')]
    let supported = 0,
      negative = 0,
      min = 0,
      max = 0,
      peak = 0,
      maxSlip = 0,
      patchError = 0,
      momentError = 0,
      light = 0,
      largestChange = 0,
      errorAt = 0,
      balance = 0,
      valid = 0
    for (let i = 0; i < data.length; i += MOVE) {
      const dt = data.readUInt16LE(i) / TICK,
        steer = data.readInt8(i + 2) / LOCK,
        hold = data[i + 3] & 3,
        flags = data[i + 3] >> 2
      game.build(3)
      game.build(3)
      game.frame(dt, steer, hold, flags, aspect, far, detail)
      const p = game.motion().slice()
      const h = game.hud
      time += dt
      const dv = (k: number) => (last ? (p[k] - last[k]) / dt : 0)
      const yaw = last
        ? Math.atan2(last[M.vx] * p[M.vz] - last[M.vz] * p[M.vx], last[M.vx] * p[M.vx] + last[M.vz] * p[M.vz]) / dt
        : 0
      const radius = Math.abs(yaw) > 1e-4 ? h.speed / yaw : null
      const row = [
        i / MOVE,
        time,
        dt,
        steer,
        hold,
        flags,
        ...p,
        dv(M.vx),
        dv(M.vy),
        dv(M.vz),
        yaw,
        radius,
        h.mode,
        h.how,
        h.flock,
        h.score,
      ]
      assert(
        row.every((x) => x === null || Number.isFinite(x)),
        name + ' non-finite at ' + i / MOVE,
      )
      rows.push(row.map((x) => (x === null ? '' : +x.toPrecision(9))).join(','))
      const [a, b, c, d] = [p[M.load_nose], p[M.load_front], p[M.load_rear], p[M.load_tail]]
      const n = p[M.normal]
      assert(Math.min(a, b, c, d, p[M.boot_front], p[M.boot_rear]) >= 0, 'Negative pressure')
      if (h.air || h.grind || h.tumble > 0) assert.equal(n, 0, 'Snow held an airborne board')
      else if (n === 0) light++
      patchError = Math.max(patchError, Math.abs(n - a - b - c - d), Math.abs(n - p[M.boot_front] - p[M.boot_rear]))
      const moment = 0.555 * (a - d) + 0.26 * (b - c)
      momentError = Math.max(
        momentError,
        Math.abs(moment - n * p[M.centre]),
        Math.abs(moment - 0.26 * (p[M.boot_front] - p[M.boot_rear])),
      )
      if (!h.air && !h.grind && !h.tumble) {
        supported++
        if (p[M.push] < 0) negative++
        min = Math.min(min, p[M.push])
        max = Math.max(max, p[M.push])
        maxSlip = Math.max(maxSlip, Math.abs(p[M.slip]))
      }
      if (training && h.tumble <= 0 && !h.grind) {
        assert(p[M.terrain] - p[M.y] < 0.8, name + ' reached the old hard stop at ' + i / MOVE)
      }
      if (training && last && !h.grind && h.tumble <= 0 && !last[M.grind] && last[M.tumble] <= 0) {
        const error = account(p) - account(last)
        if (Math.abs(error) > largestChange) {
          largestChange = Math.abs(error)
          errorAt = i / MOVE
        }
        balance += error
        valid++
      }
      peak = Math.max(peak, p[M.speed])
      last = p
    }
    writeFileSync(path + '/' + name + '.csv', rows.join('\n') + '\n')
    assert(
      patchError < 0.001 && momentError < 0.001,
      'Unbalanced support on ' + name + ' ' + patchError + ' ' + momentError,
    )
    if (training) {
      assert(largestChange < 0.02, name + ' unaccounted work at ' + errorAt + ' of ' + largestChange + ' J/kg')
      assert(negative === 0, name + ' negative support')
    }
    totals.push({
      name,
      training,
      seed,
      mode,
      frames: rows.length - 1,
      marks,
      supported,
      negative,
      min,
      max,
      peak,
      maxSlip,
      patchError,
      momentError,
      light,
      largestChange,
      errorAt,
      balance,
      valid,
    })
  }
}
writeFileSync(folder + '/forces.json', JSON.stringify({ source, target, totals }, null, 2) + '\n')
for (const training of [false, true]) {
  const set = totals.filter((t) => t.training === training)
  console.log(
    training ? 'practice' : 'standard',
    set.reduce((s, t) => s + t.frames, 0),
    'frames, negative push on',
    set.reduce((s, t) => s + t.negative, 0),
    'samples, range',
    Math.min(...set.map((t) => t.min)).toFixed(3),
    Math.max(...set.map((t) => t.max)).toFixed(3),
    'm/s²',
  )
}
