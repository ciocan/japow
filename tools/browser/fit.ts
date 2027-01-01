// Check the full skin before and after the 80-byte trip. Run after tools/browser/lines.ts.
import assert from 'node:assert/strict'
import { JUMP, LOCK, MOVE, PRACTICE, RIDER_FLOATS, RUN, SPIN_LEFT, TICK, U, type Game } from '../../src/engine/module'
import { BONES, PARTS, mix, pack, real, stand, unpack } from '../../src/engine/pose'
import { simplify } from '../../src/engine/simple'
import { mountain, rusutsu, toward, type Mountain } from '../../tests/hill'
import { loadGame, start } from '../../tests/ride'

const game = await loadGame()
const source = game.body(0)
const size = RIDER_FLOATS
type Model = { v: Float32Array; ix: Uint16Array }
function measure(model: Model) {
  const { v, ix } = model
  const rest = new Float32Array(ix.length)
  const posed = new Float32Array((v.length / size) * 3)
  const saved = posed.slice()
  const extended = new Float32Array(6),
    exact = new Float32Array(6)
  const stats = { vertices: v.length / size, triangles: ix.length / 3, drift: 0 }
  const dist = (a: Float32Array, i: number, b: Float32Array, j: number) => {
    const x = a[i] - b[j],
      y = a[i + 1] - b[j + 1],
      z = a[i + 2] - b[j + 2]
    return Math.sqrt(x * x + y * y + z * z)
  }
  // Check all three edges. An open seam can be on the last one.
  for (let i = 0; i < ix.length; i++) {
    const a = ix[i] * size,
      b = ix[i % 3 === 2 ? i - 2 : i + 1] * size
    assert.equal(v[a + 6], v[b + 6])
    rest[i] = dist(v, a, v, b)
  }
  function apply(b: Float32Array, which: 'local' | 'read' | 'between') {
    for (let i = 0, j = 0; i < v.length; i += size, j += 3) {
      const x = v[i],
        y = v[i + 1],
        z = v[i + 2]
      const a = v[i + 10] * 12,
        d = v[i + 11] * 12,
        e = v[i + 12] * 12
      const u = v[i + 13],
        w = v[i + 14],
        r = 1 - u - w
      for (let k = 0; k < 3; k++) {
        const f = a + k * 4,
          h = d + k * 4,
          l = e + k * 4
        posed[j + k] =
          u * (x * b[f] + y * b[f + 1] + z * b[f + 2] + b[f + 3]) +
          w * (x * b[h] + y * b[h + 1] + z * b[h + 2] + b[h + 3]) +
          r * (x * b[l] + y * b[l + 1] + z * b[l + 2] + b[l + 3])
      }
      if (which === 'read') stats.drift = Math.max(stats.drift, dist(posed, j, saved, j))
    }
    if (which === 'local') saved.set(posed)
    for (let i = 0; i < ix.length; i++) {
      const a = ix[i],
        d = ix[i % 3 === 2 ? i - 2 : i + 1]
      const part = v[a * size + 6]
      const excess = dist(posed, a * 3, posed, d * 3) - rest[i]
      extended[part] = Math.max(extended[part], excess)
      if (which !== 'between') exact[part] = Math.max(exact[part], excess)
    }
  }
  return { posed, apply, report: () => ({ ...stats, extra: [...extended], exact: [...exact] }) }
}
const models = [measure(source), ...[0.02, 0.04, 0.06].map((cell) => measure(simplify(source.v, source.ix, cell)))]

// The jacket and pants are the first two pieces. Compare the centre of each
// merged group after the pose, rather than only testing the edges beside it.
function surface(cell: number) {
  const keys = new Map<string, number>(),
    rows: number[] = [],
    counts: number[] = []
  const v = source.v
  for (let i = 0; i < v.length && v[i + 6] < 2; i += size) {
    const a = v[i + 13],
      b = v[i + 14],
      c = 1 - a - b
    const bone = v[i + 10 + (a >= b && a >= c ? 0 : b >= c ? 1 : 2)]
    const key = [v[i + 6], v[i + 9], bone, ...[0, 1, 2].map((j) => Math.floor(v[i + j] / cell + 0.5))].join(',')
    const index = keys.get(key) ?? keys.size
    keys.set(key, index)
    rows.push(3 * index)
    counts[index] = (counts[index] ?? 0) + 1
  }
  const offsets = Int32Array.from(rows),
    n = Int32Array.from(counts)
  const sums = new Float64Array(n.length * 3)
  let worst = 0,
    energy = 0,
    samples = 0
  function match(full: Float32Array, merged: Float32Array) {
    sums.fill(0)
    for (let i = 0; i < offsets.length; i++) {
      const j = offsets[i]
      sums[j] += full[i * 3]
      sums[j + 1] += full[i * 3 + 1]
      sums[j + 2] += full[i * 3 + 2]
    }
    for (let i = 0; i < n.length; i++) {
      const j = 3 * i
      const x = sums[j] / n[i] - merged[j],
        y = sums[j + 1] / n[i] - merged[j + 1],
        z = sums[j + 2] / n[i] - merged[j + 2]
      const e = x * x + y * y + z * z
      worst = Math.max(worst, e)
      energy += e
      samples++
    }
  }
  return {
    match,
    read: () => ({ cell, groups: n.length, samples, max: Math.sqrt(worst), rms: Math.sqrt(energy / samples) }),
  }
}
const centres = [0.02, 0.04, 0.06].map(surface)

