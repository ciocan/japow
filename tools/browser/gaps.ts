// Run after waves.ts. Look through the actual view matrix, over the same
// half metre rows sent to WebGL. Check both choices before the rider commits.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  D,
  U,
  M,
  INST,
  STRIPS,
  STRIP_FLOATS,
  COLS,
  MOVE,
  TICK,
  LOCK,
  RUN,
  RIDING,
  TRAINING,
} from '../../src/engine/module'
import { loadGame, quantile } from '../../tests/ride'

type Ride = {
  label: string
  seed: number
  mode: number
  style: string
  frames: number
  metres: number
  checks: { chunk: number }[]
}
const root = Bun.argv[2] ?? 'tools/shots'
const folder = root + '/waves',
  out = root + '/gaps'
const { rides } = (await Bun.file(folder + '/rides.json').json()) as { rides: Ride[] }
const paths = rides.filter(
  (r) => (r.mode === (RIDING | RUN) || r.mode === (RIDING | RUN | TRAINING)) && r.style !== 'erratic',
)
assert.equal(paths.length, 36)
mkdirSync(out, { recursive: true })
const g = await loadGame()
g.motion()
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

// Distance to the nearest trunk, torii post or crossbeam. Use the same
// scales as the models in flora.blood, including the inward lean.
function clearance() {
  const eye = U.eye
  let index = 0,
    space = 100,
    kind = -1
  for (let bin = 0; bin < 12; bin++) {
    const k = Math.floor(bin / 3)
    const end = index + g.draws[D.counts + bin]
    if (k === 2) {
      index = end
      continue
    }
    for (; index < end; index++) {
      const off = index * INST,
        dz = u[eye + 2] - g.inst[off + 2]
      if (Math.abs(dz) > 2) continue
      const scale = g.inst[off + 3],
        y = (u[eye + 1] - g.inst[off + 1]) / scale
      if (y < -0.6 || y > (k === 3 ? 5.7 : 8)) continue
      const x = Math.abs(u[eye] - g.inst[off]) / scale
      let d = Math.hypot(x * scale, dz) - (k === 1 ? 0.17 : 0.28) * scale
      if (k === 3) {
        const post = 2.6 * (1 + (0.03 * (4.95 - y)) / 5.55)
        d = Math.hypot((x - post) * scale, dz) - (y < 0.7 ? 0.35 : 0.21) * scale
        if (x <= 3.15) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(y - 3.95) - 0.15) * scale, dz) - 0.085 * scale)
        if (x <= 3.75) d = Math.min(d, Math.hypot((y - 5.06 - 0.024 * x * x) * scale, dz) - 0.3 * scale)
      }
      if (d < space) {
        space = d
        kind = k
      }
    }
  }
  return { space, kind }
}

