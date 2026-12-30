// Is the rider touching the snow? Skins the rider and samples the snow exactly as the shaders do, then
// measures the gap between them through hard carves on the piste, in centimetres: a tenth of the time, the
// median, nine tenths of the time.

import { expect, setDefaultTimeout, test } from 'bun:test'
import {
  JUMP,
  M,
  PRACTICE,
  RUN,
  RIDING,
  SPIN_LEFT,
  TRAINING,
  OVER,
  RIDER_BONES,
  RIDER_FLOATS,
  TRAIL_N,
  U,
} from '../src/engine/module'
import { turnMove } from './flat'
import { loadGame, quantile, seedOf, start } from './ride'

setDefaultTimeout(90_000)
const MOUNTAINS = 6
const g = await loadGame()
const skin = g.body(0)
const PARTS = [
  'pelvis',
  'chest',
  'head',
  'front arm',
  'front arm',
  'back arm',
  'back arm',
  'front thigh',
  'front shin',
  'back thigh',
  'back shin',
  'front boot',
  'back boot',
  'chest',
  'front hand',
  'back hand',
  'board',
  'board',
  'board',
  'pelvis',
  'chest',
  'chest',
]
/** Every fourth point of the rider is plenty: its place, its three bones, their weights and the part it belongs to. */
const POINTS = Array.from({ length: Math.floor(skin.verts / 4) }, (_, i) => {
  const o = i * 4 * RIDER_FLOATS,
    [wa, wb] = skin.v.subarray(o + 13, o + 15)
  const at = [...skin.v.subarray(o, o + 3)],
    bones = [...skin.v.subarray(o + 10, o + 13)],
    w = [wa, wb, 1 - wa - wb]
  return { at, bones, w, part: PARTS[bones[w.indexOf(Math.max(...w))]] }
})

/** Height of the drawn snow at a point: the lattice under the board plus the cut track. */
function snow(x: number, z: number, tracks: boolean) {
  const [, , rz] = g.uni.subarray(U.patch, U.patch + 3),
    P = g.patch
  const gy = Math.min(Math.max((rz - z) * 2, 0), 30.99),
    j = Math.floor(gy),
    fy = gy - j
  const at = (r: number, c: number, k: number) => P[(r * 32 + c) * 4 + k]
  const x0 = at(32 + j, 0, 2) * (1 - fy) + at(33 + j, 0, 2) * fy
  const gx = Math.min(Math.max((x - x0) * 2, 0), 30.99),
    i = Math.floor(gx),
    fx = gx - i
  const row = (r: number) => at(r, i, 0) * (1 - fx) + at(r, i + 1, 0) * fx
  let h = row(j) * (1 - fy) + row(j + 1) * fy
  if (tracks) {
    const u = (x * TRAIL_N) / 32 - 0.5,
      v = (z * TRAIL_N) / 32 - 0.5,
      a = Math.floor(u),
      b = Math.floor(v),
      p = u - a,
      q = v - b
    const t = (m: number, n: number) => g.trail[((n & (TRAIL_N - 1)) * TRAIL_N + (m & (TRAIL_N - 1))) * 2]
    h += (t(a, b) * (1 - p) + t(a + 1, b) * p) * (1 - q) + (t(a, b + 1) * (1 - p) + t(a + 1, b + 1) * p) * q
  }
  return h
}

/** The lowest gap to the snow for each part, in metres. Negative is below the surface. */
function gaps() {
  const B = g.uni.subarray(U.rider, U.rider + RIDER_BONES * 12),
    out: Record<string, number> = {}
  for (const { at, bones, w, part } of POINTS) {
    let x = 0,
      y = 0,
      z = 0
    for (let k = 0; k < 3; k++) {
      if (w[k] <= 0) continue
      const b = bones[k] * 12
      x += w[k] * (B[b] * at[0] + B[b + 1] * at[1] + B[b + 2] * at[2] + B[b + 3])
      y += w[k] * (B[b + 4] * at[0] + B[b + 5] * at[1] + B[b + 6] * at[2] + B[b + 7])
      z += w[k] * (B[b + 8] * at[0] + B[b + 9] * at[1] + B[b + 10] * at[2] + B[b + 11])
    }
    const d = y - snow(x, z, false)
    if (!(d > out[part])) out[part] = d
    if (part === 'board') {
      const end = at[0] > 0 ? 'nose' : 'tail'
      if (!(d > out[end])) out[end] = d
    }
  }
  return out
}