// Two adjacent bones must still put their common joint in the same place.
const joints: [number, number, number, number, number, number?, number?][] = [[1, 2, 0, 1.44, -0.01]]
for (const i of [0, 1]) {
  const s = i === 0 ? 1 : -1
  joints.push(
    [20 + i, 3 + 2 * i, 0.185 * s, 1.338, 0],
    [3 + 2 * i, 4 + 2 * i, 0.401 * s, 1.131, 0.015],
    [4 + 2 * i, 14 + i, 0.532 * s, 0.974, 0.178],
    [0, 7 + 2 * i, 0.09 * s, 0.843, 0],
    [7 + 2 * i, 8 + 2 * i, 0.2419 * s, 0.4842, 0.1571],
    [8 + 2 * i, 11 + i, 0.26 * s, 0.133, -0.02, 0.26 * s - 0.02 * Math.sin(0.26 * s), -0.02 * Math.cos(0.26 * s)],
  )
}
let gap = 0,
  rotation = 0
const jointsGaps: Record<string, [number, string]> = {}
let title = ''
function body(b: Float32Array, which: 'local' | 'read' | 'between') {
  for (let j = 0; j < BONES; j += 12) {
    const det =
      b[j] * (b[j + 5] * b[j + 10] - b[j + 6] * b[j + 9]) +
      b[j + 1] * (b[j + 6] * b[j + 8] - b[j + 4] * b[j + 10]) +
      b[j + 2] * (b[j + 4] * b[j + 9] - b[j + 5] * b[j + 8])
    rotation = Math.max(rotation, Math.abs(1 - det))
  }
  for (const [a, d, x, y, z, X = x, Z = z] of joints) {
    const delta = (i: number) => {
      const u = a * 12 + i,
        w = d * 12 + i
      return x * b[u] - X * b[w] + y * (b[u + 1] - b[w + 1]) + z * b[u + 2] - Z * b[w + 2] + b[u + 3] - b[w + 3]
    }
    const span = Math.hypot(delta(0), delta(4), delta(8)),
      key = which + ' ' + a + '-' + d
    if (span > (jointsGaps[key]?.[0] ?? 0)) jointsGaps[key] = [span, title]
    gap = Math.max(gap, span)
    if (which === 'between') gaps.set(interval, Math.max(span, gaps.get(interval) ?? 0))
  }
  // Check every joint at 120 Hz, and the complete skin at each midpoint and endpoint.
  if (which !== 'between' || sub === interval) {
    for (const m of models) m.apply(b, which)
    for (const [i, group] of centres.entries()) group.match(models[0].posed, models[i + 1].posed)
  }
}

const seen: Record<string, number> = {}
const intervals = [6, 18, 30]
const gaps = new Map<number, number>()
let interval = 0,
  sub = 0
const angular: Record<string, [number, string]> = {}
let steps = 0
// These recordings run at 60 Hz. The live rates in the protocol are 10, 3.33 and 2 Hz.
const windows = new Map<number, number>()
function checkLine(name: string) {
  const poses = new Map<number, Float32Array>()
  seen[name] = 0
  return (g: Game, frame: number) => {
    title = name + '/' + frame
    const b = g.uni.slice(U.rider, U.rider + BONES)
    const bytes = pack(b)
    assert.equal(bytes.length, 80)
    const pose = unpack(bytes, new Float32Array(PARTS)),
      copy = new Float32Array(BONES)
    assert(real(pose))
    for (interval of intervals) {
      const last = poses.get(frame - interval)
      if (!last) continue
      title = name + '/' + frame + '-' + interval
      windows.set(interval, (windows.get(interval) ?? 0) + 1)
      const half = new Float32Array(PARTS)
      const prior = last.slice()
      for (sub = 1; sub <= interval * 2; sub++) {
        mix(last, pose, sub / (2 * interval), half)
        stand(half, 0, 0, 0, copy)
        body(copy, 'between')
        for (let i = 3; i < 75; i += 4) {
          const q =
            half[i] * prior[i] + half[i + 1] * prior[i + 1] + half[i + 2] * prior[i + 2] + half[i + 3] * prior[i + 3]
          const radians = 2 * Math.acos(Math.min(1, Math.abs(q)))
          const bone = (i - 3) / 4
          const key = interval + ' ' + (bone === 10 || bone === 11 || bone > 15 ? 'leg' : 'body')
          if (radians > (angular[key]?.[0] ?? 0)) angular[key] = [radians, title + '/' + sub + ' joint ' + bone]
        }
        prior.set(half)
        steps++
      }
    }
    title = name + '/' + frame
    stand(pose, b[195], b[199], b[203], copy)
    body(b, 'local')
    body(copy, 'read')
    poses.set(frame, pose)
    seen[name]++
  }
}

