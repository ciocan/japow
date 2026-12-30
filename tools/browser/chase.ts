// Run after lines.ts and joints.ts. Follow the real lens through turns,
// landings and recoveries with the original input times at each size.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { D, U, MOVE, LOCK, TICK, TRAINING } from '../../src/engine/module'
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
function project(x: number, y: number, z: number) {
  const axis = (j: number) => u[U.view + j] * x + u[U.view + j + 4] * y + u[U.view + j + 8] * z + u[U.view + j + 12]
  const depth = axis(3)
  return [axis(0) / depth, axis(1) / depth, depth]
}
function point(bone: number, x: number, y: number, z: number) {
  const [a, b, c] = [0, 4, 8].map((row) => {
    const j = U.rider + bone * 12 + row
    return u[j] * x + u[j + 1] * y + u[j + 2] * z + u[j + 3]
  })
  const spot = project(a, b, c)
  assert(spot[2] > 0, 'camera inside the rider')
  return spot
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
  const aspect = width / height
  const hits = ['name,frame,seed,waiting,x,y,depth,scale,head,chest,board,screen']
  let seen = 0,
    total = 0,
    fastest = 0,
    change = 0
  const failed = [0, 0, 0, 0]
  const series: Record<string, number[]> = { acceleration: [], turn: [], roll: [], head: [], feet: [], tips: [] }
  const peak: Record<string, { value: number; name: string; i: number }> = {}
  const rows = [
    'name,frame,dt,mode,air,tumble,grind,eyeX,eyeY,eyeZ,forwardX,forwardY,forwardZ,acceleration,turn,roll,headX,headY,feetX,feetY,noseX,noseY,tailX,tailY',
  ]
  for (const { name, moves, mode, seed } of paths) {
    start(g, seed, mode)
    const flight = new Map<number, { i: number; p: number[]; velocity?: number[] }>()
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
      // In the rider's plane, leave room for the helmet, the jacket
      // and the ends of the deck. A waiting bird still marks a line.
      const tall = u[U.basis + 3],
        chest = point(1, 0, 1.1, 0)
      let bin = 0
      for (let j = 0; j < 21; j++) bin += g.draws[D.counts + j]
      for (let j = bin; j < bin + g.draws[D.counts + 21]; j++) {
        const k = j * 8
        const scale = g.inst[k + 3],
          waiting = g.inst[k + 5] > 0.1
        const [x, y, z] = project(g.inst[k], g.inst[k + 1], g.inst[k + 2])
        if (z <= 0.1 || scale <= 0.001) continue
        const spread = (0.24 * scale) / (z * tall)
        if (Math.abs(x) > 1 + spread / aspect || Math.abs(y) > 1 + spread) continue
        // Positions may cross a strip boundary in flight. Compare them
        // in world space, including the step where a bird joins or leaves.
        const id = g.inst[k + 7],
          last = flight.get(id)
        const p = [0, 1, 2].map((j) => u[U.org + j] + g.inst[k + j])
        const velocity = last && last.i === i - 1 ? sub(p, last.p, dt) : undefined
        if (velocity) {
          fastest = Math.max(fastest, norm(velocity))
          if (last?.velocity) change = Math.max(change, norm(sub(velocity, last.velocity, dt)))
        }
        flight.set(id, { i, p, velocity })
        total++
        const distance = ([p, q, w]: number[]) => (Math.hypot((x - p) * aspect, y - q) - spread) * tall * w
        const gap = [
          distance(head) - 0.16,
          distance(chest) - 0.23,
          Math.min(distance(feet) - 0.14, distance(nose) - 0.09, distance(tail) - 0.09),
        ]
        if (!waiting) seen++
        const hit = [...gap.map((d) => !waiting && d < 0), spread > 0.18]
        if (hit.some(Boolean)) {
          hit.forEach((bad, l) => {
            if (bad) failed[l]++
          })
          hits.push([name, i, g.inst[k + 7], +waiting, x, y, z, scale, ...gap, spread].join(','))
        }
      }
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
          ...head.slice(0, 2),
          ...feet.slice(0, 2),
          ...nose.slice(0, 2),
          ...tail.slice(0, 2),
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
      sample('head', ...head.slice(0, 2))
      sample('feet', ...feet.slice(0, 2))
      sample('tips', ...nose.slice(0, 2), ...tail.slice(0, 2))
    }
  }
  writeFileSync(out + '/flock-' + label + '.csv', hits.join('\n') + '\n')
  console.log(label, 'views', total, 'moving', seen, 'near', ...failed)
  console.log('flight', fastest.toFixed(2), change.toFixed(2))
  if (!(fastest < 40 && change < 800)) problems.add(label + ' bird jump')
  if (seen < 150000 || failed.some(Boolean)) problems.add(label + ' birds')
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