type Opening = 'plain' | 'flip' | 'switch'
type Pose = 'toe' | 'heel' | 'tall' | 'press'
type Gaps = Record<Pose, Record<string, number[]>>

const nothing = (): { seen: Gaps; count: Record<'on' | 'off' | 'hops', number> } => ({
  seen: { toe: {}, heel: {}, tall: {}, press: {} },
  count: { on: 0, off: 0, hops: 0 },
})

/** Carve down the piste after an opening move: none, a flip landed on the piste, or a butter round to switch. */
function carve(mountain: number, opening: Opening, { seen, count }: ReturnType<typeof nothing>) {
  start(g, seedOf(mountain))
  const note = (pose: Pose) => {
    for (const [part, d] of Object.entries(gaps())) (seen[pose][part] ??= []).push(d)
  }
  let from = 0,
    last = -1,
    air = false,
    ready = opening === 'plain',
    sent = false,
    clock = 0
  for (let t = 0; t < 60 * 170; t++) {
    let h = g.hud
    if (h.zone !== last) {
      last = h.zone
      from = h.metres
    }
    if (h.zone !== 6 && h.metres > 4500) break
    const into = h.metres - from,
      run = h.zone === 6 && into > 90 && into < 760
    let steer = g.guide(),
      hold = 1,
      flags = 0
    if (run && !ready) {
      steer = 0
      if (opening === 'flip') {
        if (h.air === 0) {
          if (sent) ready = true
          else flags = 1
        } else if (!sent && h.air > 0.06) {
          flags = 2
          sent = true
        }
      } else {
        hold = 2
        steer = 1
        if (Math.abs(h.twirl) > 2.9) {
          ready = true
          hold = 1
        }
      }
      clock = -0.8
    } else if (run) {
      clock += 1 / 60
      steer = clock < 0 ? 0 : Math.sin(clock * 2.1) > 0 ? 1 : -1
    }
    g.build(3)
    g.frame(1 / 60, steer, hold, flags, 0.46, 300, 1)
    h = g.hud
    if (h.mode === OVER) break
    if (run && h.press > 0.95 && h.air === 0 && h.groom > 0.9) note('press')
    if (h.tumble > 0) {
      ready = opening === 'plain'
      sent = false
      continue
    }
    if (!run || !ready || clock < 0) continue
    if (h.groom < 0.5) {
      air = h.air > 0
      continue
    } // off the side of the piste, in the powder
    if (h.air > 0) {
      count.off++
      if (!air) count.hops++
    } else count.on++
    air = h.air > 0
    if (t % 9 || air) continue
    const switched = Math.cos(h.spin) < 0
    if ((opening === 'switch') !== switched) continue
    const kind =
      h.laid > 0.9 && Math.abs(h.lean) > 1
        ? h.lean > 0 !== switched
          ? 'toe'
          : 'heel'
        : Math.abs(h.lean) < 0.25
          ? 'tall'
          : null
    if (kind) note(kind)
  }
}

function checkKnees(sample: Record<string, number[]>) {
  for (const part of ['front thigh', 'back thigh', 'front shin', 'back shin']) {
    expect(sample[part]?.length ?? 0).toBeGreaterThan(20)
    expect(Math.min(...sample[part])).toBeGreaterThan(-0.03)
  }
}

type Rules = Partial<Record<Pose, Record<string, [lo: number, hi: number]>>>

/** Where each part should be, in centimetres above the snow. */
function rules(opening: Opening): Rules {
  // The hand on the snow is the trailing one on the toe edge and the leading one on the heel edge.
  const [lead, trail] = opening === 'switch' ? ['back hand', 'front hand'] : ['front hand', 'back hand']
  return {
    toe: { board: [-12, 0], [trail]: [-6, 5], pelvis: [6, 24], chest: [8, 28], head: [18, 50] },
    heel: { board: [-12, 0], [lead]: [-6, 8], pelvis: [3, 16], chest: [18, 42], head: [50, 90] },
    tall: { board: [-16, 1], pelvis: [35, 80] },
    ...(opening === 'switch' && { press: { board: [-12, 0], pelvis: [35, 90] } }),
  }
}

