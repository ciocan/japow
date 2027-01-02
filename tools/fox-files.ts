import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

const terrain = [
  'src/engine/resort.ts',
  'src/engine/resort-module.ts',
  'src/engine/scenery.ts',
  'src/engine/survey.ts',
  'src/engine/layout.gen.ts',
  'src/engine/fox-line.ts',
  'src/engine/fox-book.ts',
]

// The line data and the two binary files are already in the stamp for each mountain.
export const sources = ['tools/fox-terrain.ts', ...terrain]
const mountains = [
  'src/engine/resort.wasm',
  'src/engine/fox-index.ts',
  'src/engine/fox-rusutsu.ts',
  'src/engine/fox-hirafu.ts',
  'src/engine/isola.ts',
  'public/resorts/rusutsu.bin',
  'public/resorts/hirafu.bin',
]

// A draw only gives everyone the same turns and jumps if their pages read it the same way.
export const groupFiles = [
  ...terrain,
  ...mountains,
  'src/engine/fox-run.ts',
  'src/engine/friends.ts',
  'src/engine/friend-wire.ts',
  'src/engine/wire.ts',
]

export function groupBuild(wasm: Uint8Array, read: (file: string) => Uint8Array) {
  const hash = createHash('sha256').update(wasm)
  for (const file of groupFiles) hash.update(read(file))
  return hash.digest('hex').slice(0, 12)
}

export function watchSurveys(root: string, bake: () => void, failed: () => void) {
  const files = new Set([...sources, ...mountains].map((file) => resolve(root, file)))
  return (file: string) => {
    if (!files.has(file)) return true
    try {
      bake()
    } catch {
      // The new module and the layout can land on different ticks. Let the next write try again.
      failed()
      return false
    }
    return true
  }
}
