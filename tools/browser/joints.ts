// Sample the posed rider at 120 Hz, in a frame which translates with the ride.
// The contact sheet runner can draw any recorded frame, including a failed landing.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  BACK,
  E,
  FALL,
  FRONT,
  GRAB,
  JUMP,
  LAB,
  M,
  PRACTICE,
  RIDING,
  RIGHT_FOOT,
  FORWARD_STANCE,
  RUN,
  SPIN_LEFT,
  SPIN_RIGHT,
  TRAINING,
  U,
} from '../../src/engine/module'
import { POWDER_BOARD } from '../../src/engine/mode'
import { Recorder } from '../../src/engine/recording'
import { flat, flatMove, turns, type Flat } from '../../tests/flat'
import { slides, recordRail } from '../../tests/rail'
import { banks, recordBank } from '../../tests/drills'
import { loadGame, start, clamp } from '../../tests/ride'
const game = await loadGame()
const folder = Bun.argv[2] ?? 'tools/shots/joints'
mkdirSync(folder, { recursive: true })
const hz = 120
const dt = 1 / hz
const tape = new Recorder(game)
const captures = []
const point = (b: number, x: number, y: number, z: number, origin: number[]) =>
  [0, 1, 2].map((k) => {
    const o = U.rider + b * 12 + 4 * k,
      u = game.uni
    return u[U.org + k] - origin[k] + u[o] * x + u[o + 1] * y + u[o + 2] * z + u[o + 3]
  })
const rate = (a: number[], b: number[]) => a.map((x, k) => (x - b[k]) * hz)
function skeleton(m: Float32Array) {
  const o = [m[M.x], m[M.y], m[M.z]]
  const joints: Record<string, number[]> = {
    board: point(16, 0, 0, 0, o),
    nose: point(17, 0.78, 0.05, 0, o),
    tail: point(18, -0.78, 0.05, 0, o),
    seat: point(0, 0, 0.893, 0, o),
    belly: point(13, 0, 0.985, 0, o),
    chest: point(1, 0, 1.105, 0, o),
    neck: point(2, 0, 1.44, -0.01, o),
    head: point(2, 0, 1.55, -0.01, o),
  }
  for (const s of [1, -1]) {
    const k = 1 - s,
      key = s === 1 ? 'Front' : 'Rear'
    joints['hip' + key] = point(7 + k, 0.09 * s, 0.843, 0, o)
    joints['knee' + key] = point(8 + k, 0.2419 * s, 0.4842, 0.1571, o)
    joints['ankle' + key] = point(8 + k, 0.26 * s, 0.133, -0.02, o)
    joints['shoulder' + key] = point(3 + k, 0.185 * s, 1.338, 0, o)
    joints['elbow' + key] = point(4 + k, 0.401 * s, 1.131, 0.015, o)
    joints['wrist' + key] = point(4 + k, 0.532 * s, 0.974, 0.178, o)
  }
  return joints
}

function watch(name: string, marks: Record<string, number>, drill?: Flat, report = true) {
  let last: Record<string, number[]> = {},
    lastRate: Record<string, number[]> = {}
  const peak: Record<string, { v: number; at: number; a: number; when: number }> = {}
  const rows = ['frame,metres,air,tumble,part,x,y,z,speed,acceleration']
  function at(i: number, m: Float32Array) {
    const now = game.hud
    const pose = skeleton(m)
    const next: Record<string, number[]> = {}
    for (const [part, xyz] of Object.entries(pose)) {
      const v = last[part] ? rate(xyz, last[part]) : [0, 0, 0]
      const a = i > 1 ? Math.hypot(...rate(v, lastRate[part])) : 0
      const speed = Math.hypot(...v)
      if (
        name.startsWith('rail-') &&
        name !== 'rail-slip' &&
        i === marks.entry &&
        (part === 'head' || part === 'seat')
      ) {
        // Absorb the last centimetres of the ramp without a jump at the hips.
        assert(speed < 0.035 * hz, name + ' first support ' + part + ' ' + speed.toFixed(2))
      }
      if (
        drill &&
        (name === 'nollie' || name === 'ollie' || name === 'nudge') &&
        i === marks.land + 1 &&
        part.startsWith('knee')
      ) {
        // A knee cannot jump a twentieth of a shin in the first
        // eight milliseconds of loading on a jump of this height.
        assert(speed < 0.05 * hz * 0.393, name + ' first contact ' + part + ' ' + speed.toFixed(2))
      }
      next[part] = v
      assert(Number.isFinite(a + speed), name + ' ' + part)
      const best = (peak[part] ??= { v: 0, at: 0, a: 0, when: 0 })
      if (speed > best.v) {
        best.at = i
        best.v = speed
      }
      if (a > best.a) {
        best.when = i
        best.a = a
      }
      if (report)
        rows.push(
          [i, now.metres, now.air, now.tumble, part, ...xyz, speed, a]
            .map((x) => (typeof x === 'number' ? +x.toFixed(5) : x))
            .join(','),
        )
    }
    last = pose
    lastRate = next
  }
  function finish() {
    writeFileSync(folder + '/' + name + '.csv', rows.join('\n') + '\n')
    const fastest = Object.entries(peak).sort((a, b) => b[1].v - a[1].v)[0]
    const kick = Object.entries(peak).sort((a, b) => b[1].a - a[1].a)[0]
    console.log(
      name,
      JSON.stringify(marks),
      fastest[0],
      fastest[1].v.toFixed(1),
      fastest[1].at,
      kick[0],
      kick[1].a.toFixed(0),
      kick[1].when,
    )
  }
  return { at, finish, peak }
}