for (const [opening, name] of [
  ['plain', 'from the start'],
  ['flip', 'after landing a flip'],
  ['switch', 'riding switch'],
] as const) {
  test(`the rider lies on the snow in a carve ${name}`, () => {
    const all = nothing(),
      wrong: string[] = []
    for (let m = 1; m <= MOUNTAINS; m++) carve(m, opening, all)
    const { count, seen } = all,
      air = count.off / (count.on + count.off)
    console.log(
      `${opening}: ${((count.on + count.off) / 60).toFixed(0)} s of carving, ${(air * 100).toFixed(1)}% off the snow, ${count.hops} hops`,
    )
    for (const [pose, parts] of Object.entries(rules(opening)) as [Pose, Record<string, [number, number]>][]) {
      if (pose === 'toe') checkKnees(seen[pose])
      const samples = seen[pose].board?.length ?? 0
      if (samples <= 20) {
        wrong.push(`${pose}: only ${samples} samples`)
        continue
      }
      const cm = (part: string, q: number) => quantile(seen[pose][part], q) * 100
      for (const [part, [lo, hi]] of Object.entries(parts)) {
        const mid = cm(part, 0.5)
        if (mid < lo || mid > hi)
          wrong.push(`${pose}: ${part} is ${mid.toFixed(0)} cm from the snow, wanted ${lo} to ${hi}`)
      }
      console.log(
        `   ${pose.padEnd(6)}${Object.keys(parts)
          .map((part) => `${part} ${[0.1, 0.5, 0.9].map((q) => cm(part, q).toFixed(0)).join('/')}`)
          .join('  ')}  cm`,
      )
    }
    expect(wrong).toEqual([])
    expect(air).toBeLessThan(0.02)
  })
}

// The first pitch is clear enough to see the loaded edge between carves.
// Use the same part bands as on the piste, in both directions of travel.
for (const switched of [false, true])
  test('practice holds a loaded edge on the approach' + (switched ? ' in switch' : ''), () => {
    const seen = nothing().seen
    let off = 0,
      on = 0,
      miss = 0
    const roll: number[] = [],
      held: number[] = [],
      change: number[] = []
    for (let m = 1; m <= MOUNTAINS; m++) {
      start(g, seedOf(m), TRAINING + RUN + PRACTICE)
      for (let i = 0; i < 530; i++) {
        const flags = switched && i === 72 ? JUMP | SPIN_LEFT : 0
        const steer = i < 154 ? 0 : Math.floor((i - 154) / 63) % 2 === 0 ? 0.92 : -0.92
        g.build(3)
        g.build(3)
        g.frame(1 / 60, steer, 0, flags, 0.46, 300, 1)
        if (i < 155) continue
        const h = g.hud
        if (h.groom < 0.92) continue
        if (Math.cos(h.spin) < 0 !== switched || h.tumble > 0) {
          miss++
          continue
        }
        if (h.air > 0) {
          off++
          continue
        }
        on++
        const p = g.motion()
        if (p[M.normal] > 0.5 && h.loose < 0.05 && Math.abs(h.lean) > 0.15) roll.push(Math.abs(p[M.tilt] - p[M.roll]))
        if (i % 3) continue
        const kind =
          h.laid > 0.9 && Math.abs(h.lean) > 1
            ? h.lean > 0 !== switched
              ? 'toe'
              : 'heel'
            : Math.abs(h.lean) < 0.25
              ? 'tall'
              : null
        if (!kind) continue
        if (kind === 'tall') change.push(p[M.squat])
        else held.push(p[M.squat])
        for (const [part, d] of Object.entries(gaps())) (seen[kind][part] ??= []).push(d)
      }
    }
    const wrong: string[] = []
    const bands = rules(switched ? 'switch' : 'plain')
    for (const kind of ['toe', 'heel', 'tall'] as const) {
      const parts = bands[kind]!
      const sample = seen[kind]
      if (kind === 'toe') checkKnees(sample)
      if ((sample.board?.length ?? 0) < 21) wrong.push('too few ' + kind)
      for (const [part, [low, high]] of Object.entries(parts)) {
        const mid = 100 * quantile(sample[part] ?? [])
        if (!(mid >= low && mid <= high)) wrong.push(kind + ' ' + part + ' ' + mid.toFixed(2))
      }
    }
    console.log('practice', switched, {
      off,
      on,
      miss,
      held: quantile(held),
      change: quantile(change),
      roll: quantile(roll, 0.9),
    })
    expect(wrong).toEqual([])
    expect(off / (off + on)).toBeLessThan(0.02)
    expect(miss).toBe(0)
    expect(quantile(held)).toBeGreaterThan(quantile(change))
    // One full degree at a 12.5 cm waist raises the edge by about 2 mm.
    expect(quantile(roll, 0.9)).toBeLessThan(Math.PI / 180)
  })

