// Record anonymously, inspect, swap the sides, inspect again, then reveal.
// From the repository root, after lines.ts and joints.ts:
//
//   node tools/browser/review.mjs capture /tmp/review tools/shots
//   node tools/browser/review.mjs swap /tmp/review
//   node tools/browser/review.mjs reveal /tmp/review
//
// Review first and second in order. Complete observations.json inside
// each before going on. Keep the clips and traces outside version control.
import assert from 'node:assert/strict'
import { PRACTICE, RUN, CONTACT } from '../../src/engine/layout.gen.ts'
import { execFileSync } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { checked, compareBoard, judgement } from './rounds.ts'
import { join, resolve } from 'node:path'
import { players, chrome, digest } from './players.mjs'
import { film, tape } from './film.mjs'

const read = async (path) => JSON.parse(await readFile(path, 'utf8'))
const seal = async (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
const fileHash = async (path) => digest(await readFile(path))
function shuffle(array) {
  const out = array.slice()
  for (let n = out.length; n > 1; n--) {
    const j = randomInt(n)
    ;[out[n - 1], out[j]] = [out[j], out[n - 1]]
  }
  return out
}

const ff = (...args) =>
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', ...args], { stdio: ['ignore', 'ignore', 'pipe'] })
function probe(path) {
  // Decode every frame. A stream header alone misses an incomplete file.
  const log = execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-xerror',
      '-i',
      path,
      '-map',
      '0',
      '-fps_mode',
      'passthrough',
      '-f',
      'framecrc',
      '-',
    ],
    { encoding: 'utf8' },
  )
  assert.deepEqual(log.match(/^#media_type .*$/gm), ['#media_type 0: video'])
  const [, width, height] = log.match(/^#dimensions 0: (\d+)x(\d+)/m)
  const [, hz] = log.match(/^#tb 0: 1\/(\d+)/m)
  const frames = log.split('\n').filter((l) => l.startsWith('0,'))
  for (const [i, row] of frames.entries()) assert.deepEqual(row.split(',').slice(1, 4).map(Number), [i, i, 1])
  return { width: +width, height: +height, frames: frames.length, hz: +hz }
}

function pair(a, b, out, n, hz) {
  const left = probe(a),
    right = probe(b)
  assert.deepEqual(left, right, 'Different clip sizes or durations')
  assert.equal(left.frames, n)
  assert.equal(left.hz, hz)
  // A single stream keeps both frames together even when seeking.
  ff(
    '-i',
    a,
    '-i',
    b,
    '-filter_complex',
    '[0:v][1:v]hstack=inputs=2',
    '-an',
    '-vcodec',
    'libx264',
    '-preset',
    'veryfast',
    '-threads',
    '4',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '12',
    '-colorspace',
    'bt709',
    '-movflags',
    '+faststart',
    out + '.mp4',
  )
  const joined = probe(out + '.mp4')
  assert.deepEqual(joined, { ...left, width: 2 * left.width })
  const marks = Array.from({ length: 8 }, (_, i) => Math.round((i * (n - 1)) / 7))
  const choose = marks.map((i) => 'eq(n\\,' + i + ')').join('+')
  const tile = left.height > left.width ? '4x2' : '2x4'
  ff(
    '-i',
    out + '.mp4',
    '-vf',
    'select=' +
      choose +
      ',scale=' +
      Math.min(2 * left.width, left.height > left.width ? 540 : 1152) +
      ':-2,tile=' +
      tile +
      ':padding=4:color=0x172648',
    '-frames:v',
    '1',
    out + '.png',
  )
  return marks
}

async function present(dir, sets, order, turn) {
  const dest = join(dir, turn)
  await mkdir(dest)
  const list = []
  for (const [i, s] of order.entries()) {
    const item = sets[s.index]
    const letter = String(i + 1).padStart(2, '0')
    const [left, right] = s.swap ? [item.b, item.a] : [item.a, item.b]
    const movie = (id) => join(dir, '.trace', id, 'play.mp4')
    const file = join(dest, letter)
    const sheet = pair(movie(left), movie(right), file, item.frames, item.hz)
    list.push({
      clip: letter,
      frames: item.frames,
      hz: item.hz,
      sheet,
      question: item.question,
      sha256: await fileHash(file + '.mp4'),
    })
  }
  await seal(join(dest, 'clips.json'), list)
  await seal(
    join(dest, 'observations.json'),
    list.map(({ clip }) => ({ clip, prefer: '', observed: '', moments: {}, concerns: [] })),
  )
  console.log(turn, list.length, 'pairs. Use zero-based frame numbers. Record left, right, same or neither.')
}

async function answers(dir, turn) {
  const dest = join(dir, turn)
  const clips = await read(join(dest, 'clips.json'))
  const rows = await read(join(dest, 'observations.json'))
  assert.equal(rows.length, clips.length)
  for (const [i, { clip, frames, sha256 }] of clips.entries()) {
    assert.equal(await fileHash(join(dest, clip + '.mp4')), sha256)
    checked(rows[i], clip, frames)
  }
  return rows
}

// The new board accelerates at a different rate. Approach the same
// patch at the same speed, then compare the frame where lean changes sign.
// Steering is in 127ths of full travel. Both inputs stay with the clips.
function approach(current) {
  const [first, hold, into, edge, flat] = current ? [373, 39, 0, 122, 422] : [285, 36, 20, 99, 332]
  const moves = Array.from({ length: flat + 69 }, (_, i) => {
    const stick = i < first - 65 ? 0 : i < first - 18 ? into : i < first ? 0 : i < first + hold ? edge : -edge
    return [stick / 127, 0, 0]
  })
  return {
    hz: 60,
    mode: PRACTICE + RUN + (current ? CONTACT : 0),
    seed: 4242,
    moves,
    marks: { first, release: first + hold, flat },
  }
}

// Preserve the first season's physics for the matched lens. For the
// current contact model keep both the input times and an event match.
function cases(lines, joints) {
  const paths = []
  const add = (name, line, first, last, question, test = 'locked', width = 960, height = 600) => {
    assert(first >= 0 && last < line.moves.length)
    paths.push({ name, line, first, last, test, width, height, question })
  }
  const turn =
    'Which edge takes the load, and when does the board release? Look for an elbow or a knee changing sides suddenly.'
  const hold = 'When can you see the glove meet the edge? Check the free hand and the return to a landing stance.'
  const gap =
    'When can you choose a line through the next gap? Check for lost contrast, a blocked exit or a jump in the light.'
  add('short', tape(lines, 'short'), 111, 183, turn)
  add('long', tape(lines, 'long'), 116, 223, turn)
  add('heel', tape(lines, 'heel'), 116, 223, turn, 'locked', 390, 844)
  add(
    'powder',
    tape(lines, 'powder'),
    846,
    955,
    'When does spray leave the edge, and does it hide the next line? Check for a cloud travelling with the rider.',
  )
  add('grab', tape(lines, 'grab'), 1288, 1401, hold)
  add(
    'flip',
    tape(lines, 'flip'),
    1294,
    1404,
    'When does the rider come out of the rotation? Check the board, the landing and the patch of snow under the feet.',
  )
  add(
    'rail',
    tape(lines, 'rail'),
    2699,
    2817,
    'When can you see the approach and the end of the rail? Does the rider stay on top until the exit?',
  )
  add(
    'skid',
    tape(lines, 'save'),
    582,
    739,
    'When does the skid start and when does the edge hold again? Check which end of the board moves first.',
  )
  const mountain = tape(lines, 'mountain')
  add('trees', mountain, mountain.marks.zone1 - 77, mountain.marks.zone1 + 30, gap)
  add('night', mountain, mountain.marks.night - 90, mountain.marks.night + 20, gap)
  // These two runs have not supplied the earlier calibration frames.
  for (const [seed, direction, half] of [
    [462703, 1, 55],
    [861923, -1, 48],
  ]) {
    const moves = Array.from({ length: 310 }, (_, i) => [
      i < 141 ? 0 : direction * (Math.floor((i - 141) / half) % 2 ? -0.89 : 0.89),
      0,
      0,
    ])
    add(
      'fresh-' + seed,
      { hz: 60, mode: PRACTICE + RUN, seed, moves, marks: { start: 141, turn: 141 + half } },
      122,
      271,
      turn,
    )
  }
  const linked = {
    hz: 60,
    mode: PRACTICE + RUN,
    seed: 4242,
    marks: { start: 154 },
    moves: Array.from({ length: 310 }, (_, i) => [i < 154 ? 0 : Math.floor((i - 154) / 63) % 2 ? -0.92 : 0.92, 0, 0]),
  }
  add('touch', linked, 138, 290, turn, 'live', 390, 844)
  const runIn = approach(false)
  add('matched', runIn, runIn.marks.flat - 63, runIn.marks.flat + 56, turn, 'matched', 390, 844)
  for (const name of ['japan', 'melon', 'indy', 'stalefish', 'mute']) {
    const { moves, marks, seed, mode } = joints.captures.find((x) => x.name === name)
    add(
      name,
      { moves, mode, seed, marks, hz: joints.hz },
      marks.air - 18,
      marks.land + 20,
      hold,
      'chase',
      ...({ japan: [844, 390], melon: [390, 844] }[name] ?? [960, 600]),
    )
  }
  for (const name of ['rail-across', 'rail-pop', 'rail-hang', 'rail-late', 'rail-held']) {
    const { moves, marks, seed, mode } = joints.captures.find(
      (x) => x.name === (name === 'rail-held' ? 'rail-hang' : name),
    )
    const inputs = name === 'rail-held' ? moves.map((m, i) => (i > marks.exit ? [1, ...m.slice(1)] : m)) : moves
    add(
      name,
      { moves: inputs, mode, seed, marks, hz: joints.hz },
      marks.approach - 12,
      marks.land + 20,
      'Does the rider stay over the rail? Watch how the board comes off the end, how it meets the snow and when it starts to turn.',
      'chase',
    )
  }
  return paths
}

const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]))
function same(a, b, lock) {
  assert.equal(a.input, b.input, 'The recorded movements changed')
  assert.equal(a.rows.length, b.rows.length)
  let fall
  let longest = 0,
    shortest = Infinity
  for (const [i, x] of a.rows.entries()) {
    const y = b.rows[i]
    assert.equal(x.i, y.i)
    for (const name of ['metres', 'speed', 'clock', 'air', 'skid', 'grind', 'zone'])
      assert.equal(x[name], y[name], 'Different ' + name + ' on ' + x.i)
    const metres = compareBoard(x, y, lock)
    if (!lock && x.tumble > 0 && (!fall || metres > fall.metres)) fall = { frame: i, move: x.i, metres }
    assert(dist(x.sky.slice(0, 4), y.sky.slice(0, 4)) < 0.0001, 'Sun moved')
    if (lock) {
      assert(dist(x.eye, y.eye) < 0.001 && dist(x.basis, y.basis) < 0.0001, 'Different cameras')
      assert(dist(x.picture.board, y.picture.board) < 0.01, 'Different projections')
    }
    const ratio = x.boardLength / y.boardLength
    longest = Math.max(longest, ratio)
    shortest = Math.min(shortest, ratio)
  }
  return { ratio: { shortest, longest }, fall }
}

