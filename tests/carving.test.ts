// Sample the moving skeleton in the frame of the deck. Looking from
// behind alone hides how far each knee travels along the board.
import { expect, test } from 'bun:test'
import {
  FALL,
  LAB,
  RIDING,
  FORWARD_STANCE,
  JUMP,
  M,
  PRACTICE,
  RIGHT_FOOT,
  RUN,
  SPIN_LEFT,
  TRAINING,
  U,
} from '../src/engine/module'
import { Recorder } from '../src/engine/recording'
import { boardAt, clamp, loadGame, quantile, start } from './ride'

const game = await loadGame()

function joint(bone: number, x: number, y: number, z: number) {
  const b = game.uni
  return [0, 4, 8].map((row) => {
    const i = U.rider + 12 * bone + row
    return b[i] * x + b[i + 1] * y + b[i + 2] * z + b[i + 3]
  })
}

const diff = (a: number[], b: number[]) => a.map((v, k) => v - b[k])
const distance = (a: number[], b: number[]) => Math.hypot(...diff(a, b))
const dot = (u: number[], v: number[]) => u.reduce((s, n, i) => s + n * v[i], 0)

// Distance from a joint to the nearest point on a bone.
const line = (x: number[], a: number[], b: number[]) => {
  const d = diff(b, a)
  const t = clamp(dot(diff(x, a), d) / dot(d, d), 0, 1)
  return Math.hypot(...diff(x, a).map((v, i) => v - t * d[i]))
}
const trousers = (w: number[], [hip, knee, ankle]: number[][]) => Math.min(line(w, hip, knee), line(w, knee, ankle))

function frame(lead: number) {
  const u = game.uni
  const along = (at: number[]) => lead * at.reduce((sum, d, i) => sum + d * u[U.rider + 16 * 12 + i * 4], 0)
  const leg = (s: number) => {
    const bone = s > 0 ? 8 : 10
    const ankle = joint(bone, 0.26 * s, 0.133, -0.02)
    const knee = joint(bone, 0.2419 * s, 0.4842, 0.1571)
    const hip = joint(bone - 1, 0.09 * s, 0.843, 0)
    const rise = knee.reduce((sum, d, i) => sum + (d - ankle[i]) * u[U.rider + 16 * 12 + i * 4 + 1], 0)
    return {
      leg: [hip, knee, ankle],
      rise,
      ankle: along(ankle),
      knee: along(knee),
      length: Math.hypot(...hip.map((x, i) => x - ankle[i])),
    }
  }
  const front = leg(lead),
    rear = leg(-lead)
  const seat = joint(0, 0, 0.893, 0),
    neck = joint(2, 0, 1.44, -0.01)
  const motion = game.motion()
  const board = joint(16, 0, 0, 0)
  const up = (a: number[], b: number[]) => diff(a, b).reduce((sum, d, k) => sum + d * motion[M.nx + k], 0)
  const arm = (s: number) => {
    const at = s > 0 ? 3 : 5
    const shoulder = joint(at, 0.185 * s, 1.338, 0)
    const elbow = joint(at + 1, 0.401 * s, 1.131, 0.015)
    const wrist = joint(at + 1, 0.532 * s, 0.974, 0.178)
    return { elbow, wrist, span: distance(shoulder, wrist) }
  }
  const a = arm(lead),
    b = arm(-lead),
    toe = lead * game.hud.lean > 0
  const inside = toe ? b : a,
    outside = toe ? a : b
  const clearance = (w: number[]) => Math.min(trousers(w, front.leg), trousers(w, rear.leg))
  const ribs = joint(1, 0, 1.105, 0)
  const sleeve = (arm: typeof a) => Math.min(...[seat, ribs, neck].map((v) => line(v, arm.elbow, arm.wrist)))
  const above = neck.map((v, k) => v - board[k])
  return {
    jacket: Math.min(line(a.wrist, seat, neck), line(b.wrist, seat, neck)),
    trouser: Math.min(clearance(a.wrist), clearance(b.wrist)),
    sleeve: Math.min(sleeve(a), sleeve(b)),
    slope: up(neck, board),
    face: along(diff(joint(2, 0, 1.44, 0.99), neck)),
    longArm: Math.max(a.span, b.span),
    reachOut: outside.span,
    elbows: distance(a.elbow, b.elbow),
    hands: distance(a.wrist, b.wrist),
    glove: up(inside.wrist, board),
    released: up(outside.wrist, board),
    high: up(outside.wrist, neck),
    elbow: up(outside.elbow, neck),
    shin: Math.min(front.rise, rear.rise),
    height: above[1],
    gap: front.knee - rear.knee,
    front: front.length,
    rear: rear.length,
    nose: front.ankle - front.knee,
    tail: rear.knee - rear.ankle,
    reach: along(neck) - along(seat),
  }
}

