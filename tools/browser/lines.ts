// Record once on the reference Wasm. Replay the rounded controls, including frame lengths.
// Keep a trace of both bodies over the same ground for frame-by-frame inspection.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  BACK,
  E,
  FALL,
  JUMP,
  LAB,
  LOCK,
  MOVE,
  PRACTICE,
  RIDING,
  RUN,
  TICK,
  U,
  load,
  type Game,
} from '../../src/engine/module'
import { Recorder } from '../../src/engine/recording'
import { boardAt, clamp, start } from '../../tests/ride'

const [baseline, output = 'tools/shots/lines'] = Bun.argv.slice(2)
const original = await Bun.file(baseline).arrayBuffer()
const candidate = await Bun.file('src/engine/japow.wasm').arrayBuffer()
const hash = (bytes: ArrayBuffer) => createHash('sha256').update(new Uint8Array(bytes)).digest('hex')
const ref = await load(original),
  next = await load(candidate)
const recorder = new Recorder(ref)
const record = {
  source: hash(original),
  target: hash(candidate),
  hz: 60,
  aspect: 1.6,
  far: 330,
  detail: 1,
  lines: [] as Line[],
}
mkdirSync(output, { recursive: true })

type Mark = Record<string, number>
type Line = {
  name: string
  mode: number
  seed: number
  marks: Mark
  controls: string
}

function position(g: Game, bone: number, x: number, y: number, z: number) {
  const b = g.uni
  return [0, 4, 8].map((r, k) => {
    const j = U.rider + 12 * bone + r
    return b[j] * x + b[j + 1] * y + b[j + 2] * z + b[j + 3] + b[U.org + k]
  })
}

function pose(g: Game) {
  const b = g.uni
  const p = [
    ...boardAt(g),
    ...position(g, 0, 0, 0.893, 0),
    ...position(g, 2, 0, 1.44, -0.01),
    ...position(g, 4, 0.401, 1.131, 0.015),
    ...position(g, 6, -0.401, 1.131, 0.015),
    ...position(g, 14, 0.532, 0.974, 0.178),
    ...position(g, 15, -0.532, 0.974, 0.178),
    ...position(g, 11, 0.26, 0, 0),
    ...position(g, 12, -0.26, 0, 0),
    ...[0, 1, 2].map((k) => b[U.eye + k] + b[U.org + k]),
    ...b.subarray(U.basis, U.basis + 12),
    ...b.subarray(U.sky, U.sky + 16),
  ]
  assert(p.every(Number.isFinite), 'Non-finite pose')
  return p
}

// Sample the surface of the trailing glove. Its wrist can be a palm's width from the edge.
function glove(game: Game) {
  const { v, verts } = game.body(0)
  const points: [number, number, number][] = []
  for (let i = 0; i < verts * 15; i += 15) {
    if (v[i + 6] === 3 && v[i + 10] === 15) points.push([v[i], v[i + 1], v[i + 2]])
  }
  assert(points.length)
  return () => {
    const b = game.uni,
      deck = boardAt(game)
    let gap = Infinity
    for (const [x, y, z] of points) {
      const p = position(game, 15, x, y, z)
      const [along, above, across] = [0, 1, 2].map((j) =>
        p.reduce((d, r, k) => d + (r - deck[k]) * b[U.rider + 16 * 12 + k * 4 + j], 0),
      )
      if (Math.abs(along) > 0.15) continue
      const edge = 0.1255 + 0.0245 * (along / 0.6) ** 2
      const top = 0.004 * (1 - Math.abs(along) / 0.555)
      gap = Math.min(gap, Math.hypot(across - edge, above - clamp(above, top - 0.0115, top)))
    }
    return gap
  }
}
const referenceGap = glove(ref),
  candidateGap = glove(next)

function step(g: Game, dt: number, steer: number, down: number, flags: number, at?: number) {
  g.build(3)
  g.build(3)
  g.frame(dt, steer, down, flags, record.aspect, record.far, record.detail, at)
}

