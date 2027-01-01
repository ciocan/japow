// Summarise completed runs from meter.mjs. Retain each trial so a stall
// on a warm device cannot disappear into the median.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { describe, distribution, timerBatch, runs } from './cadence.ts'

// Include the complete frame next to each omitted pass. The first draw
// of a batch can be much slower than the draws that follow it.
function whole({ before, after, rows }) {
  const values = [before, ...Object.values(rows).map((r) => r.all), after]
  const { exceeded, unavailable, times } = timerBatch(values)
  return {
    exceeded,
    unavailable,
    timer: times ? distribution(times) : null,
    waiting: distribution(values.map((v) => v.total)),
  }
}

function profile(group) {
  const { name } = group[0]
  const { all, each } = runs(group.map((r) => r.frames))
  const trials = group.map((r, i) => ({
    before: r.before,
    after: r.after,
    frame: r.sample,
    contact: r.contact,
    full: whole(r.split),
    stats: each[i],
    last: describe(r.frames.slice(-60)),
  }))
  const programs = [...new Set(group.flatMap((s) => Object.keys(s.split.sizes)))]
  const costs = programs
    .map((program) => {
      const counts = [],
        triangles = [],
        wait = [],
        submit = [],
        timer = []
      for (const { split } of group) {
        const row = split.sizes[program]
        counts.push(row?.calls ?? 0)
        triangles.push(row?.triangles ?? 0)
        const trial = split.rows[program]
        // Without the final draw a read of the screen no longer has
        // to wait for the rest of the picture.
        if (!trial || program === 'display') continue
        const { all, without } = trial
        wait.push(all.total - without.total)
        submit.push(all.cpu - without.cpu)
        const { times } = timerBatch([all, without])
        if (times) timer.push(times[0] - times[1])
      }
      const took = (a) => (a.length ? distribution(a) : null)
      return {
        program,
        calls: distribution(counts),
        triangles: distribution(triangles),
        wait: took(wait),
        submit: took(submit),
        timer: timer.length === group.length ? took(timer) : null,
      }
    })
    .sort((a, b) => (b.wait?.p50 ?? 0) - (a.wait?.p50 ?? 0))
  const med = (fn) => distribution(group.map(fn))
  const gpu = trials.flatMap((r) => (r.full.timer ? [r.full.timer.p50] : []))
  return {
    name,
    all,
    trials,
    costs,
    timer: gpu.length === trials.length ? distribution(gpu) : null,
    waiting: distribution(trials.map((t) => t.full.waiting.p50)),
    spread: med((s) => Math.abs(s.split.before.total - s.split.after.total)),
    uploads: med((s) => s.split.upload.buffer + s.split.upload.texture),
    triangles: med((s) => s.split.triangles),
    calls: med((s) => s.split.calls),
  }
}

function series(input) {
  input.sort((a, b) => a.trial - b.trial)
  const first = input[0]
  for (const [index, s] of input.entries()) {
    assert.equal(s.trial, index, 'Missing round')
    assert.equal(s.version, first.version, 'Browser changed')
    assert.deepEqual(s.build, first.build, 'Different builds')
    assert.deepEqual(s.metrics, first.metrics, 'Different driver, resolution or detail')
    assert.deepEqual(
      s.scenes.map((x) => x.name),
      first.scenes.map((x) => x.name),
    )
    for (const [j, scene] of s.scenes.entries()) {
      const base = first.scenes[j]
      assert.equal(scene.sample, base.sample, 'Different focus frame')
      assert.deepEqual(
        scene.frames.map((f) => f.slice(3)),
        base.frames.map((f) => f.slice(3)),
        'Replay changed in ' + scene.name,
      )
    }
  }
  return {
    version: first.version,
    place: first.place || 'run',
    size: [first.w, first.h],
    level: first.metrics.level,
    metrics: first.metrics,
    build: first.build,
    requests: input.map((s) => s.loaded),
    entries: input.map((s) => ({ init: s.init, start: s.firstMemory, end: s.lastMemory })),
    scenes: first.scenes.map((_, i) => profile(input.map((s) => s.scenes[i]))),
  }
}

const root = resolve(process.argv[2])
const load = async (file) => JSON.parse(await readFile(join(root, file + '.json'), 'utf8'))
const order = await load('runs')
const tests = new Map()
for (const file of order) {
  assert.match(file, /^(390|844|1440)-\d+-(current|original)-(run|rusutsu|hirafu)$/)
  const row = await load(file)
  assert.equal(row.key, file)
  assert.equal([row.w, row.trial, row.build.name, row.place || 'run'].join('-'), file)
  const key = [row.w, row.h, row.place || 'run'].join('-')
  const group = tests.get(key) ?? { original: [], current: [] }
  group[row.build.name].push(row)
  tests.set(key, group)
}
const pairs = []
for (const [key, sets] of tests) {
  assert(sets.original.length && sets.original.length === sets.current.length)
  const original = series(sets.original),
    current = series(sets.current)
  assert.deepEqual(
    current.scenes.map((s) => s.name),
    original.scenes.map((s) => s.name),
  )
  assert.equal(current.version, original.version)
  for (const k of ['driver', 'width', 'height', 'dpr', 'level'])
    assert.equal(current.metrics[k], original.metrics[k], key + ' changed ' + k)
  for (const [i, s] of current.scenes.entries()) {
    const b = original.scenes[i]
    assert.equal(s.all.intervals.n, b.all.intervals.n)
    console.log(
      key,
      s.name,
      'CPU',
      b.all.work.p50.toFixed(2),
      s.all.work.p50.toFixed(2),
      'draw',
      b.waiting.p50.toFixed(2),
      s.waiting.p50.toFixed(2),
      'GPU',
      b.timer?.p50.toFixed(2) ?? 'unavailable',
      s.timer?.p50.toFixed(2) ?? 'unavailable',
      'missed at 60 Hz',
      b.all.intervals.missed,
      s.all.intervals.missed,
    )
  }
  pairs.push({ key, original, current })
}
assert.equal(pairs.length, 9, 'Need the ride and both resorts in all three views')
assert.equal(new Set(pairs.map((p) => p.current.entries.length)).size, 1, 'Incomplete trials')
await writeFile(join(root, 'summary.json'), JSON.stringify(pairs, null, 2) + '\n')