// From the start of the chunk to the first gap, turn marker or lip.
// For a bend measure at the gate where the paths diverge most.
const contact = [24, 45, 41, 20, 27.7, 32, 27, 29.7]
// At most 60 cm per frame. Bracket 42 m from both sides.
const sites = [60, 54, 48, 46, 44, 42.6, 42, 38]
const problems = new Set<string>()
for (const [width, hp] of [
  [390, 844],
  [844, 390],
  [390, 699],
  [844, 280],
  [1440, 900],
]) {
  const size = width + 'x' + hp
  const rows = ['label,k,kind,step,aim,distance,risky,x,y,s,px,py,hidden,clear']
  const near = ['label,step,kind,gap']
  const counts = sites.map(() => ({ outside: 0, behind: 0, total: 0 }))
  let worst = 0,
    peak = 0,
    turn = 0
  const accelerations: number[] = []
  for (const path of paths) {
    const { label, seed, mode, checks } = path
    const data = await Bun.file(folder + '/' + label + '.bin').bytes()
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength)
    assert.equal(path.frames * MOVE, data.byteLength)
    slots.fill(-1)
    g.start(seed, mode)
    for (let j = 0; save(g.build(64)) !== -2; j++) if (j > 5000) throw Error('No start')
    const events = []
    // The opening has already begun. Stop after the twelfth wave.
    for (let k = 1; k < Math.min(48, checks.length); k++) {
      const { chunk: kind } = checks[k]
      const s = 60 * (k + 1) + contact[kind]
      for (const aim of sites) events.push({ k, kind, s, aim })
    }
    events.sort((a, b) => a.s - a.aim - (b.s - b.aim))
    let ox = 0,
      oy = 0,
      oz = 0,
      vx = 0,
      vy = 0,
      vz = 0,
      fx = 0,
      fy = 0,
      fz = 0
    for (let i = 0; i < path.frames; i++) {
      const j = i * MOVE
      save(g.prepare())
      g.frame(
        dv.getUint16(j, true) / TICK,
        dv.getInt8(j + 2) / LOCK,
        data[j + 3] & 3,
        data[j + 3] >> 2,
        width / hp,
        330,
        1,
      )
      const h = g.hud
      // A change of local origin is not a camera cut. Keep positions
      // in world coordinates and use the exact clock on the recording.
      const ex = u[U.org] + u[U.eye],
        ey = u[U.org + 1] + u[U.eye + 1],
        ez = u[U.org + 2] + u[U.eye + 2]
      const ax = u[U.view + 3],
        ay = u[U.view + 7],
        az = u[U.view + 11],
        hz = TICK / dv.getUint16(j, true)
      const dx = (ex - ox) * hz,
        dy = (ey - oy) * hz,
        dz = (ez - oz) * hz
      if (i > 1) {
        const a = Math.hypot(dx - vx, dy - vy, dz - vz) * hz
        accelerations.push(a)
        peak = Math.max(peak, a)
        turn = Math.max(turn, (2 * Math.asin(0.5 * Math.hypot(ax - fx, ay - fy, az - fz)) * hz * 180) / Math.PI)
      }
      ox = ex
      oy = ey
      oz = ez
      vx = dx
      vy = dy
      vz = dz
      fx = ax
      fy = ay
      fz = az
      const { space, kind: prop } = clearance()
      if (space < 0.5) near.push([label, i, prop, space].join(','))
      if (space < 0) problems.add(size + ' lens inside prop ' + prop)
      while (events.length && h.metres + 60 >= events[0].s - events[0].aim - 0.01) {
        const { k, kind, s, aim } = events.shift()!
        const m = g.motion(),
          dist = s + m[M.z]
        assert(Math.abs(dist - aim) < 0.6)
        const stats = counts[sites.indexOf(aim)]
        for (const risk of [false, true]) {
          const target = m[M.x] + dist * Math.tan(g.aim(dist, risk) + h.dir)
          const { x, y, px, py, hidden, inside, clear } = sight(target, s)
          stats.total++
          if (!inside) stats.outside++
          if (hidden > 0.9) stats.behind++
          if (aim <= 42.6) {
            worst = Math.max(worst, hidden)
            if (!clear) problems.add(size + ' line hidden at ' + aim)
          }
          rows.push([label, k, kind, i, aim, dist, +risk, x, y, s, px, py, hidden, +clear].join(','))
        }
      }
    }
    assert.equal(events.length, 0, label)
    assert(Math.abs(g.hud.metres - path.metres) < 0.1, label)
  }
  const p95 = quantile(accelerations, 0.95)
  console.log(
    size,
    'frames',
    accelerations.length,
    'p95',
    p95.toFixed(2),
    'peak',
    peak.toFixed(2),
    'turn',
    turn.toFixed(2),
  )
  if (!(peak <= 150 && turn <= 135 && p95 <= 32)) problems.add(size + ' abrupt camera')
  writeFileSync(out + '/' + size + '.csv', rows.join('\n') + '\n')
  writeFileSync(out + '/near-' + size + '.csv', near.join('\n') + '\n')
  for (const [i, t] of counts.entries()) {
    console.log(size, sites[i], t.total, 'outside', t.outside, 'behind', t.behind)
    assert(t.total >= 2700)
  }
  console.log(size, 'crest', worst.toFixed(3), 'near', near.length - 1)
}
assert.deepEqual([...problems], [])
