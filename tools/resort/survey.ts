// Measures the lifts and pistes of Mount Isola on the laser heights, and draws them.
//   bun tools/resort/survey.ts

import { DATA, Grid, site, things, toMap, writePng, type Place, type Thing } from './geo'

const ground = await Grid.load(`${site.name}-1m`)
const inside = (p: { x: number; z: number }) =>
  p.x > ground.x0 + 5 && p.z > ground.z0 + 5 && p.x < ground.x0 + ground.cols - 5 && p.z < ground.z0 + ground.rows - 5

const all = await things()
const name = (t: Thing) => `${t.tags?.['name:en'] ?? '-'} / ${t.tags?.name ?? '-'}`
const line = (g: Place[]) => g.map(toMap)
const deg = (v: number) => ((Math.atan(v) * 180) / Math.PI).toFixed(1)

/** The line again with a point every metre or so along it, measured flat. */
function walk(points: { x: number; z: number }[], step: number) {
  const out = [points[0]]
  let left = step
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1]
    const b = points[i]
    for (let d = Math.hypot(b.x - a.x, b.z - a.z); d >= left; d = Math.hypot(b.x - a.x, b.z - a.z)) {
      a = { x: a.x + ((b.x - a.x) * left) / d, z: a.z + ((b.z - a.z) * left) / d }
      out.push(a)
      left = step
    }
    left -= Math.hypot(b.x - a.x, b.z - a.z)
  }
  return out
}

console.log('LIFTS: flat m, straight m, rise, bottom m, top m, towers')
const towers = all.filter((t) => t.tags?.aerialway === 'pylon').map((t) => toMap({ lat: t.lat!, lon: t.lon! }))
for (const t of all) {
  const kind = t.tags?.aerialway
  if (!t.geometry || (kind !== 'chair_lift' && kind !== 'gondola')) continue
  const p = line(t.geometry)
  if (!p.every(inside)) continue
  const a = p[0],
    b = p[p.length - 1],
    h = [ground.at(a.x, a.z), ground.at(b.x, b.z)]
  const flat = Math.hypot(a.x - b.x, a.z - b.z),
    rise = h[1] - h[0]
  const on = towers.filter((q) => p.some((c) => Math.hypot(c.x - q.x, c.z - q.z) < 1)).length
  const extra = [
    'aerialway:capacity',
    'aerialway:occupancy',
    'aerialway:duration',
    'aerialway:bubble',
    'aerialway:heating',
    'start_date',
  ]
    .filter((k) => t.tags?.[k])
    .map((k) => `${k.replace('aerialway:', '')}=${t.tags?.[k]}`)
  console.log(
    `  ${name(t)}: ${flat.toFixed(0)}, ${Math.hypot(flat, rise).toFixed(0)}, ${rise.toFixed(0)}, ${h[0].toFixed(0)}, ${h[1].toFixed(0)}, ${on} ${extra.join(' ')}`,
  )
}

console.log('PISTES: slope m, drop, average deg, steepest 30 m deg, from m, to m')
const pistes: { x: number; z: number }[][] = []
for (const t of all) {
  if (!t.tags?.['piste:type'] || !t.geometry) continue
  let p = line(t.geometry)
  if (!p.some(inside)) continue
  pistes.push(p)
  const closed = p.length > 3 && Math.hypot(p[0].x - p[p.length - 1].x, p[0].z - p[p.length - 1].z) < 1
  p = walk(p.filter(inside), 1)
  let h = p.map((q) => ground.at(q.x, q.z))
  if (h[0] < h[h.length - 1]) h = h.toReversed()
  let long = 0,
    steep = 0
  for (let i = 1; i < h.length; i++) long += Math.hypot(1, h[i] - h[i - 1])
  for (let i = 30; i < h.length; i++) steep = Math.max(steep, (h[i - 30] - h[i]) / 30)
  const drop = h[0] - h[h.length - 1]
  console.log(
    `  ${name(t)} [${t.tags['piste:difficulty'] ?? '?'}, ${t.tags['piste:grooming'] ?? '?'}${closed ? ', AREA' : ''}]: ${long.toFixed(0)}, ${drop.toFixed(0)}, ${deg(drop / h.length)}, ${deg(steep)}, ${h[0].toFixed(0)}, ${h[h.length - 1].toFixed(0)}`,
  )
}

// ── A picture ────────────────────────────────────────────────────────────────

/** A shaded map of part of the ground, `m` metres to a pixel, with the pistes in blue and the lifts in red. */
export async function draw(file: string, x0: number, z0: number, wide: number, high: number, m: number, lines = true) {
  const w = Math.floor(wide / m),
    h = Math.floor(high / m),
    data = new Uint8Array(w * h * 3)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = x0 + i * m,
        z = z0 + j * m
      const dx = (ground.at(x + 1, z) - ground.at(x - 1, z)) / 2,
        dz = (ground.at(x, z + 1) - ground.at(x, z - 1)) / 2
      // Light from the north-west, as maps have it.
      const lit = (0.55 * dx + 0.55 * dz + 0.63) / Math.hypot(dx, 1, dz)
      const shade = Math.max(0, Math.min(255, lit * 300 + 20))
      const y = ground.at(x, z)
      const ring = lines && Math.floor(y / 20) !== Math.floor(ground.at(x + m, z) / 20) ? 0.8 : 1
      data.set([shade * ring, shade * ring, shade * ring], (j * w + i) * 3)
    }
  }
  const mark = (p: { x: number; z: number }, c: [number, number, number], r: number) => {
    const i = Math.round((p.x - x0) / m),
      j = Math.round((p.z - z0) / m)
    for (let b = -r; b <= r; b++)
      for (let a = -r; a <= r; a++)
        if (i + a >= 0 && j + b >= 0 && i + a < w && j + b < h) data.set(c, ((j + b) * w + i + a) * 3)
  }
  if (lines) {
    for (const p of pistes) for (const q of walk(p, m)) mark(q, [40, 90, 230], 0)
    for (const t of all) {
      if (t.geometry && (t.tags?.aerialway === 'chair_lift' || t.tags?.aerialway === 'gondola'))
        for (const q of walk(line(t.geometry), m)) mark(q, [225, 40, 30], 0)
    }
    for (const q of towers) mark(q, [225, 40, 30], 1)
  }
  await Bun.write(`${DATA}${file}`, writePng({ w, h, channels: 3, data }))
}

await draw('map-isola.png', ground.x0 + 10, ground.z0 + 10, ground.cols - 20, ground.rows - 20, 3)
await draw('map-heavenly.png', -700, -500, 1900, 1500, 1.4)
await draw('map-close.png', 0, -250, 500, 400, 0.5, false)