function links(mode: number, switched: boolean, half: number, hz: number, amount = 0.92, seed = 4242) {
  start(game, seed, RUN + PRACTICE + mode)
  const lead = (mode & RIGHT_FOOT ? -1 : 1) * (switched ? -1 : 1)
  const changes: (ReturnType<typeof frame> & { toe: boolean })[] = []
  const loaded: typeof changes = []
  let last = 0,
    jacket = 1,
    trouser = 1,
    sleeve = 1
  let prev: ReturnType<typeof frame> | undefined
  let count = 0,
    knee = 0,
    neck = 0,
    shin = 1,
    leg = 0
  for (let i = 0; i < (445 * hz) / 60; i++) {
    const at = (i * 60) / hz
    const steer = at < 154 ? 0 : Math.floor((at - 154) / half) % 2 === 0 ? amount : -amount
    game.build(6)
    game.frame(1 / hz, steer, 0, switched && at === 72 ? JUMP | SPIN_LEFT : 0, 1.6, 330, 1)
    const h = game.hud
    if (h.tumble) break
    if (at < 164 || h.groom <= 0.92 || h.grind || h.air || h.skid) {
      prev = undefined
      last = 0
      continue
    }
    const now = frame(lead)
    shin = Math.min(shin, now.shin)
    jacket = Math.min(jacket, now.jacket)
    trouser = Math.min(trouser, now.trouser)
    sleeve = Math.min(sleeve, now.sleeve)
    leg = Math.max(leg, now.front, now.rear)
    if (prev) {
      count++
      knee = Math.max(knee, Math.abs(now.nose - prev.nose), Math.abs(now.tail - prev.tail))
      neck = Math.max(neck, Math.abs(now.slope - prev.slope), Math.abs(now.height - prev.height))
    }
    if (last * h.lean < 0) {
      // Check the leading foot from the actual board axis as well.
      const offset = U.rider + 16 * 12
      const x = game.uni[offset],
        z = game.uni[offset + 8]
      expect(lead * (x * Math.sin(h.dir) - z * Math.cos(h.dir))).toBeGreaterThan(0.7)
      changes.push({ ...now, toe: lead * last > 0 })
    }
    if (h.laid > 0.9) loaded.push({ ...now, toe: lead * h.lean > 0 })
    prev = now
    last = h.lean
  }
  return { jacket, trouser, sleeve, changes, loaded, count, knee: knee * hz, neck: neck * hz, shin, leg }
}

const modes = [0, TRAINING, TRAINING + FORWARD_STANCE, TRAINING + RIGHT_FOOT, TRAINING + FORWARD_STANCE + RIGHT_FOOT]

for (const mode of [0, TRAINING, TRAINING + RIGHT_FOOT]) {
  for (const switched of mode ? [false, true] : [false]) {
    for (const half of [24, 63]) {
      test('the knees come inside the duck stance on both changes ' + [mode, switched, half].join(' '), () => {
        const all = [60, 120].flatMap((hz) => links(mode, switched, half, hz).changes)
        for (const toe of [true, false]) {
          const positions = all.filter((p) => p.toe === toe)
          expect(positions.length).toBeGreaterThanOrEqual(2)
          const centre = (key: keyof ReturnType<typeof frame>) => quantile(positions.map((v) => v[key]))
          // The ankle centres are 51 cm apart. Each knee comes inside
          // its boot without the two trouser legs crossing.
          expect(centre('gap')).toBeLessThan(0.39)
          expect(Math.min(...positions.map((p) => p.gap))).toBeGreaterThan(0.2)
          expect(centre('tail')).toBeGreaterThan(0.07)
          expect(centre('nose')).toBeGreaterThan(0.025)
          // A forward bow of about a fifth of the 55 cm trunk.
          expect(centre('reach')).toBeGreaterThan(0.1)
        }
      })
    }
  }
}

// The board reaches out through the arc. On the heel edge the
// rider sits toward the tail with the rear leg more folded.
for (const mode of modes) {
  for (const switched of mode ? [false, true] : [false]) {
    test('the board reaches away from both hips through the turn ' + [mode, switched].join(' '), () => {
      const { changes, loaded } = links(mode, switched, 63, 120)
      const under = quantile(changes.map((p) => p.front))
      for (const toe of [true, false]) {
        const poses = loaded.filter((p) => p.toe === toe)
        expect(poses.length).toBeGreaterThan(35)
        const gap = quantile(poses.map((p) => p.gap))
        const front = quantile(poses.map((p) => p.front)),
          rear = quantile(poses.map((p) => p.rear))
        // Let the knees go wide to clear the snow. The usual gap
        // should stay within the stance even on a deep edge.
        expect(gap).toBeLessThan(0.52)
        expect(Math.min(...poses.map((p) => p.gap))).toBeGreaterThan(0.2)
        expect(front - under).toBeGreaterThan(0.05)
        if (toe) expect(rear).toBeGreaterThan(0.7)
        else expect(front - rear).toBeGreaterThan(0.04)
      }
    })
  }
}

