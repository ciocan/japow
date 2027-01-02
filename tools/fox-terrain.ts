// Bake only the part of the survey a rider can reach while following this line.
// Use the same positions and tree order as the page, down to the last float.
import { gzipSync, gunzipSync } from 'node:zlib'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { LINES } from '../src/engine/fox-index'
import { pathId, type FoxLine } from '../src/engine/fox-book'
import { prepare } from '../src/engine/fox-line'
import { runs as west } from '../src/engine/fox-rusutsu'
import { runs as east } from '../src/engine/fox-hirafu'
import { BUCKET, INST } from '../src/engine/layout.gen'
import { Scenery } from '../src/engine/scenery'
import { liftData, readResort, type Resort } from '../src/engine/resort'
import type { Course } from '../src/server/fox'

/** 250 m to leave the line, 100 m of snow around the rider, then room for interpolation. */
const MARGIN = 380
const size = (n: number) => (n + 7) & ~7

export function course(map: Resort, scene: Scenery, line: FoxLine) {
  const runs = line.resort === 'rusutsu' ? west : east
  const { x0, z0, step, cols, rows, lean = [0, 0, 0], light } = map
  let left = cols,
    top = rows,
    right = 0,
    bottom = 0
  const tracks = Array.from({ length: line.paths }, (_, i) => {
    const run = runs.find((r) => r.id === pathId(line, i))!
    const { start, line: xy, birds, finish, splits } = prepare(run, map)
    for (let j = 0; j < xy.length; j += 2) {
      const x = xy[j] - x0,
        z = xy[j + 1] - z0
      left = Math.min(left, Math.max(0, Math.floor((x - MARGIN) / step)))
      top = Math.min(top, Math.max(0, Math.floor((z - MARGIN) / step)))
      right = Math.max(right, Math.min(cols, Math.ceil((x + MARGIN) / step) + 1))
      bottom = Math.max(bottom, Math.min(rows, Math.ceil((z + MARGIN) / step) + 1))
    }
    const about = [x0, z0, step, cols, rows, ...light, start.x, start.dir, start.z, ...lean]
    return { about, line: Array.from(xy), birds: Array.from(birds), finish, splits, rolls: run.rolls }
  })
  const width = right - left,
    height = bottom - top
  const crop = (src: Uint16Array | Int16Array | Uint8Array) => {
    const block = src.slice(0, width * height)
    for (let j = 0; j < height; j++) {
      const offset = (j + top) * cols + left
      block.set(src.subarray(offset, offset + width), j * width)
    }
    return block
  }
  const first = new Uint32Array(scene.first.length)
  const wide = Math.floor(((cols - 1) * step) / BUCKET) + 1
  const trees: number[] = []
  for (let i = 0; i < first.length - 1; i++) {
    const x = (i % wide) * BUCKET,
      z = Math.floor(i / wide) * BUCKET
    if (x + BUCKET >= left * step && z + BUCKET >= top * step && x <= right * step && z <= bottom * step)
      for (let j = scene.first[i]; j < scene.first[i + 1]; j++)
        for (let k = 0; k < 7; k++) trees.push(scene.wood[INST * j + k])
    first[i + 1] = trees.length / 7
  }
  const lifts = map.lifts.map((l, i, all) => ({ about: liftData(l, i, all), line: Array.from(l.line) }))
  const walls = map.houses.flatMap(({ p, floor, high }) => [floor, high, p.length, ...p])
  const meta: Course = { id: line.id, tracks, left, top, width, height, wide, first: first.length, lifts, walls }
  const head = new TextEncoder().encode(JSON.stringify(meta))
  const tell = new Uint32Array([head.length])
  const parts = [tell, head, crop(map.heights), crop(map.across), crop(map.groom), first, new Float32Array(trees)]
  const bytes = new Uint8Array(parts.reduce((n, p) => n + size(p.byteLength), 0))
  let at = 0
  for (const p of parts) {
    bytes.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at)
    at += size(p.byteLength)
  }
  return bytes
}

if (import.meta.main) {
  const out = 'public/resorts/checks'
  mkdirSync(out, { recursive: true })
  const wasm = readFileSync('src/engine/resort.wasm')
  const compiled = await WebAssembly.compile(wasm)
  for (const [name, runs] of [
    ['rusutsu', west],
    ['hirafu', east],
  ] as const) {
    const file = readFileSync('public/resorts/' + name + '.bin')
    const stamp = join(out, name + '.stamp')
    const list = LINES.filter((l) => l.resort === name)
    const hash = createHash('sha256')
      .update(file)
      .update(wasm)
      .update(JSON.stringify([runs, list]))
    for (const src of [
      import.meta.path,
      'src/engine/resort.ts',
      'src/engine/scenery.ts',
      'src/engine/survey.ts',
      'src/engine/fox-line.ts',
      'src/engine/fox-book.ts',
    ])
      hash.update(readFileSync(src))
    const key = hash.digest('hex')
    const filename = (l: FoxLine) => join(out, l.id + '.bin')
    if (existsSync(stamp) && readFileSync(stamp, 'utf8') === key && list.every((l) => existsSync(filename(l)))) continue
    const map = readResort(Uint8Array.from(gunzipSync(file)).buffer)
    const scene = new Scenery(new WebAssembly.Instance(compiled), map)
    for (const line of list) {
      const bytes = course(map, scene, line)
      writeFileSync(filename(line), gzipSync(bytes, { level: 3 }))
    }
    writeFileSync(stamp, key)
  }
}
