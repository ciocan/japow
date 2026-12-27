/* oxlint-disable no-await-in-loop -- one request at a time, to go easy on the servers */
// Fetches how tall the trees are, a number for each metre, from the canopy height map by Meta and WRI. Then finds
// the trees in it.
//   bun tools/resort/canopy.ts

import { inflateSync } from 'node:zlib'
import { AGENT, DATA, Grid, ORIGIN, OWN, site, toPixel, toPlace, writePng } from './geo'

const ZOOM = 10, // one file of the map is one tile at this zoom
  SIZE = 32768, // pixels along its side
  BLOCK = 512 // and along the side of the blocks inside it

const spot = toPixel(ORIGIN, ZOOM),
  tx = Math.floor(spot.px / 256),
  ty = Math.floor(spot.py / 256)
let key = ''
for (let i = ZOOM - 1; i >= 0; i--) key += ((tx >> i) & 1) + 2 * ((ty >> i) & 1)
const URL_ = `https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm/${key}.tif`

async function bytes(from: number, size: number) {
  const r = await fetch(URL_, { headers: { ...AGENT, Range: `bytes=${from}-${from + size - 1}` } })
  if (r.status !== 206) throw new Error(`canopy: ${r.status}`)
  return new Uint8Array(await r.arrayBuffer())
}

const head = await bytes(0, 65536),
  view = new DataView(head.buffer)
const tags = new Map<number, number>()
const ifd = view.getUint32(4, true)
for (let i = 0; i < view.getUint16(ifd, true); i++) {
  const o = ifd + 2 + i * 12
  tags.set(view.getUint16(o, true), view.getUint32(o + 8, true))
}
const offsets = tags.get(324)!,
  counts = tags.get(325)!

/** One block of heights in metres. The file is kept. */
async function block(bx: number, by: number) {
  const file = Bun.file(`${DATA}canopy/${key}-${bx}-${by}.bin`)
  if (!(await file.exists())) {
    const i = by * (SIZE / BLOCK) + bx
    const at = view.getUint32(offsets + i * 4, true),
      size = view.getUint32(counts + i * 4, true)
    await Bun.write(file, size ? inflateSync(await bytes(at, size)) : new Uint8Array(BLOCK * BLOCK))
  }
  return new Uint8Array(await file.arrayBuffer())
}

const ground = await Grid.load(`${site.name}-1m`)
const canopy = new Grid(ground.x0, ground.z0, 1, ground.cols, ground.rows)
const place = (x: number, z: number) => {
  const p = toPixel(toPlace(x, z), ZOOM)
  return [(p.px / 256 - tx) * SIZE - 0.5, (p.py / 256 - ty) * SIZE - 0.5] as const
}
const [ax, ay] = place(ground.x0, ground.z0),
  [bx, by] = place(ground.x0 + ground.cols, ground.z0 + ground.rows)
const c0 = Math.floor(ax / BLOCK),
  r0 = Math.floor(ay / BLOCK),
  nc = Math.floor(bx / BLOCK) - c0 + 1,
  nr = Math.floor(by / BLOCK) - r0 + 1
const wide = nc * BLOCK,
  all = new Uint8Array(wide * nr * BLOCK)
for (let r = 0; r < nr; r++) {
  for (let c = 0; c < nc; c++) {
    const b = await block(c0 + c, r0 + r)
    for (let j = 0; j < BLOCK; j++) all.set(b.subarray(j * BLOCK, (j + 1) * BLOCK), (r * BLOCK + j) * wide + c * BLOCK)
  }
}
for (let j = 0; j < canopy.rows; j++) {
  for (let i = 0; i < canopy.cols; i++) {
    const [px, py] = place(canopy.x0 + i, canopy.z0 + j)
    const u = px - c0 * BLOCK,
      v = py - r0 * BLOCK,
      a = Math.floor(u),
      b = Math.floor(v),
      s = u - a,
      t = v - b,
      o = b * wide + a
    canopy.v[j * canopy.cols + i] =
      (all[o] * (1 - s) + all[o + 1] * s) * (1 - t) + (all[o + wide] * (1 - s) + all[o + wide + 1] * s) * t
  }
}
await canopy.save('canopy-1m')

const spread = Array.from({ length: 8 }, () => 0)
for (const h of canopy.v) spread[Math.min(Math.floor(h / 4), 7)]++
console.log(`canopy ${key}: share of ground by height`)
spread.forEach((n, i) => console.log(`  ${i * 4} to ${i * 4 + 4} m: ${((n / canopy.v.length) * 100).toFixed(1)}%`))

// The same view as photo.ts makes for the Heavenly area, so the two can be laid side by side.
const picture = async (file: string, x: number, z: number, w: number, h: number, m: number) => {
  const W = Math.floor(w / m),
    H = Math.floor(h / m),
    data = new Uint8Array(W * H)
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) data[j * W + i] = Math.min(255, canopy.at(x + i * m, z + j * m) * 10)
  await Bun.write(`${OWN}${file}`, writePng({ w: W, h: H, channels: 1, data }))
}
if (site.name === 'rusutsu') {
  await picture('canopy-heavenly.png', -700, -500, 1900, 1500, 1.757)
  await picture('canopy-bottom.png', 800, -260, 420, 340, 0.439)
} else await picture('canopy.png', ground.x0, ground.z0, ground.cols, ground.rows, 2)