// Watch the frames between the marks. A fast edge change can put the
// practice board on its new edge while the trunk still leans the other way.
function smooth({ count, knee, neck, shin, leg }: ReturnType<typeof links>) {
  expect(count).toBeGreaterThan(100)
  // One fifth of a shin or a quarter of the trunk per 60 Hz
  // picture is already a very fast recovery.
  expect(knee).toBeLessThan(0.393 * 12)
  expect(neck).toBeLessThan(0.55 * 15)
  // Keep at least half the shin above the boot pivot in deck
  // coordinates. Leave some knee flex even at full extension.
  expect(shin).toBeGreaterThan(0.393 * 0.5)
  expect(leg).toBeLessThan(0.796)
}
for (const mode of modes) {
  for (const switched of mode ? [false, true] : [false]) {
    for (const half of [24, 63]) {
      test('the knees and head pass through a fast change without a kick ' + [mode, switched, half].join(' '), () => {
        for (const hz of [60, 120]) smooth(links(mode, switched, half, hz))
      })
    }
  }
}

for (const [mode, half, amount, seed] of [
  [0, 24, 1, 987],
  [0, 63, 1, 125],
  [TRAINING, 63, 1, 1337],
  [TRAINING + FORWARD_STANCE + RIGHT_FOOT, 24, 0.68, 256],
]) {
  test('the boots can flex as the board changes edge on ' + seed, () =>
    smooth(links(mode, false, half, 120, amount, seed)),
  )
}

for (const mode of modes) {
  for (const switched of mode ? [false, true] : [false]) {
    test('the outside arm folds and the eyes follow the exit ' + [mode, switched].join(' '), () => {
      const { loaded } = links(mode, switched, 63, 120)
      for (const toe of [true, false]) {
        const arc = loaded.filter((p) => p.toe === toe)
        const mid = (key: keyof ReturnType<typeof frame>) => quantile(arc.map((v) => v[key]))
        expect(arc.length).toBeGreaterThan(35)
        expect(mid('face')).toBeGreaterThan(0.65)
        expect(mid('glove')).toBeLessThan(0.07)
        // Two segments of 30 and 26 cm. Leave a visible bend.
        expect(mid('reachOut')).toBeLessThan(0.53)
        expect(mid('high')).toBeLessThan(0.06)
        expect(mid('elbow')).toBeLessThan(0.18)
        expect(mid('reach')).toBeGreaterThan(0.16)
      }
    })
    for (const half of [24, 63]) {
      test('the hands separate as the inside glove lifts ' + [mode, switched, half].join(' '), () => {
        const list = [60, 120].flatMap((hz) => links(mode, switched, half, hz).changes)
        for (const toe of [true, false]) {
          const poses = list.filter((v) => v.toe === toe)
          const mid = (key: keyof ReturnType<typeof frame>) => quantile(poses.map((v) => v[key]))
          expect(poses.length).toBeGreaterThanOrEqual(2)
          expect(mid('face')).toBeGreaterThan(0.7)
          expect(mid('released')).toBeGreaterThan(0.35)
          expect(mid('hands')).toBeGreaterThan(0.3)
          expect(mid('elbows')).toBeGreaterThan(0.46)
          expect(mid('longArm')).toBeLessThan(0.535)
        }
      })
    }
  }
}

// The rear hand has to go round the jacket before it can brush the
// snow. Include the frame between two 60 Hz pictures on both edges.
for (const [mode, switched, half, amount, seed] of [
  [0, false, 63, 1, 1337],
  [0, false, 24, 1, 256],
  [0, false, 21, 0.83, 4242],
  [TRAINING + FORWARD_STANCE + RIGHT_FOOT, false, 24, 1, 908],
  [TRAINING, false, 21, 0.92, 908],
  [TRAINING + FORWARD_STANCE, false, 24, 0.69, 908],
  [TRAINING + FORWARD_STANCE + RIGHT_FOOT, false, 24, 0.83, 4242],
  [TRAINING, false, 63, 1, 987],
  [TRAINING + FORWARD_STANCE, false, 21, 0.41, 4242],
  [TRAINING + FORWARD_STANCE + RIGHT_FOOT, false, 63, 0.93, 1337],
  [TRAINING + FORWARD_STANCE, true, 51, 1, 4242],
] as const) {
  test('the wrists pass clear of the trunk and legs ' + [mode, switched, half, seed].join(' '), () => {
    const p = links(mode, switched, half, 120, amount, seed)
    smooth(p)
    // Centres of the thigh and shin are at least 9 cm under the
    // trousers. Leave another 3 cm for the narrow part of the cuff.
    expect(p.trouser).toBeGreaterThan(0.12)
    expect(p.jacket).toBeGreaterThan(0.18)
    expect(p.sleeve).toBeGreaterThan(0.14)
  })
}