function crossing(a, b) {
  // The rider's lean changes sign between two turns. The ankles can
  // have put the board on its new edge a few frames earlier.
  const change = (t) =>
    t.rows.findIndex(
      (x, i, rows) => i > 0 && rows[i - 1].lean > 0 && x.lean <= 0 && rows.slice(0, i).some((y) => y.lean > 1),
    )
  const i = change(a),
    j = change(b)
  assert(i > 0 && j > 0, 'Missing change of lean')
  const x = a.rows[i],
    y = b.rows[j]
  assert(
    x.groom > 0.92 &&
      y.groom > 0.92 &&
      x.zone === y.zone &&
      !x.air &&
      !y.air &&
      !x.skid &&
      !y.skid &&
      !x.tumble &&
      !y.tumble,
  )
  const delta = {
    speed: Math.abs(x.speed - y.speed),
    across: Math.abs(x.x - y.x),
    downhill: Math.abs(x.z - y.z),
    heading: Math.abs(x.dir - y.dir),
  }
  return { i, j, from: x.i, to: y.i, delta }
}

// Preserve each input file, each draw and its lens separately. The
// order file and trace stay out of both review folders.
async function capture(dir, fixtures, base, prior, selection = []) {
  const lines = await read(join(fixtures, 'lines/recordings.json'))
  const joints = await read(join(fixtures, 'joints/poses.json'))
  const slate = cases(lines, joints).filter((x) => !selection.length || selection.includes(x.name))
  assert(slate.length && (!selection.length || slate.length === selection.length), 'Unknown comparison')
  await mkdir(dir)
  const hidden = join(dir, '.trace')
  await mkdir(hidden)
  const [old, now] = await players(hidden, base, { study: true })
  assert.equal(lines.source, old.record.module, 'Use recordings from the baseline')
  assert.equal(lines.target, now.record.module, 'Rerun lines.ts with the current ride')
  const before = slate.some((x) => x.test === 'chase') ? (await players(hidden, prior, { study: true }))[0] : null
  const sets = []
  const browser = await chrome()
  try {
    for (const [k, p] of slate.entries()) {
      const { name, line, first, last, width, height, question, test } = p
      const frames = last - first + 1,
        hz = line.hz
      const caption = { name, frames, hz, question, test }
      const a = name + '-a',
        b = name + '-b'
      const make = async (id, build, input, at, reference = null, count = frames) => {
        const source = join(hidden, id)
        const trace = await film(browser, build, source, input, at, at + count - 1, width, height, reference)
        await seal(join(source, 'input.json'), input)
        return trace
      }
      if (test === 'matched') {
        const to = approach(true)
        const right = await make(b, now, to, to.marks.flat - 63)
        const left = await make(a, old, line, first)
        const point = crossing(left, right)
        assert.equal(point.i, 63)
        assert.equal(point.j, 63)
        const { speed, across, downhill } = point.delta
        assert.equal(left.seed, right.seed)
        assert(speed < 0.05 && Math.hypot(across, downhill) < 0.05, 'Different speed or ground')
        assert(point.delta.heading < 0.01, 'Different heading')
        sets.push({ ...caption, a, b, point })
        console.log(k + 1, 'of', slate.length, 'captured')
        continue
      }
      const current = test === 'live' ? { ...line, mode: line.mode | CONTACT } : line
      const right = await make(b, now, current, first)
      const left = await make(a, test === 'chase' ? before : old, line, first, test === 'locked' ? right : null)
      assert.equal(left.input, right.input)
      if (test === 'live') {
        const point = crossing(left, right)
        sets.push({ ...caption, a, b, point })
        const start = Math.min(point.i, point.j)
        const end = Math.min(frames - point.i, frames - point.j)
        const count = start + end
        const aa = a + '-aligned',
          bb = b + '-aligned'
        await make(aa, old, line, point.from - start, null, count)
        await make(bb, now, current, point.to - start, null, count)
        sets.push({ ...caption, name: name + '-aligned', frames: count, a: aa, b: bb, point, test: 'crossing' })
      } else {
        sets.push({ ...caption, a, b, ...same(left, right, test === 'locked') })
      }
      if (name === 'long') {
        // Hold one real view through the pressure change. The board
        // travels forward in both clips while the landscape stands still.
        const offset = 30,
          count = 24
        const frame = right.rows[offset]
        const ref = { meta: { warm: right.meta.warm.map(() => frame) }, rows: Array(count).fill(frame) }
        const aa = a + '-fixed',
          bb = b + '-fixed'
        const x = await make(aa, old, line, first + offset, ref, count)
        const y = await make(bb, now, current, first + offset, ref, count)
        sets.push({
          ...caption,
          name: 'stationary',
          frames: count,
          a: aa,
          b: bb,
          question: 'Watch the glove, elbow and stance in a fixed view. Does the tracked edge stay in the snow?',
          ...same(x, y, true),
          test: 'still',
        })
      }
      console.log(k + 1, 'of', slate.length, 'captured')
    }
  } finally {
    await browser.close()
  }
  const trial = sets[randomInt(sets.length)]
  const sameClip = randomInt(2) ? trial.a : trial.b
  const { frames, hz, question } = trial
  sets.push({ frames, hz, question, name: 'repeat', a: sameClip, b: sameClip, test: 'control' })
  const first = shuffle(sets.map((_, index) => ({ index, swap: !!randomInt(2) })))
  const second = shuffle(first.map(({ index, swap }) => ({ index, swap: !swap })))
  const plan = { sets, first, second }
  await seal(join(hidden, 'order.json'), plan)
  await present(dir, sets, first, 'first')
}

async function act() {
  const [step, folder, fixtures = 'tools/shots', base = '6ca4f45', prior = '311fef7', ...selection] =
    process.argv.slice(2)
  assert(folder && ['capture', 'swap', 'reveal'].includes(step), 'Use capture, swap or reveal with an output folder')
  const dir = resolve(folder)
  if (step === 'capture') return await capture(dir, resolve(fixtures), base, prior, selection)
  const hidden = join(dir, '.trace')
  const plan = await read(join(hidden, 'order.json'))
  const a = await answers(dir, 'first')
  if (step === 'swap') {
    await seal(join(hidden, 'first.json'), a)
    await present(dir, plan.sets, plan.second, 'second')
    return
  }
  assert.deepEqual(a, await read(join(hidden, 'first.json')), 'First observations changed during the swap')
  const b = await answers(dir, 'second')
  await seal(join(hidden, 'second.json'), b)
  const result = judgement(plan.sets, plan.first, plan.second, a, b)
  await seal(join(dir, 'result.json'), result)
  console.log(
    result.length,
    'pairs, including the identical control.',
    result.filter((x) => x.revisit).length,
    'need another look.',
  )
}
await act()