type Line = { name: string; mode: number; seed: number; marks: Record<string, number>; controls: string }
const folder = Bun.argv[2] ?? 'tools/shots/lines'
const { lines } = (await Bun.file(folder + '/recordings.json').json()) as { lines: Line[] }
for (const { name, mode, seed, marks, controls } of lines) {
  start(game, seed, mode)
  const moves = Buffer.from(controls, 'base64')
  const at = Object.values(marks)
  const run = checkLine(name)
  for (let i = 0; i < moves.length; i += MOVE) {
    game.build(3)
    game.build(3)
    game.frame(
      moves.readUInt16LE(i) / TICK,
      moves.readInt8(i + 2) / LOCK,
      moves[i + 3] & 3,
      moves[i + 3] >> 2,
      1.6,
      330,
      1,
    )
    const frame = i / MOVE
    if (at.some((t) => frame >= t - 6 && frame <= t + 30 && (frame - t) % 3 === 0)) run(game, frame)
  }
  assert(seen[name] > 0)
}
const otherFoot = checkLine('switch')
start(game, 4242, RUN + PRACTICE)
let turned = false
for (let i = 0; i < 240; i++) {
  const spin = !turned && game.hud.air > 0.03
  if (spin) turned = true
  game.build(3)
  game.build(3)
  game.frame(1 / 60, i < 110 ? 0 : -0.86, 0, i === 30 ? JUMP : spin ? SPIN_LEFT : 0, 1.6, 330, 1)
  if (i % 3 === 0) otherFoot(game, i)
}
assert(turned)
function chair(m: Mountain, name: string) {
  assert(m.made)
  const { resort, ride, go, put } = m
  const { line, gauge } = resort.lifts[0]
  const way = Math.atan2(line[line.length - 3] - line[0], line[2] - line[line.length - 1])
  const beside = (d: number) =>
    [
      line[0] + Math.sin(way) * d + (Math.cos(way) * gauge) / 2,
      line[2] - Math.cos(way) * d + (Math.sin(way) * gauge) / 2,
    ] as const
  put(...beside(-2), way)
  const read = checkLine(name)
  let on = 0
  for (let i = 0; i < 1800 && on < 45; i++) {
    go(1 / 60, toward(...beside(24)))
    if (ride.hud.chair >= 0 && on++ % 3 === 0) read(ride, on)
  }
  assert(seen[name] > 10)
}
chair(rusutsu, 'rusutsu')
chair(await mountain('hirafu'), 'hirafu')
const detail = models.map((m) => m.report())
console.log(
  JSON.stringify(
    {
      gap,
      intervals: Object.fromEntries(gaps),
      rotation,
      steps,
      windows: Object.fromEntries(windows),
      angular,
      seen,
      detail,
      centres: centres.map((c) => c.read()),
      jointsGaps,
    },
    null,
    2,
  ),
)

assert.equal(lines.length, 11)
for (const ticks of intervals) {
  assert((windows.get(ticks) ?? 0) > 0, 'No snapshots at ' + ticks + ' ticks')
  // An arm can turn at both the shoulder and the elbow. Allow two of the
  // 17 rad/s turns in steady.blood in one 120 Hz sample on these lines.
  for (const part of ['body', 'leg']) {
    const [angle, at] = angular[ticks + ' ' + part]
    assert(angle <= (2 * 17) / 120, part + ' snapped on ' + at)
  }
}
assert(rotation < 0.0001, 'A bone turned inside out')
for (const d of detail) assert(d.drift < 0.006, 'A vertex moved more than 6 mm on the trip')
// The jacket shares its top with an arm that can swing above the head. Allow four
// of the 15.5 mm cells there, three at the seat. A hard switch can pull a whole hip width.
assert(detail[0].exact[0] < 4 * 0.0155, 'Jacket stretched across joints')
assert(detail[0].exact[1] < 3 * 0.0155, 'Pants split across the seat')
assert(gap < 0.006, 'An ankle or another joint separated between updates')
// Keep the error from changing how the cell bends within half the rounding
// distance (half a cell). A wrong set of bones can move it by two whole cells.
for (const group of centres) {
  const { cell, samples, max } = group.read()
  assert(samples > 0 && max < cell / 4, 'The smaller model moved off its sleeve or pants at ' + cell + ' m')
}
