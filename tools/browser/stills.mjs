import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { players, room, chrome, digest } from './players.mjs'

// Keep the effect out of play. Render the same game and input three times
// on each side, changing only the way the light reaches the camera.
const [study, folder, ...names] = process.argv.slice(2)
assert(
  (study === 'lake' || study === 'shutter') && folder,
  'Run node tools/browser/stills.mjs lake|shutter OUTPUT [SHOT ...]',
)
const { setup, scenes } = study === 'lake' ? await import('./lake.mjs') : await import('./shutter.mjs')
assert(
  names.every((name) => scenes.some((s) => s.id === name)),
  'Unknown shot',
)
const root = resolve(folder)
const options = {
  scenes: names.length ? scenes.filter((s) => names.includes(s.id)) : scenes,
  hill: study === 'lake',
  sizes: [
    [390, 844, 3],
    [844, 390, 3],
    [1600, 1000, 1],
  ],
  rounds: 3,
  level: 0,
}
await mkdir(root)
const builds = await players(root, 'HEAD', { hill: options.hill, stills: true })
// The two cuts differ only in the film pass. Bun includes the
// name of each private folder in a comment beside every module.
const [old, current] = builds
const source = async (kit) => (await readFile(kit.bundle, 'utf8')).replace(/^\/\/ (base|tip)\//gm, '// ')
assert((await source(old)) === (await source(current)), 'Two different renderers')
assert.equal(old.record.module, current.record.module, 'Two different rides')
assert.equal(old.record.extra, current.record.extra, 'Two different survey readers')
if (options.hill) {
  const grid = (kit) => readFile(join(kit.maps, 'rusutsu.bin'))
  assert((await grid(old)).equals(await grid(current)), 'Two different surveys')
}
const rows = []

const browser = await chrome()
try {
  for (const [w, h, dpr] of options.sizes) {
    for (let i = 0; i < options.rounds; i++) {
      const shots = i % 2 ? [...options.scenes].reverse() : options.scenes
      const pair = []
      for (const index of i % 2 === 0 ? [0, 1] : [1, 0]) {
        const kit = builds[index],
          { context, page, errors } = await room(browser, kit, w, h, dpr)
        try {
          const result = await page.evaluate(setup, { ...options, scenes: shots, index })
          assert.deepEqual(errors, [])
          assert.deepEqual(
            result.bag.map((q) => q.id),
            shots.map((s) => s.id),
          )
          for (const row of result.bag) {
            assert(row.image, 'Missing picture')
            const data = Buffer.from(row.image, 'base64')
            assert.equal(data.readUInt32BE(16), result.w)
            assert.equal(data.readUInt32BE(20), result.h)
            row.hash = digest(data)
            if (!i) await writeFile(join(root, [row.id, w, index].join('-') + '.png'), data)
            else {
              const earlier = rows.find((p) => p.width === w && p.index === index && !p.i).bag
              assert.equal(row.hash, earlier.find((q) => q.id === row.id).hash, row.id + ' changed with capture order')
            }
            delete row.image
          }
          pair.push(result)
          rows.push({ width: w, height: h, dpr, i, index, build: kit.record, ...result })
          console.log(kit.name, w + 'x' + h, result.bag.map((q) => q.id).join(', '))
        } finally {
          await context.close()
        }
      }
      const [a, b] = i % 2 === 0 ? pair : [pair[1], pair[0]]
      assert.equal(a.driver, b.driver)
      assert.deepEqual([a.w, a.h], [b.w, b.h])
      for (let j = 0; j < a.bag.length; j++) {
        const left = a.bag[j],
          right = b.bag[j]
        assert.notEqual(left.hash, right.hash, 'Repeated picture')
        assert.deepEqual(left.mark, right.mark, left.id + ' changed camera')
        if (study === 'lake') {
          assert.deepEqual(left.survey, right.survey)
          assert.deepEqual(left.hit, right.hit)
          assert.equal(left.above, right.above, 'Changed the view above the water')
          assert.notEqual(left.water, right.water, 'Missing reflection')
        } else {
          for (const field of [
            'motion',
            'cameras',
            'witness',
            'input',
            'seed',
            'sky',
            'shift',
            'travel',
            'elapsed',
            'dt',
            'duration',
          ]) {
            assert.deepEqual(left[field], right[field], left.id + ' changed ' + field)
          }
          assert.equal(left.samples, 1)
          assert.equal(right.samples, left.motion.length)
          assert.equal(left.error, 0)
        }
      }
      await writeFile(join(root, 'runs.json'), JSON.stringify(rows))
    }
  }
} finally {
  await browser.close()
}
