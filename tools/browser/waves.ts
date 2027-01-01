// Compare every tick of a ranked run, including events, with the old module.
// Ride the same set of mountains under the practice rules. Keep a second
// pass with recovery separate, so going through a fence can never count.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  BANK_LINE,
  BACK,
  E,
  FALL,
  JUMP,
  OVER,
  PRACTICE,
  RAIL_LINE,
  RIDING,
  RUN,
  TRAINING,
  U,
  load,
  type Game,
  type Readout,
} from '../../src/engine/module'
import { Recorder } from '../../src/engine/recording'
import { clamp, dice, start, type Move } from '../../tests/ride'

const [baseline, output = 'tools/shots/waves'] = Bun.argv.slice(2)
const before = await Bun.file(baseline).arrayBuffer()
const after = await Bun.file('src/engine/japow.wasm').arrayBuffer()
const digest = (bytes: ArrayBuffer) => createHash('sha256').update(new Uint8Array(bytes)).digest('hex')
const ref = await load(before),
  current = await load(after)
const tape = new Recorder(ref),
  local = new Recorder(current),
  thumbs = new Recorder(current)
mkdirSync(output, { recursive: true })
// See chunks_tests.blood. A twelfth wave brings back the bowl and then the pipe.
const mountains = [4242, 285529, 763983, 1581985, 123472, 254661, 300963, 1504815, 3233423]
// The six orders of the old gates game, including its pillow field.
const laps = [30868, 7717, 4242, 84887, 38585, 131189]
const styles = ['careful', 'fast', 'erratic'] as const
const failures = ['none']
for (const [name, code] of Object.entries(FALL)) failures[code] = name
type Style = (typeof styles)[number]

function driver(g: Game, seed: number, style: Style, lap: boolean) {
  const lag: number[] = [],
    r = dice(seed)
  let drift = 0,
    held = 0,
    pulse = 0
  return (h: Readout, frame: number): Move => {
    if (!frame) return [0, 0, 0]
    const safe = style === 'careful',
      late = style === 'erratic'
    const line = lap ? g.guide() : g.aim(h.speed * (safe ? 0.75 : 0.7), !safe) * (safe ? 2.6 : 3)
    if (safe) return [lap ? line : clamp(line, -0.6, 0.6), 0, 0]
    lag.push(line)
    drift = drift * 0.985 + (r() - 0.5) * (late ? 0.08 : 0.02)
    let turn = clamp((lag.length > (late ? 12 : 3) ? lag.shift()! : 0) + drift)
    let action = 0
    if (late) {
      // A missed change of edge, a hard reversal or a flip off the flat.
      if (--held <= 0 && r() < 0.002) {
        pulse = r() > 0.5 ? 1 : -1
        held = 22 + Math.floor(r() * 95)
        if (r() < 0.25) action = JUMP | BACK
      }
      if (held > 0) turn = pulse
      if (h.skid > 0.15 && held > 0 && held < 22 && pulse < 0) turn = -pulse
    }
    if (!late || held <= 0) {
      if (h.skid) turn = 0
      else if (h.wear > 0.85) turn = clamp(turn, -0.6, 0.6)
    }
    return [turn, 0, action]
  }
}

const steady = (n: number) => Number(n.toFixed(5))
type Check = {
  frame: number
  chunk: number
  zone: number
  metres: number
  speed: number
  flock: number
  score: number
  catches: number
  skid: number
  saves: number
  falls: string[]
  gates: number
  risky: number
  grind: number
  air: number
}
const checkpoint = (frame: number, h: Readout): Check => ({
  frame,
  chunk: h.chunk,
  zone: h.zone,
  metres: steady(h.metres),
  speed: steady(h.speed),
  flock: h.flock,
  score: steady(h.score),
  catches: 0,
  skid: 0,
  saves: 0,
  falls: [],
  gates: 0,
  risky: -1,
  grind: 0,
  air: 0,
})

function compare(a: Game, b: Game, index: number, label: string) {
  const ua = a.uni,
    ub = b.uni
  // Board, joints, lights and camera may change. The readout and every
  // code, detail and point value must agree exactly.
  for (let i = 0; i < 40; i++)
    if (ua[U.hud + i] !== ub[U.hud + i])
      assert.fail(label + ' ' + index + ' readout ' + i + ' ' + ua[U.hud + i] + ' ' + ub[U.hud + i])
  if (ua[U.hud + 11]) assert.deepEqual(a.events, b.events, label + ' ' + index)
}