function recordLine(name: string, seed: number) {
  const skid = ['save', 'wash', 'catch'].includes(name)
  const jump = ['grab', 'flip'].includes(name)
  const mode = skid ? LAB + RIDING : name === 'rail' || name === 'mountain' ? PRACTICE : RUN + PRACTICE
  const marks: Mark = {}
  recorder.reset()
  start(ref, seed, mode)
  let begin = -1,
    end = 60 * (name === 'mountain' ? 600 : 250),
    direction = 1,
    sent = false
  let lastZone = -1,
    from = 0
  for (let i = 0; i < end; i++) {
    const h = ref.hud
    let steer = 0,
      hold = 0,
      flags = 0
    if (i > 0) {
      if (skid) {
        if (i < 600) {
          direction = h.u > 0 ? -1 : 1
          steer = clamp((clamp(-h.u * 0.06, -0.8, 0.8) - h.dir) * 2, -0.5, 0.5)
        } else {
          steer = direction
          if (marks.skid !== undefined) {
            if (name === 'save' && i >= marks.skid + 15) steer = 0
            if (name === 'catch' && i >= marks.skid + 9) steer = -direction
          }
          if (i === 600) marks.load = i
        }
      } else if (name === 'mountain') {
        steer = ref.guide()
        if (h.zone !== lastZone) {
          lastZone = h.zone
          from = h.metres
        }
        const into = h.metres - from
        if (into > 110 && marks['zone' + h.zone] === undefined) marks['zone' + h.zone] = i
        if (h.zone === 5 && into > 170 && h.metres > 4500 && marks.night === undefined) {
          marks.night = i
          end = i + 25
        }
      } else if (name === 'rail') {
        if (h.grind > 0 && begin < 0) {
          marks.entry = begin = i
          end = i + 100
        }
        steer = begin < 0 ? ref.guide() : i - begin < 5 ? 0 : 1
      } else {
        const ready = h.metres > (jump ? 200 : name === 'powder' ? 262 : 30) && !h.air && h.tumble <= 0
        if (begin < 0 && ready && (!jump || (h.chunk === 4 && h.world % 60 > 27))) {
          marks.start = begin = i
          end = i + (jump ? 195 : 130)
        }
        if (begin < 0) steer = clamp(ref.aim(13, true) * 3.2)
        else if (jump) {
          if (i - begin === 19 && h.air === 0) flags = JUMP
          if (h.air > 0.03 && !sent) {
            sent = true
            marks.takeoff = i
            if (name === 'flip') flags = BACK
          }
          if (name === 'grab' && h.air > 0 && h.air < 0.82) hold = 1
        } else {
          const n = name === 'short' ? 18 : 57
          steer = (name === 'heel' ? -1 : 1) * (i - begin < n ? 0.85 : -0.85)
          if (i - begin === n - 1) marks.apex = i
        }
      }
    }
    step(ref, 1 / record.hz, steer, hold, flags, recorder.at)
    const p = ref.hud
    const event = (code: number) => ref.events.some((e) => e[0] === code)
    if (skid) {
      if (event(E.skid)) marks.skid ??= i
      if (event(E.save)) marks.save ??= i
      if (p.how === FALL.wash) marks.wash ??= i
      if (p.how === FALL.edge) marks.catch ??= i
      if (marks[name] !== undefined) end = Math.min(end, i + 45)
      assert(i < 900, 'Missing ' + name)
    } else if (jump && sent) {
      if (p.air > 0.3 && name === 'grab') {
        // One centimetre is the spacing of the glove mesh.
        if (referenceGap() < 0.01) marks.grab ??= i
      }
      if (Math.abs(p.flip) > 3 && name === 'flip') marks.flip ??= i
      if (p.air === 0) {
        marks.landing ??= i
        end = Math.min(end, i + 30)
      }
    } else if (name === 'rail' && begin >= 0) {
      if (p.grind > 0.2 && Math.abs(p.spin) > 1.15) marks.slide ??= i
      if (!p.grind) marks.off ??= i
    } else if (i > marks.apex && p.lean * steer >= 0) {
      marks.change ??= i
      end = Math.min(end, i + 28)
    }
  }
  const required = skid
    ? ['load', 'skid', name]
    : jump
      ? ['takeoff', name, 'landing']
      : name === 'rail'
        ? ['entry', 'slide', 'off']
        : name === 'mountain'
          ? [...Array.from({ length: 9 }, (_, i) => 'zone' + i), 'night']
          : ['start', 'apex', 'change']
  for (const key of required) assert(Object.hasOwn(marks, key), `Missing ${name} ${key}`)
  const bytes = recorder.moves
  assert(bytes)
  return { name, seed, mode, marks, controls: Buffer.from(bytes).toString('base64') }
}

function compare(line: Line) {
  const { name, mode, seed, marks } = line
  const bytes = Buffer.from(line.controls, 'base64')
  for (const g of [ref, next]) start(g, seed, mode)
  const clips = []
  const moments = Object.values(marks)
  for (let i = 0; i < bytes.length; i += MOVE) {
    for (const g of [ref, next]) {
      step(g, bytes.readUInt16LE(i) / TICK, bytes.readInt8(i + 2) / LOCK, bytes[i + 3] & 3, bytes[i + 3] >> 2)
    }
    const frame = i / MOVE
    assert.deepEqual(next.hud, ref.hud, 'Readout changed in ' + name + ' at ' + frame)
    assert.deepEqual(next.events, ref.events, 'Events changed in ' + name + ' at ' + frame)
    if (!moments.some((t) => Math.abs(t - frame) <= 48)) continue
    const a = pose(ref),
      b = pose(next)
    assert.deepEqual(b.slice(0, 3), a.slice(0, 3), 'Board moved')
    assert.deepEqual(b.slice(21, 27), a.slice(21, 27), 'Boot slipped')
    if (frame === marks.grab) assert(candidateGap() < 0.01, 'Missed the recorded grab')
    clips.push([frame, ref.hud, a, b])
  }
  writeFileSync(output + '/' + name + '.json', JSON.stringify(clips) + '\n')
  console.log(name, bytes.length / MOVE, 'frames', JSON.stringify(marks))
}

for (const name of ['short', 'long', 'heel', 'powder', 'grab', 'flip', 'rail', 'save', 'wash', 'catch', 'mountain']) {
  const line = recordLine(name, 4242)
  compare(line)
  record.lines.push(line)
}
writeFileSync(output + '/recordings.json', JSON.stringify(record, null, 2) + '\n')