// The press goes over a binding. The opposite boot and the snow beyond
// it must both unload. Check the rendered halves of the bent board too.
for (const nose of [false, true])
  test('practice can press the ' + (nose ? 'nose' : 'tail') + ' on either lead foot', () => {
    const sign = nose ? 1 : -1,
      loaded: number[] = [],
      lifted: number[] = [],
      centre: number[] = [],
      lean: number[] = [],
      support: number[] = []
    let light = 0,
      vacant = 0,
      over = 0
    for (const switchIn of [false, true]) {
      for (const hz of [30, 60, 120, 144, 240]) {
        start(g, 4242, TRAINING + RUN + RIDING)
        for (let i = 0; i < hz * 4; i++) {
          const t = i / hz
          g.build(6)
          g.frame(
            1 / hz,
            0,
            t >= 2 && t < 3.35 ? (nose ? 3 : 2) : 0,
            switchIn && i === hz ? JUMP | SPIN_LEFT : 0,
            0.46,
            320,
            1,
          )
          if (t < 2.6 || t > 3.32 || i % Math.max(1, Math.round(hz / 18))) continue
          const h = g.hud,
            m = g.motion()
          if (h.press < 0.99 || h.air > 0 || h.how || Math.cos(h.spin) < 0 !== switchIn) vacant++
          const side = gaps()
          // Project the whole pose onto the tangent along the board.
          const x = Math.sin(m[M.heading]),
            z = -Math.cos(m[M.heading])
          const axis = [x, -(x * m[M.nx] + z * m[M.nz]) / m[M.ny], z]
          const along =
            (axis.reduce((s, n, k) => s + n * (m[M.com_x + k] - m[M.x + k]), 0) * Math.cos(h.spin)) /
            Math.hypot(...axis)
          over = Math.max(over, Math.abs(along - m[M.centre]))
          loaded.push(nose ? side.nose : side.tail)
          lifted.push(nose ? side.tail : side.nose)
          centre.push(sign * m[M.centre])
          lean.push(sign * m[M.fore])
          support.push(m[M.normal])
          light = Math.max(
            light,
            m[nose ? M.boot_rear : M.boot_front],
            m[nose ? M.load_tail : M.load_nose] + m[nose ? M.load_rear : M.load_front],
          )
        }
        expect(g.hud.press).toBeLessThan(0.01)
      }
    }
    console.log('press', nose, {
      n: loaded.length,
      vacant,
      light,
      over,
      loaded: [Math.min(...loaded), quantile(loaded), Math.max(...loaded)],
      lifted: Math.min(...lifted),
      centre: Math.min(...centre),
      lean: Math.min(...lean),
    })
    expect(vacant).toBe(0)
    expect(loaded.length).toBeGreaterThan(100)
    expect(Math.min(...support)).toBeGreaterThan(8)
    expect(light).toBeLessThan(0.1)
    // Within a fifth of the width of the plate.
    expect(over).toBeLessThan(0.02)
    expect(Math.min(...centre)).toBeGreaterThan(0.25)
    expect(Math.min(...lean)).toBeGreaterThan(0.24)
    expect(Math.max(...loaded)).toBeLessThan(0.002)
    expect(Math.min(...loaded)).toBeGreaterThan(-0.04)
    // 26 cm to the waist and 0.30 radians at full load.
    expect(Math.min(...lifted)).toBeGreaterThan(0.04)
  })

