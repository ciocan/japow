/* oxlint-disable no-await-in-loop -- a few requests at a time, to go easy on the servers */
// Fetches how wooded the country around a resort is, and the shape of the one mountain that everybody looks at from
// there. Run it after horizon.ts, for a resort that names such a `peak`.
//   RESORT=hirafu bun tools/resort/country.ts

import { inflateSync } from 'node:zlib'
import { AGENT, DATA, Grid, readPng, site, toMap, toPixel, toPlace, writePng } from './geo'

if (!site.peak) throw new Error(`${site.name} has no peak to look at`)

const ZOOM = 10 // one file of the canopy map is one tile at this zoom

/** The small versions of the canopy map: metres of tree for each pixel, with `size` pixels along a file. */
class Canopy {
  private readonly blocks = new Map<string, Promise<Uint8Array>>()
  constructor(private readonly size: 1024 | 2048) {}

  private async block(tx: number, ty: number, bx: number, by: number) {
    let key = ''
    for (let i = ZOOM - 1; i >= 0; i--) key += ((tx >> i) & 1) + 2 * ((ty >> i) & 1)
    const file = Bun.file(`${DATA}canopy/${key}-${this.size}-${bx}-${by}.bin`)
    if (await file.exists()) return new Uint8Array(await file.arrayBuffer())
    const url = `https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/${key}.tif`
    const bytes = async (from: number, n: number) => {
      const r = await fetch(url, { headers: { ...AGENT, Range: `bytes=${from}-${from + n - 1}` } })
      if (r.status === 404) return null
      if (r.status !== 206) throw new Error(`canopy ${key}: ${r.status}`)
      return new Uint8Array(await r.arrayBuffer())
    }
    // The pictures follow each other in the file, the largest first and masks after them.
    const head = await bytes(0, 98_304)
    // There is no file where there is only sea.
    if (!head) {
      await Bun.write(file, new Uint8Array(512 * 512))
      return new Uint8Array(512 * 512)
    }
    const view = new DataView(head.buffer)
    const tags = new Map<number, number>()
    for (let at = view.getUint32(4, true); at;) {
      const n = view.getUint16(at, true)
      tags.clear()
      for (let i = 0; i < n; i++) {
        const o = at + 2 + i * 12
        tags.set(view.getUint16(o, true), view.getUint32(o + 8, true))
      }
      if (tags.get(256) === this.size) break
      at = view.getUint32(at + 2 + n * 12, true)
    }
    const i = by * (this.size / 512) + bx,
      at = view.getUint32(tags.get(324)! + i * 4, true),
      size = view.getUint32(tags.get(325)! + i * 4, true),
      out = size ? new Uint8Array(inflateSync((await bytes(at, size))!)) : new Uint8Array(512 * 512)
    await Bun.write(file, out)
    return out
  }

  /** Metres of tree at a pixel, counted from the corner of the world. */
  async at(px: number, py: number) {
    const [tx, ty] = [Math.floor(px / this.size), Math.floor(py / this.size)],
      [x, y] = [px - tx * this.size, py - ty * this.size],
      [bx, by] = [x >> 9, y >> 9],
      name = [tx, ty, bx, by].join(' ')
    let b = this.blocks.get(name)
    if (!b) this.blocks.set(name, (b = this.block(tx, ty, bx, by)))
    return (await b)[(y & 511) * 512 + (x & 511)]
  }

  /** The share of every cell of a grid that is under trees. */
  async cover(grid: Grid) {
    const scale = (this.size * 2 ** ZOOM) / (256 * 2 ** ZOOM)
    const pixel = (x: number, z: number) => {
      const p = toPixel(toPlace(x, z), ZOOM)
      return [Math.floor(p.px * scale), Math.floor(p.py * scale)]
    }
    for (let j = 0; j < grid.rows; j++) {
      for (let i = 0; i < grid.cols; i++) {
        const [x, z] = [grid.x0 + i * grid.step, grid.z0 + j * grid.step],
          [ax, ay] = pixel(x - grid.step / 2, z - grid.step / 2),
          [bx, by] = pixel(x + grid.step / 2, z + grid.step / 2)
        let sum = 0,
          n = 0
        for (let py = ay; py <= by; py++)
          for (let px = ax; px <= bx; px++) {
            if ((await this.at(px, py)) >= 3) sum++
            n++
          }
        grid.v[j * grid.cols + i] = sum / n
      }
    }
    return grid
  }
}

const land = await Grid.load('horizon-60m'),
  n = Math.floor((land.cols - 1) / 2) + 1
const wood = await new Canopy(1024).cover(new Grid(land.x0, land.z0, land.step * 2, n, n))
await wood.save('country-wood')

const { reach, step } = site.peak,
  middle = toMap(site.peak),
  m = Math.floor((2 * reach) / step) + 1,
  peak = new Grid(Math.round(middle.x - reach), Math.round(middle.z - reach), step, m, m)
const tiles = new Map<string, Promise<ReturnType<typeof readPng>>>()
async function tile(x: number, y: number) {
  const file = Bun.file(`${DATA}dem_png/14-${x}-${y}.png`)
  if (!(await file.exists())) {
    const r = await fetch(`https://cyberjapandata.gsi.go.jp/xyz/dem_png/14/${x}/${y}.png`, { headers: AGENT })
    if (!r.ok) throw new Error(`${x},${y}: ${r.status}`)
    await Bun.write(file, await r.arrayBuffer())
  }
  return readPng(new Uint8Array(await file.arrayBuffer()))
}
for (let j = 0; j < m; j++) {
  for (let i = 0; i < m; i++) {
    const p = toPixel(toPlace(peak.x0 + i * step, peak.z0 + j * step), 14),
      [x, y] = [Math.floor(p.px / 256), Math.floor(p.py / 256)]
    let t = tiles.get(`${x} ${y}`)
    if (!t) tiles.set(`${x} ${y}`, (t = tile(x, y)))
    const { data, channels } = await t,
      o = ((Math.floor(p.py) & 255) * 256 + (Math.floor(p.px) & 255)) * channels
    peak.v[j * m + i] = (data[o] * 65536 + data[o + 1] * 256 + data[o + 2]) * 0.01
  }
}
await peak.save('peak')
const trees = await new Canopy(2048).cover(new Grid(peak.x0, peak.z0, step, m, m))
await trees.save('peak-wood')
let top = 0
for (const y of peak.v) if (y > top) top = y
console.log(`country: ${((wood.v.reduce((a, b) => a + b, 0) / wood.v.length) * 100).toFixed(0)}% wooded`)
console.log(`peak: ${m} x ${m} points of ${step} m, ${top.toFixed(0)} m at the top`)
for (let y = 200; y < top; y += 200) {
  let sum = 0,
    all = 0
  peak.v.forEach((h, o) => {
    if (h < y || h >= y + 200) return
    sum += trees.v[o]
    all++
  })
  if (all) console.log(`  ${y} to ${y + 200} m: ${((sum / all) * 100).toFixed(0)}% wooded`)
}
for (const [name, g] of [
  ['country-wood', wood],
  ['peak-wood', trees],
] as const)
  await Bun.write(
    `${DATA}${site.files}${name}.png`,
    writePng({ w: g.cols, h: g.rows, channels: 1, data: Uint8Array.from(g.v, (v) => v * 255) }),
  )
