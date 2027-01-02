import { expect, test } from 'bun:test'
import { resolve } from 'node:path'
import { watchSurveys } from '../tools/fox-files'

test('a partial rebuild leaves the dev server up to read the next survey', () => {
  let tries = 0,
    failures = 0
  const root = process.cwd()
  const changed = watchSurveys(
    root,
    () => {
      tries++
      if (tries === 1) throw Error('New module with the previous layout')
    },
    () => {
      failures++
    },
  )
  const file = (name: string) => changed(resolve(root, name))
  file('src/engine/scenery.ts')
  expect(failures).toBe(1)
  for (const name of [
    'layout.gen.ts',
    'isola.ts',
    'resort-module.ts',
    'fox-line.ts',
    'fox-rusutsu.ts',
    'resort.wasm',
  ]) {
    file('src/engine/' + name)
  }
  file('public/resorts/hirafu.bin')
  file('public/resorts/rusutsu.bin')
  expect(tries).toBe(9)
  expect(failures).toBe(1)

  // A file written by the bake must never start another one.
  file('public/resorts/checks/isola.bin')
  file('public/resorts/checks/rusutsu.stamp')
  file('src/engine/japow.wasm')
  file('src/styles.css')
  expect(tries).toBe(9)
})