let rankedSteps = 0,
  lapSteps = 0
function ride(seed: number, style: Style, mode: number) {
  const lap = !(mode & RUN),
    practice = !!(mode & TRAINING),
    recovery = (mode & 7) === PRACTICE
  const label = [lap ? 'gates' : practice ? 'practice' : 'ranked', seed, style, mode].join('-')
  const g = practice ? current : ref
  start(g, seed, mode)
  if (!practice) start(current, seed, mode)
  tape.reset()
  local.reset()
  thumbs.reset()
  const give = driver(g, seed, style, lap),
    checks: Check[] = []
  const end = lap ? 4480 : 48 * 60
  let h = g.hud,
    frame = 0,
    speed = 0,
    flock = 0,
    n = 0,
    peak = 0,
    great = 0
  for (; frame < 60 * (lap ? 580 : 360); frame++) {
    const [steer, hold, flags] = give(h, frame)
    g.prepare()
    if (practice) thumbs.take(1 / 60, steer, hold, flags)
    g.frame(1 / 60, steer, hold, flags, 0.46, 300, 1, practice ? local.at : tape.at)
    if (!practice) {
      current.prepare()
      current.frame(1 / 60, steer, hold, flags, 1.6, 330, 0.7, local.at)
      compare(g, current, frame, label)
      if (lap) lapSteps++
      else rankedSteps++
    }
    h = g.hud
    assert(Number.isFinite(h.score + h.speed + h.metres + h.u + h.ground + h.air + h.grind))
    if (h.mode !== OVER) {
      speed += h.speed
      flock += h.flock
      n++
      peak = Math.max(peak, h.speed)
    }
    if (!frame) checks.push(checkpoint(frame, h))
    const last = checks.at(-1)!
    last.grind = Math.max(last.grind, h.grind)
    last.air = Math.max(last.air, h.air)
    for (const [event, a, b] of g.events) {
      if (event === E.line && !lap) {
        // A tight turn can take the board back uphill across a boundary.
        assert.equal(Math.floor(h.metres / 60), checks.length, label + ' repeated or missed a line')
        assert.equal(last.chunk, a, label)
        last.risky = b
      }
      if (event === E.bird) last.catches++
      if (event === E.skid) last.skid++
      if (event === E.save) last.saves++
      if (event === E.gate) last.gates++
      if (event === E.great) great = frame
      if (event === E.crash) last.falls.push(failures[h.how])
    }
    if (lap ? last.zone !== h.zone : last.risky !== -1) checks.push(checkpoint(frame, h))
    if (h.metres >= end || (h.mode === OVER && h.clock > 0.75)) break
  }
  const bytes = practice ? thumbs.moves : tape.moves
  assert(bytes)
  if (practice) assert.equal(local.moves, null)
  else assert.deepEqual(local.moves, bytes)
  if (!practice && !lap) {
    const a = ref.replay(seed, mode, bytes)
    const b = current.replay(seed, mode, bytes)
    assert.deepEqual(a, b, label)
    assert.equal(b.frames, bytes.length / 4)
    assert.equal(b.score, h.score)
    assert.equal(b.metres, h.metres)
    assert.equal(b.flock, h.best)
    assert.equal(b.how, h.how)
    assert.equal(b.ended, h.mode === OVER)
  }
  if (recovery) assert(h.metres >= end, label + ' stopped at ' + h.metres)
  writeFileSync(output + '/' + label + '.bin', bytes)
  return {
    label,
    seed,
    mode,
    style,
    lap,
    practice,
    recovery,
    frames: bytes.length / 4,
    complete: h.metres >= end,
    metres: steady(h.metres),
    speed: steady(speed / n),
    peak: steady(peak),
    flock: steady(flock / n),
    best: h.best,
    points: steady(h.score),
    great,
    how: failures[h.how],
    checks,
  }
}