// A light traverse keeps both hands clear. Check it from the start
// while the rider is still slow and as speed builds.
for (const mode of modes) {
  test('a shallow turn stays up on the board ' + mode, () => {
    start(game, 4242, RUN + PRACTICE + mode)
    let slow = 0,
      fast = 0
    for (let i = 0; i < 440; i++) {
      game.build(6)
      game.frame(1 / 60, i > 5 && i < 109 ? 0.35 : i > 354 ? -0.35 : 0, 0, 0, 1.6, 330, 1)
      if (i < 6) continue
      const h = game.hud,
        p = frame(mode & RIGHT_FOOT ? -1 : 1)
      if (h.speed < 11) slow++
      if (i > 354 && h.speed > 15 && Math.abs(h.lean) > 0.25) fast++
      expect(h.tumble || h.air || h.laid).toBe(0)
      expect(Math.min(p.glove, p.released)).toBeGreaterThan(0.38)
      expect(p.slope).toBeGreaterThan(0.9)
      expect(p.gap).toBeGreaterThan(0.25)
    }
    expect(slow).toBeGreaterThan(10)
    expect(fast).toBeGreaterThan(10)
  })
}

test('the inside hand comes free while the rider saves a skid', () => {
  const recorder = new Recorder(game)
  recorder.reset()
  start(game, 4242, LAB + RIDING)
  let side = 1,
    first = -1,
    slipping = 0
  for (let i = 0; i < 731; i++) {
    const h = game.hud
    let steer = 0
    if (i > 0 && i < 600) {
      side = h.u > 0 ? -1 : 1
      steer = clamp((clamp(-h.u * 0.06, -0.8, 0.8) - h.dir) * 2, -0.5, 0.5)
    } else if (i >= 600 && (first === -1 || i < first + 15)) steer = side
    game.build(3)
    game.build(3)
    game.frame(1 / 60, steer, 0, 0, 1.6, 330, 1, recorder.at)
    const a = game.hud
    if (!a.skid) continue
    const p = frame(1)
    if (first === -1) {
      first = i
      expect(p.glove).toBeLessThan(0.05)
    }
    if (i - first >= 10) {
      slipping++
      expect(p.glove).toBeGreaterThan(0.24)
      expect(p.elbows).toBeGreaterThan(0.55)
      expect(p.gap).toBeGreaterThan(0.21)
    }
  }
  expect(first).toBe(674)
  expect(slipping).toBeGreaterThan(6)
  expect(game.hud.saves).toBe(1)
  expect(game.hud.tumble).toBe(0)
  expect(frame(1).slope).toBeGreaterThan(1.1)
})

// A fall starts with the joints of the recorded rider. The centre of
// the board must return to the same millimetre. These are the two
// lines in tools/browser/lines.ts at 6ca4f45, at impact and 41 frames on.
for (const { kind, hit, first, last } of [
  { kind: FALL.wash, hit: 698, first: [29.548, -89.527, -226.313], last: [32.485, -90.226, -227.706] },
  { kind: FALL.edge, hit: 683, first: [26.014, -89.01, -225.218], last: [29.459, -89.287, -226.309] },
]) {
  test('a change in stance leaves the recorded fall in place ' + kind, () => {
    const recorder = new Recorder(game)
    recorder.reset()
    start(game, 4242, LAB + RIDING)
    let side = 1
    for (let i = 0; i <= hit + 41; i++) {
      const h = game.hud
      let steer = 0
      if (i > 0 && i < 600) {
        side = h.u > 0 ? -1 : 1
        steer = clamp((clamp(-h.u * 0.06, -0.8, 0.8) - h.dir) * 2, -0.5, 0.5)
      } else if (i >= 600) steer = kind === FALL.edge && i >= 683 ? -side : side
      game.build(3)
      game.build(3)
      game.frame(1 / 60, steer, 0, 0, 1.6, 330, 1, recorder.at)
      if (i === hit - 1) expect(game.hud.tumble).toBe(0)
      if (i !== hit && i !== hit + 41) continue
      expect(game.hud.how).toBe(kind)
      const point = i === hit ? first : last
      const error = boardAt(game).map((d, j) => d - point[j])
      expect(Math.hypot(...error)).toBeLessThan(0.001)
    }
  })
}
