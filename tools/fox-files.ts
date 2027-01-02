import { resolve } from 'node:path'

// The line data and the two binary files are already in the stamp for each mountain.
export const sources = [
  'tools/fox-terrain.ts',
  'src/engine/resort.ts',
  'src/engine/resort-module.ts',
  'src/engine/scenery.ts',
  'src/engine/survey.ts',
  'src/engine/layout.gen.ts',
  'src/engine/fox-line.ts',
  'src/engine/fox-book.ts',
]

export function watchSurveys(root: string, bake: () => void, failed: () => void) {
  const inputs = [
    ...sources,
    'src/engine/resort.wasm',
    'src/engine/fox-index.ts',
    'src/engine/fox-rusutsu.ts',
    'src/engine/fox-hirafu.ts',
    'src/engine/isola.ts',
    'public/resorts/rusutsu.bin',
    'public/resorts/hirafu.bin',
  ]
  const files = new Set(inputs.map((file) => resolve(root, file)))
  return (file: string) => {
    if (!files.has(file)) return
    try {
      bake()
    } catch {
      // The new module and the layout can land on different ticks. Let the next write try again.
      failed()
    }
  }
}