function play(name: string, flag: number, lip = false, seed = 4242, drill?: Flat) {
  const swing = ['shifty', 'indy-turn', 'japan-turn'].includes(name)
  const japan = name === 'japan' || name === 'japan-turn'
  const mode = TRAINING + (drill || swing ? RIDING : PRACTICE) + (name === 'wash' ? LAB : RUN)
  start(game, seed, mode)
  const grasp = japan || ['indy', 'mute', 'stalefish', 'melon', 'indy-turn'].includes(name)
  const moves: number[][] = []
  const trace = ['frame,metres,air,press,front,rear,normal,coiled,rebound,stored,work,grip,skid,spin,roll']
  tape.reset()
  const marks: Record<string, number> = {}
  const { at, finish, peak } = watch(name, marks, drill)
  const stop = turns.some((t) => t === name)
    ? name === 'rush'
      ? 424
      : 735
    : drill
      ? 512
      : lip
        ? 1640
        : name === 'wash'
          ? 1820
          : 780
  let seen = false,
    down = false
  for (let i = 0; i < stop; i++) {
    game.build(3)
    game.build(3)
    const h = game.hud
    let steer =
      name === 'wash' && i > 1200
        ? 1
        : lip && i > 0
          ? clamp(game.aim(13, true) * 3.2)
          : name === 'turn'
            ? 0.77 * (Math.sin(i / 41) > 0 ? 1 : -1)
            : 0
    let hold = (name === 'grab' && h.air > 0) || (grasp && i >= 1200 && h.air > 0.15 && h.air < 1.1) ? 1 : 0
    let fire =
      name === 'melon' && i === 2 * hz
        ? JUMP | SPIN_LEFT
        : lip
          ? i === 1203
            ? flag
            : 0
          : i === 344 && name !== 'wash' && name !== 'turn'
            ? JUMP | flag
            : 0
    if (swing && i > 1200 && h.air > 0) steer = h.air <= 0.17 ? 0 : h.air < 0.84 ? 1 : h.air < 1.21 ? -1 : 0
    if (japan && hold && h.air > 0.21) fire |= GRAB
    if (drill) [steer, hold, fire] = flatMove(drill, i, hz)
    game.frame(dt, steer, hold, fire, 1.6, 330, 1, drill || swing ? tape.at : undefined)
    if (drill || swing) moves.push([game.e.jp_record_steer(tape.at), hold, fire, game.e.jp_record_dt(tape.at)])
    else moves.push([steer, hold, fire])
    const m = game.motion(),
      now = game.hud
    if (drill) {
      trace.push(
        [
          i,
          now.metres,
          now.air,
          now.press,
          m[M.boot_front],
          m[M.boot_rear],
          m[M.normal],
          m[M.coiled],
          m[M.rebound],
          m[M.stored],
          m[M.work],
          m[M.grip],
          now.skid,
          now.spin,
          m[M.roll],
        ].join(','),
      )
      if (m[M.pop] > 0) marks.extend ??= i
      if (hold >= 2) marks.begin ??= i
      if (now.press > 0.85 && Math.abs(Math.cos(now.spin)) < 0.15) marks.side ??= i
      for (const [code] of game.events) {
        if (code === E.butter) marks.butter ??= i
        if (code === E.save) marks.save ??= i
      }
      if (now.press > 0.99 && m[M.normal] > 0) {
        if (m[M.centre] > 0) marks.nose ??= i
        else marks.tail ??= i
      }
      if (marks.begin && !hold && !now.air) marks.release ??= i
    }
    if (swing && i > 1200) {
      if (now.air > 0.72) marks.across ??= i
      if (now.air > 1.055) marks.unwind ??= i
    }
    if (japan && m[M.grip_kind] === 5 && now.air > 0) {
      if (m[M.grab] > 0.48) marks.reach ??= i
      if (m[M.held] > 0) marks.touch ??= i
      if (marks.touch && !hold) marks.open ??= i
    }
    if (grasp && m[M.held] > 0.18) marks.grip ??= i
    if (now.air > 0 && (!lip || i >= 1200)) {
      marks.air ??= i
      seen = true
    }
    if (seen && now.air === 0) marks.land ??= i
    if (now.tumble > 0) {
      marks.fall ??= i
      down = true
    }
    if (down && now.tumble <= 0) marks.up ??= i
    if (now.skid > 0) marks.skid ??= i
    if (now.lean < -0.7) marks.left ??= i
    if (now.lean > 0.7) marks.right ??= i
    at(i, m)
  }
  if (drill) {
    assert(!tape.moves && game.hud.how === (name === 'rush' ? FALL.wash : 0))
    writeFileSync(folder + '/' + name + '-board.csv', trace.join('\n') + '\n')
  } else if (name === 'short' || name === 'wash') assert(marks.up > marks.fall, 'Missing recovery in ' + name)
  else if (name !== 'turn') assert(marks.land > marks.air, 'Missing landing in ' + name)

  if (swing) {
    assert(marks.unwind > marks.across && marks.unwind < marks.land && !game.hud.skid && !game.hud.how)
    assert(tape.moves === null)
  }
  if (grasp) assert(marks.grip > marks.air && marks.grip < marks.land, 'No grip for ' + name)
  if (marks.air) marks.top = Math.round((marks.land + marks.air) / 2)
  captures.push({ name, mode, seed, marks, peak, moves })
  finish()
}