// The loaded end cannot hover when a butter is broadside to the slope.
test('the pivot stays on the snow with the weight over the foot through a butter', () => {
  let low = 1,
    high = -1,
    free = 1,
    error = 0,
    across = 0,
    tilt = 0
  for (const name of ['link', 'reverse', 'shortfall', 'overturn'] as const) {
    start(g, 4242, RIDING + RUN + TRAINING)
    for (let i = 0; i < 420; i++) {
      const cmd = turnMove(name, i, 120)
      g.build(6)
      g.frame(1 / 120, ...cmd, 1.6, 330, 1)
      if (i < 291 || i % 3) continue
      const h = g.hud,
        m = g.motion()
      if (h.press < 0.96) continue
      const gap = gaps()
      if (Math.abs(Math.cos(h.spin)) < 0.36) across++
      low = Math.min(low, gap.tail)
      high = Math.max(high, gap.tail)
      free = Math.min(free, gap.nose)
      tilt = Math.max(tilt, Math.abs(m[M.roll]))
      const x = Math.sin(m[M.heading] + h.spin),
        z = -Math.cos(m[M.heading] + h.spin)
      const axis = [x, -(x * m[M.nx] + z * m[M.nz]) / m[M.ny], z]
      const along = axis.reduce((s, n, k) => s + n * (m[M.com_x + k] - m[M.x + k]), 0) / Math.hypot(...axis)
      error = Math.max(error, Math.abs(along - m[M.centre]))
    }
  }
  console.log('butter', { low, high, free, error, across, tilt })
  expect(across).toBeGreaterThan(10)
  expect(low).toBeGreaterThan(-0.04)
  expect(high).toBeLessThan(0.002)
  expect(free).toBeGreaterThan(0.04)
  // During rotation the load can travel across the plate. Keep it
  // within the width of one boot, even on the way into a skid.
  expect(error).toBeLessThan(0.1)
})

test('a linked toe carve keeps the legs above packed snow on both lead feet', () => {
  let low = 1,
    knee = 1,
    boot = 1,
    frames = 0
  for (const name of ['link', 'reverse', 'shortfall', 'overturn'] as const) {
    start(g, 4242, RIDING + RUN + TRAINING)
    for (let i = 0; i < 735; i++) {
      const cmd = turnMove(name, i, 120)
      g.build(6)
      g.frame(1 / 120, ...cmd, 1.6, 330, 1)
      if (i < 426 || i % 3 || g.hud.groom < 0.9) continue
      const gap = gaps()
      low = Math.min(low, gap['front thigh'], gap['back thigh'])
      knee = Math.min(knee, gap['front shin'], gap['back shin'])
      boot = Math.min(boot, gap['front boot'], gap['back boot'])
      frames++
    }
  }
  console.log('knee clearance', { low, knee, boot, frames })
  expect(frames).toBeGreaterThan(300)
  // Two centimetres of packing and another centimetre for the cloth.
  expect(low).toBeGreaterThan(-0.03)
  expect(knee).toBeGreaterThan(-0.03)
  expect(boot).toBeGreaterThan(-0.03)
})

test('after leaving powder the edge still cuts the piste and the boots clear the hard layer', () => {
  let low = 1,
    boot = 1,
    high = -1,
    shin = 1,
    count = 0
  for (const hz of [30, 60, 120, 240]) {
    for (const switched of [false, true]) {
      start(g, seedOf(5), TRAINING + RUN + PRACTICE)
      for (let i = 0; i < 10 * hz; i++) {
        const j = (i * 60) / hz,
          flags = switched && i === Math.round((hz * 72) / 60) ? JUMP | SPIN_LEFT : 0,
          steer = j < 154 ? 0 : Math.floor((j - 154) / 63) % 2 === 0 ? 0.92 : -0.92
        g.build(6)
        g.frame(1 / hz, steer, 0, flags, 0.46, 300, 1)
        if (j < 548 || i % (hz / 30)) continue
        const h = g.hud
        if (h.groom < 0.99 || h.tumble || h.air || h.loose > 0.06) continue
        const gap = gaps()
        count++
        high = Math.max(high, gap.board)
        low = Math.min(low, gap.board)
        boot = Math.min(boot, gap['front boot'], gap['back boot'])
        shin = Math.min(shin, gap['front shin'], gap['back shin'])
      }
    }
  }
  console.log('back to the piste', { low, high, boot, shin, count })
  expect(count).toBeGreaterThan(160)
  expect(low).toBeGreaterThan(-0.045)
  expect(high).toBeLessThan(0)
  expect(boot).toBeGreaterThan(-0.03)
  expect(shin).toBeGreaterThan(0)
})
