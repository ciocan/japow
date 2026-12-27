/* oxlint-disable no-await-in-loop -- a few requests at a time, to go easy on the servers */
// Downloads the 1 m laser heights of the three mountains and puts them on a grid in metres.
//   bun tools/resort/heights.ts
// Tiles are kept, so running it again asks for nothing twice.

import { mkdir } from 'node:fs/promises'
import { AGENT, DATA, Grid, readPng, toMap, toPixel, toPlace } from './geo'

const NORTH_WEST = { lat: 42.7605, lon: 140.8835 },
  SOUTH_EAST = { lat: 42.697, lon: 140.951 }

const SETS = {
  fine: { layer: 'dem1a_png', zoom: 17 },
  rough: { layer: 'dem_png', zoom: 14 },
} as const

/** Heights of one tile. NaN where nothing was measured. */
async function tile(set: keyof typeof SETS, x: number, y: number) {
  const { layer, zoom } = SETS[set],
    file = Bun.file(`${DATA}${layer}/${zoom}-${x}-${y}.png`)
  const out = new Float32Array(65536).fill(NaN)
  if (!(await file.exists())) {
    const r = await fetch(`https://cyberjapandata.gsi.go.jp/xyz/${layer}/${zoom}/${x}/${y}.png`, { headers: AGENT })
    if (r.status === 404) {
      await Bun.write(file, '')
      return out
    }
    if (!r.ok) throw new Error(`${layer} ${x},${y}: ${r.status}`)
    await Bun.write(file, await r.arrayBuffer())
  }
  if (!file.size && !(await file.arrayBuffer()).byteLength) return out
  const { data, channels } = readPng(new Uint8Array(await file.arrayBuffer()))
  for (let i = 0; i < 65536; i++) {
    const n = data[i * channels] * 65536 + data[i * channels + 1] * 256 + data[i * channels + 2]
    if (n !== 8388608) out[i] = (n < 8388608 ? n : n - 16777216) * 0.01
  }
  return out
}

/** Every tile of a set over the box, as one sampler by place. */
async function mosaic(set: keyof typeof SETS) {
  const { zoom } = SETS[set]
  const a = toPixel(NORTH_WEST, zoom),
    b = toPixel(SOUTH_EAST, zoom)
  const x0 = Math.floor(a.px / 256),
    y0 = Math.floor(a.py / 256),
    nx = Math.floor(b.px / 256) - x0 + 1,
    ny = Math.floor(b.py / 256) - y0 + 1
  const wide = nx * 256,
    all = new Float32Array(wide * ny * 256)
  const jobs = Array.from({ length: nx * ny }, (_, i) => i)
  let empty = 0
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let i = jobs.pop(); i !== undefined; i = jobs.pop()) {
        const tx = i % nx,
          ty = Math.floor(i / nx),
          t = await tile(set, x0 + tx, y0 + ty)
        for (let r = 0; r < 256; r++) all.set(t.subarray(r * 256, r * 256 + 256), (ty * 256 + r) * wide + tx * 256)
        if (t.every(Number.isNaN)) empty++
      }
    }),
  )
  const missing = all.reduce((n, v) => n + (Number.isNaN(v) ? 1 : 0), 0)
  console.log(`${set}: ${nx * ny} tiles, ${empty} empty, ${((missing / all.length) * 100).toFixed(2)}% not measured`)
  return (lat: number, lon: number) => {
    const p = toPixel({ lat, lon }, zoom)
    // A pixel's height is the height at its middle.
    const fx = p.px - x0 * 256 - 0.5,
      fy = p.py - y0 * 256 - 0.5
    const i = Math.floor(fx),
      j = Math.floor(fy),
      u = fx - i,
      v = fy - j,
      o = j * wide + i
    return (all[o] * (1 - u) + all[o + 1] * u) * (1 - v) + (all[o + wide] * (1 - u) + all[o + wide + 1] * u) * v
  }
}

await mkdir(DATA, { recursive: true })
const fine = await mosaic('fine'),
  rough = await mosaic('rough')
const a = toMap(NORTH_WEST),
  b = toMap(SOUTH_EAST)
const x0 = Math.ceil(a.x) + 4,
  z0 = Math.ceil(a.z) + 4
const grid = new Grid(x0, z0, 1, Math.floor(b.x) - 4 - x0, Math.floor(b.z) - 4 - z0)
let filled = 0,
  apart = 0,
  most = 0,
  both = 0
for (let j = 0; j < grid.rows; j++) {
  for (let i = 0; i < grid.cols; i++) {
    const p = toPlace(x0 + i, z0 + j)
    let h = fine(p.lat, p.lon)
    if (Number.isNaN(h)) {
      h = rough(p.lat, p.lon)
      filled++
    } else if (i % 10 === 0 && j % 10 === 0) {
      const d = h - rough(p.lat, p.lon)
      apart += d
      most = Math.max(most, Math.abs(d))
      both++
    }
    grid.v[j * grid.cols + i] = h
  }
}
await grid.save('rusutsu-1m')
let top = 0
for (let i = 0; i < grid.v.length; i++) if (grid.v[i] > grid.v[top]) top = i
const low = grid.v.reduce((m, v) => Math.min(m, v), Infinity)
console.log(`grid ${grid.cols} x ${grid.rows} m, ${filled} points filled from the 10 m grid`)
console.log(`lowest ${low.toFixed(1)} m, highest ${grid.v[top].toFixed(1)} m`)
console.log('highest at', toPlace(x0 + (top % grid.cols), z0 + Math.floor(top / grid.cols)))
console.log(`against the 10 m grid: ${(apart / both).toFixed(2)} m on average, ${most.toFixed(1)} m at most`)