play('coast', 0, true)
play('front', FRONT, true)
play('back', BACK, true)
play('spin', SPIN_LEFT)
play('grab', 0)
play('indy', 0, true)
play('mute', SPIN_LEFT, true)
play('japan', 0, true)
play('shifty', 0, true)
play('indy-turn', 0, true)
play('japan-turn', 0, true)
play('stalefish', SPIN_RIGHT, true)
play('melon', 0, true)
play('short', BACK)
play('wash', 0)
play('turn', 0)
for (const name of flat) play(name, 0, false, 4242, name)
// A slide must agree with the rail on the page even when it ends in a fall.
for (const slide of slides) {
  const name = 'rail-' + slide
  const { path, moves, seed, mode, marks } = recordRail(game, tape, slide, hz)
  assert(tape.moves === null)
  writeFileSync(folder + '/' + name + '-board.csv', path.join('\n') + '\n')
  start(game, seed, mode)
  const { at, finish, peak } = watch(name, marks)
  for (const [i, [steer, hold, flags, time]] of moves.entries()) {
    game.build(6)
    game.frame(time, steer, hold, flags, 1.6, 330, 1)
    at(i, game.motion())
  }
  finish()
  captures.push({ name, mode, seed, marks, peak, moves })
}
function continuous(name: string, peaks: ReturnType<typeof watch>['peak']) {
  for (const [part, peak] of Object.entries(peaks)) {
    // One half a shin in a single 120 Hz picture is already a visible jump.
    assert(peak.v < hz * 0.393 * 0.5, name + ' ' + part + ' jumped at ' + peak.at)
    assert(peak.a < hz * hz * 0.393 * 0.5, name + ' ' + part + ' reversed at ' + peak.when)
  }
}
const feet = [0, FORWARD_STANCE, RIGHT_FOOT, RIGHT_FOOT + FORWARD_STANCE]
const alternatives = [...feet.slice(1), ...feet.map((f) => f + POWDER_BOARD)]
let changes = 0,
  steps = 0,
  fastest = 0
for (const scene of captures) {
  continuous(scene.name, scene.peak)
  if (!(scene.mode & RUN)) continue
  // Play the same inputs with the bindings turned and the other foot
  // first. The names on these bones refer to the unposed left foot first.
  for (const setup of alternatives) {
    start(game, scene.seed, scene.mode + setup)
    const drill = flat.find((f) => f === scene.name)
    // Changing the spring changes the time of the next landing.
    const marks: Record<string, number> = {}
    const { at, peak } = watch(scene.name, marks, drill, false)
    for (const [i, [steer, hold, flags, time = dt]] of scene.moves.entries()) {
      game.build(3)
      game.build(3)
      game.frame(time, steer, hold, flags, 1.6, 330, 1)
      const h = game.hud
      if (h.air) marks.air ??= i
      else if (marks.air) marks.land ??= i
      if (h.grind) marks.entry ??= i
      at(i, game.motion())
      steps++
    }
    if (drill === 'ollie' || drill === 'nollie' || drill === 'nudge') assert(marks.land > marks.air)
    if (scene.name.startsWith('rail-') && scene.marks.entry !== undefined)
      assert(marks.entry > 0, scene.name + ' missed the rail')
    continuous(scene.name + ' setup ' + setup, peak)
    fastest = Math.max(fastest, ...Object.values(peak).map((p) => p.v))
    changes++
  }
}
console.log('other stances', changes, 'frames', steps, 'fastest', fastest)

// Reuse the exact rounded frames behind the route assertions.
for (const name of banks) {
  const { path, ...capture } = recordBank(game, tape, name, hz)
  assert(capture.marks.post > capture.marks.gap)
  assert(tape.moves === null)
  writeFileSync(folder + '/' + name + '.csv', path.join('\n') + '\n')
  captures.push(capture)
  console.log(name, JSON.stringify(capture.summary))
}
writeFileSync(folder + '/poses.json', JSON.stringify({ hz, captures }) + '\n')