const rides: ReturnType<typeof ride>[] = []
const next = (seed: number, style: Style, mode: number) => {
  const run = ride(seed, style, mode)
  rides.push(run)
  console.log(
    run.label,
    run.frames,
    run.metres,
    run.how,
    run.speed,
    run.best,
    Math.floor(run.points),
    run.checks.filter((c) => c.grind > 0).length,
  )
  return run.complete
}
for (const style of styles) {
  for (const seed of mountains) {
    next(seed, style, RIDING + RUN)
    if (!next(seed, style, RIDING + RUN + TRAINING)) next(seed, style, PRACTICE + RUN + TRAINING)
  }
  for (const opening of [BANK_LINE, RAIL_LINE]) {
    const mode = RUN + TRAINING + opening
    if (!next(4242, style, RIDING + mode)) next(4242, style, PRACTICE + mode)
  }
  for (const seed of laps) next(seed, style, PRACTICE)
}
writeFileSync(
  output + '/rides.json',
  JSON.stringify({ before: digest(before), after: digest(after), rankedSteps, lapSteps, rides }),
)
const stats = []
for (const style of styles) {
  const same = rides.filter((r) => r.style === style)
  const long = same.filter((r) => r.practice && r.complete)
  const strict = same.filter((r) => r.practice && !r.recovery)
  const old = same.filter((r) => r.lap)
  const pairs = (rows: typeof rides, field: 'zone' | 'chunk') => {
    const seen = new Set<string>()
    for (const row of rows) {
      const list = row.checks.slice(0, field === 'chunk' ? 48 : undefined)
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1][field],
          b = list[i][field]
        if (a !== b) seen.add(a + '>' + b)
      }
    }
    return [...seen].sort()
  }
  const zones = pairs(long, 'zone'),
    transitions = pairs(long, 'chunk')
  const routes = new Set(old.map((r) => r.checks.map((c) => c.zone).join('')))
  const paths = old.flatMap((r) => r.checks.map((c) => c.zone))
  const withRecovery = Object.fromEntries(
    failures.slice(1).map((why) => [
      why,
      long
        .flatMap((r) => r.checks)
        .flatMap((c) => c.falls)
        .filter((f) => f === why).length,
    ]),
  )
  const all = strict.flatMap((r) => r.checks)
  const counts = Array.from({ length: 8 }, (_, k) => {
    const of = all.filter((c) => c.chunk === k && c.risky >= 0)
    return {
      kind: k,
      count: of.length,
      caught: of.filter((c) => c.risky === 1).length,
      onSteel: of.filter((c) => c.grind > 0).length,
    }
  })
  const totals = {
    style,
    zones,
    transitions,
    routes: [...routes],
    old: pairs(old, 'zone'),
    withRecovery,
    falls: Object.fromEntries(failures.slice(1).map((why) => [why, strict.filter((r) => r.how === why).length])),
    counts,
    strict: strict.length,
    reached: strict.filter((r) => r.great > 0).length,
    complete: strict.filter((r) => r.complete).length,
    speed: steady(strict.reduce((n, r) => n + r.speed, 0) / strict.length),
    flock: steady(strict.reduce((n, r) => n + r.flock, 0) / strict.length),
    saves: all.reduce((n, c) => n + c.saves, 0),
    skids: all.reduce((n, c) => n + c.skid, 0),
  }
  stats.push(totals)
  console.log(
    style,
    totals.zones.length,
    totals.transitions.length,
    totals.old.length,
    totals.complete,
    totals.falls,
    totals.speed,
    totals.flock,
    totals.skids,
    totals.saves,
  )
  assert.equal(long.length, 11)
  assert.equal(transitions.length, 56)
  assert.equal(routes.size, 6)
  assert.equal(new Set(paths).size, 9)
  assert.equal(zones.length, 10)
  assert.equal(totals.old.length, 25)
  if (style === 'careful') {
    assert.equal(totals.complete, totals.strict)
    assert.equal(totals.skids, 0)
    assert.equal(totals.reached, totals.strict)
  }
  if (style === 'fast') {
    assert(counts.every((c) => c.caught > 0))
    assert(totals.reached > 0 && totals.flock > 0)
  }
  if (style === 'erratic') {
    assert(Object.values(totals.falls).every((n) => n > 0))
    assert(totals.saves > 0 && totals.skids >= totals.saves)
  }
}
writeFileSync(output + '/summary.json', JSON.stringify({ rankedSteps, lapSteps, stats }, null, 2))
console.log(rankedSteps, 'ranked steps and', lapSteps, 'gates steps alike')
