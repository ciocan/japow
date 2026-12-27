/* oxlint-disable no-await-in-loop -- one request at a time, to go easy on the servers */
// Puts the survey agency's aerial photo of a place together, to check the map against. It is only for looking at.
//   bun tools/resort/photo.ts <name> <x> <z> <metres wide> <metres high> [zoom]

import { AGENT, DATA, readPng, things, toMap, toPixel, toPlace, writePng } from './geo'

const [name, ...rest] = Bun.argv.slice(2),
  [x, z, wide, high, zoom = 17] = rest.map(Number)
if (!name || !high) throw new Error('photo.ts <name> <x> <z> <metres wide> <metres high> [zoom]')

const a = toPixel(toPlace(x, z), zoom),
  b = toPixel(toPlace(x + wide, z + high), zoom)
const w = Math.round(b.px - a.px),
  h = Math.round(b.py - a.py),
  data = new Uint8Array(w * h * 3)
const ox = Math.floor(a.px),
  oy = Math.floor(a.py)
let missing = 0

for (let ty = Math.floor(oy / 256); ty <= (oy + h) / 256; ty++) {
  for (let tx = Math.floor(ox / 256); tx <= (ox + w) / 256; tx++) {
    const file = Bun.file(`${DATA}photo/${zoom}-${tx}-${ty}.png`)
    if (!(await file.exists())) {
      const at = `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${zoom}/${tx}/${ty}.jpg`
      const r = await fetch(at, { headers: AGENT })
      if (!r.ok) {
        missing++
        continue
      }
      // Bun has no JPEG reader, so ffmpeg turns it into a PNG.
      const jpg = `${DATA}photo/${zoom}-${tx}-${ty}.jpg`
      await Bun.write(jpg, await r.arrayBuffer())
      const run = Bun.spawnSync([
        'ffmpeg',
        '-v',
        'error',
        '-y',
        '-i',
        jpg,
        '-pix_fmt',
        'rgb24',
        `${DATA}photo/${zoom}-${tx}-${ty}.png`,
      ])
      if (run.exitCode) throw new Error(run.stderr.toString())
      await Bun.file(jpg).delete()
    }
    const t = readPng(new Uint8Array(await file.arrayBuffer()))
    for (let j = 0; j < 256; j++) {
      for (let i = 0; i < 256; i++) {
        const u = tx * 256 + i - ox,
          v = ty * 256 + j - oy
        if (u < 0 || v < 0 || u >= w || v >= h) continue
        const o = (j * 256 + i) * t.channels
        data.set(t.data.subarray(o, o + 3), (v * w + u) * 3)
      }
    }
  }
}

// Lifts in red, towers as squares, pistes in blue.
const dot = (p: { x: number; z: number }, c: number[], r: number) => {
  const q = toPixel(toPlace(p.x, p.z), zoom),
    i = Math.round(q.px - ox),
    j = Math.round(q.py - oy)
  for (let dj = -r; dj <= r; dj++)
    for (let di = -r; di <= r; di++)
      if (i + di >= 0 && j + dj >= 0 && i + di < w && j + dj < h) data.set(c, ((j + dj) * w + i + di) * 3)
}
for (const t of await things()) {
  if (t.tags?.aerialway === 'pylon') dot(toMap({ lat: t.lat!, lon: t.lon! }), [255, 40, 30], 2)
  const lift = t.tags?.aerialway === 'chair_lift' || t.tags?.aerialway === 'gondola'
  if (!t.geometry || (!lift && !t.tags?.['piste:type'])) continue
  const p = t.geometry.map(toMap)
  for (let i = 1; i < p.length; i++) {
    const n = Math.ceil(Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z) / 4)
    for (let k = 0; k <= n; k++) {
      const s = k / n
      dot(
        { x: p[i - 1].x + (p[i].x - p[i - 1].x) * s, z: p[i - 1].z + (p[i].z - p[i - 1].z) * s },
        lift ? [255, 40, 30] : [60, 140, 255],
        0,
      )
    }
  }
}
await Bun.write(`${DATA}photo-${name}.png`, writePng({ w, h, channels: 3, data }))
console.log(`${DATA}photo-${name}.png, ${w} x ${h}, ${missing} tiles missing`)
