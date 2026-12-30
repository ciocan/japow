// Run after lines.ts and joints.ts. Follow the real lens through turns,
// landings and recoveries with the original input times at each size.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { U, MOVE, LOCK, TICK, TRAINING } from '../../src/engine/module'
import { loadGame, start, quantile } from '../../tests/ride'

type Line = { name: string; mode: number; seed: number }
type Path = Line & { moves: number[][] }
const folder = Bun.argv[2] ?? 'tools/shots'
const { hz, captures } = (await Bun.file(folder + '/joints/poses.json').json()) as { hz: number; captures: Path[] }
const { lines } = (await Bun.file(folder + '/lines/recordings.json').json()) as {
  lines: (Line & { controls: string })[]
}
assert.equal(hz, 120)
assert(captures.length >= 44)
assert.equal(lines.length, 11)
const paths = [...captures]
for (const { name, seed, controls, mode } of lines) {
  const data = Buffer.from(controls, 'base64'),
    moves: number[][] = []
  for (let i = 0; i < data.length; i += MOVE)
    moves.push([data.readInt8(i + 2) / LOCK, data[i + 3] & 3, data[i + 3] >> 2, data.readUInt16LE(i) / TICK])
  paths.push(
    { name: 'original-' + name, seed, moves, mode },
    { name: 'practice-' + name, seed, moves, mode: mode | TRAINING },
  )
}
const g = await loadGame()
const v = U.view,
  u = g.uni
const sub = (a: number[], b: number[], t = 1) => a.map((x, j) => (x - b[j]) / t)
const norm = (a: number[]) => Math.hypot(...a)
const degrees = 180 / Math.PI
const out = folder + '/chase'
mkdirSync(out, { recursive: true })
const problems = new Set<string>()
function point(bone: number, x: number, y: number, z: number) {
  const [a, b, c] = [0, 4, 8].map((row) => {
    const j = U.rider + bone * 12 + row
    return u[j] * x + u[j + 1] * y + u[j + 2] * z + u[j + 3]
  })
  const axis = (j: number) => u[v + j] * a + u[v + j + 4] * b + u[v + j + 8] * c + u[v + j + 12]
  const depth = axis(3)
  assert(depth > 0, 'camera inside the rider')
  return [axis(0) / depth, axis(1) / depth]
}

const sizes = [
  [390, 844],
  [844, 390],
  [390, 699],
  [844, 280],
  [1440, 900],
]
for (const [width, height] of sizes) {
  const label = width + 'x' + height
  const series: Record<string, number[]> = { acceleration: [], turn: [], roll: [], head: [], feet: [], tips: [] }
  const peak: Record<string, { value: number; name: string; i: number }> = {}
  const rows = [
    'name,frame,dt,mode,air,tumble,grind,eyeX,eyeY,eyeZ,forwardX,forwardY,forwardZ,acceleration,turn,roll,headX,headY,feetX,feetY,noseX,noseY,tailX,tailY',
  ]
  for (const { name, moves, mode, seed } of paths) {
    start(g, seed, mode)
    let lastF: number[] | undefined,
      lastEye: number[] | undefined,
      lastV: number[] | undefined,
      lastDt = 0
    for (const [i, [push, hold, mask, dt = 1 / hz]] of moves.entries()) {
      g.prepare()
      g.frame(dt, push, hold, mask, width / height, 330, 1)
      const f = [u[v + 3], u[v + 7], u[v + 11]]
      const roll =
        Math.atan2(-u[v + 4] / norm([u[v], u[v + 4], u[v + 8]]), u[v + 5] / norm([u[v + 1], u[v + 5], u[v + 9]])) *
        degrees
      const turn = lastF ? (2 * Math.asin(Math.min(1, norm(sub(f, lastF)) * 0.5)) * degrees) / dt : 0
      // Add the origin first. The shader works in local coordinates.
      const eye = [0, 1, 2].map((j) => u[U.org + j] + u[U.eye + j])
      const velocity = lastEye ? sub(eye, lastEye, dt) : undefined
      const acceleration = lastV && velocity ? norm(sub(velocity, lastV, 0.5 * (dt + lastDt))) : 0
      lastF = f
      lastEye = eye
      lastV = velocity
      lastDt = dt
      const head = point(2, 0, 1.55, -0.01),
        feet = point(16, 0, 0, 0)
      const nose = point(17, 0.78, 0.05, 0),
        tail = point(18, -0.78, 0.05, 0)
      const h = g.hud
      rows.push(
        [
          name,
          i,
          dt,
          h.mode,
          h.air,
          h.tumble,
          h.grind,
          ...eye,
          ...f,
          acceleration,
          turn,
          roll,
          ...head,
          ...feet,
          ...nose,
          ...tail,
        ].join(','),
      )
      const sample = (key: string, ...values: number[]) => {
        const value = Math.max(...values.map(Math.abs))
        assert(Number.isFinite(value))
        if (!peak[key] || value > peak[key].value) peak[key] = { value, name, i }
        series[key].push(value)
      }
      sample('acceleration', acceleration)
      sample('turn', turn)
      sample('roll', roll)
      sample('head', ...head)
      sample('feet', ...feet)
      sample('tips', ...nose, ...tail)
    }
  }
  writeFileSync(out + '/' + label + '.csv', rows.join('\n') + '\n')
  console.log(label, rows.length - 1)
  const thresholds: Record<string, number> = {
    acceleration: 150,
    turn: 135,
    roll: 8.5,
    head: 0.94,
    feet: 0.94,
    tips: 0.98,
  }
  for (const [k, a] of Object.entries(series)) {
    const top = peak[k]
    const p95 = quantile(a, 0.95),
      p99 = quantile(a, 0.99)
    console.log(k, p95.toFixed(3), p99.toFixed(3), top.value.toFixed(3), top.name, top.i)
    if (top.value > thresholds[k] || (k === 'acceleration' && p95 > 32)) problems.add(label + ' ' + k)
  }
}
assert.deepEqual([...problems], [])
