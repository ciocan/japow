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

function frame(lead: number) {
  const u = game.uni
  const along = (at: number[]) => lead * at.reduce((sum, d, i) => sum + d * u[U.rider + 16 * 12 + i * 4], 0)
  const leg = (s: number) => {
    const bone = s > 0 ? 8 : 10
    const ankle = joint(bone, 0.26 * s, 0.133, -0.02)
    const knee = joint(bone, 0.2419 * s, 0.4842, 0.1571)
    const hip = joint(bone - 1, 0.09 * s, 0.843, 0)
    const rise = knee.reduce((sum, d, i) => sum + (d - ankle[i]) * u[U.rider + 16 * 12 + i * 4 + 1], 0)
    return { rise, ankle: along(ankle), knee: along(knee), length: Math.hypot(...hip.map((x, i) => x - ankle[i])) }
  }
  const front = leg(lead),
    rear = leg(-lead)
  const seat = joint(0, 0, 0.893, 0),
    neck = joint(2, 0, 1.44, -0.01)
  const motion = game.motion()
  const board = joint(16, 0, 0, 0)
  const above = neck.map((v, k) => v - board[k])
  return {
    slope: above.reduce((sum, d, k) => sum + d * motion[M.nx + k], 0),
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
  let last = 0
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
  return { changes, loaded, count, knee: knee * hz, neck: neck * hz, shin, leg }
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
