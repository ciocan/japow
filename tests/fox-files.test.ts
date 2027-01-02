import { expect, test } from 'bun:test'
import { resolve } from 'node:path'
import { groupBuild, watchSurveys } from '../tools/fox-files'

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
  expect(file('src/engine/scenery.ts')).toBe(false)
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
  expect(file('public/resorts/hirafu.bin')).toBe(true)
  file('public/resorts/rusutsu.bin')
  expect(tries).toBe(9)
  expect(failures).toBe(1)

  // A file written by the bake must never start another one.
  file('public/resorts/checks/isola.bin')
  file('public/resorts/checks/rusutsu.stamp')
  file('src/engine/japow.wasm')
  file('src/engine/friends.ts')
  file('src/engine/fox-run.ts')
  file('src/styles.css')
  expect(tries).toBe(9)
})

const version = (changed = '') =>
  groupBuild(Uint8Array.of(Number(changed === 'ride')), (file) => Uint8Array.of(Number(file === changed)))

test('friends need the same ride, mountains, draw and messages', () => {
  const original = version()
  expect(original).toMatch(/^[a-f0-9]{12}$/)
  for (const file of [
    'ride',
    'src/engine/resort.wasm',
    'public/resorts/rusutsu.bin',
    'public/resorts/hirafu.bin',
    'src/engine/fox-index.ts',
    'src/engine/fox-rusutsu.ts',
    'src/engine/fox-hirafu.ts',
    'src/engine/isola.ts',
    'src/engine/fox-line.ts',
    'src/engine/fox-book.ts',
    'src/engine/fox-run.ts',
    'src/engine/friends.ts',
    'src/engine/friend-wire.ts',
    'src/engine/wire.ts',
  ]) {
    expect(version(file), file).not.toBe(original)
  }
  expect(version('src/styles.css')).toBe(original)
})
