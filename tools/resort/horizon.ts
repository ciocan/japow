/* oxlint-disable no-await-in-loop -- one request at a time, to go easy on the servers */
// Fetches the country around a resort, a height every 60 m or so, and draws what stands on the skyline from the place
// that the resort gives as its `view`.
//   bun tools/resort/horizon.ts

import { AGENT, DATA, Grid, readPng, site, toMap, toPixel, toPlace, writePng } from './geo'

const ZOOM = 11,
  REACH = 34_000, // metres each way
  STEP = 60
const a = toPixel(toPlace(-REACH, -REACH), ZOOM),
  b = toPixel(toPlace(REACH, REACH), ZOOM)
const x0 = Math.floor(a.px / 256),
  y0 = Math.floor(a.py / 256),
  nx = Math.floor(b.px / 256) - x0 + 1,
  ny = Math.floor(b.py / 256) - y0 + 1,
  wide = nx * 256
const all = new Float32Array(wide * ny * 256)
for (let ty = 0; ty < ny; ty++) {
  for (let tx = 0; tx < nx; tx++) {
    const file = Bun.file(`${DATA}dem_png/${ZOOM}-${x0 + tx}-${y0 + ty}.png`)
    if (!(await file.exists())) {
      const r = await fetch(`https://cyberjapandata.gsi.go.jp/xyz/dem_png/${ZOOM}/${x0 + tx}/${y0 + ty}.png`, {
        headers: AGENT,
      })
      if (r.status === 404) continue
      await Bun.write(file, await r.arrayBuffer())
    }
    const { data, channels } = readPng(new Uint8Array(await file.arrayBuffer()))
    for (let i = 0; i < 65536; i++) {
      const n = data[i * channels] * 65536 + data[i * channels + 1] * 256 + data[i * channels + 2]
      // The sea has no height.
      all[(ty * 256 + (i >> 8)) * wide + tx * 256 + (i & 255)] =
        n === 8388608 ? 0 : (n < 8388608 ? n : n - 16777216) * 0.01
    }
  }
}
const n = Math.floor((2 * REACH) / STEP) + 1,
  land = new Grid(-REACH, -REACH, STEP, n, n)
for (let j = 0; j < n; j++) {
  for (let i = 0; i < n; i++) {
    const p = toPixel(toPlace(-REACH + i * STEP, -REACH + j * STEP), ZOOM)
    land.v[j * n + i] = all[Math.floor(p.py - y0 * 256) * wide + Math.floor(p.px - x0 * 256)]
  }
}
await land.save('horizon-60m')

const eye = toMap(site.view),
  tall = site.view.up
const names = [
  ['Yotei', 42.8267, 140.8114],
  ['Shiribetsu', 42.7708, 140.9097],
  ['Annupuri', 42.875, 140.6589],
  ['Usu', 42.5439, 140.8392],
  ['Showa-shinzan', 42.5425, 140.8644],
  ['Toya, Nakajima', 42.6014, 140.8497],
] as const
for (const [name, lat, lon] of names) {
  const p = toMap({ lat, lon }),
    d = Math.hypot(p.x - eye.x, p.z - eye.z)
  // The earth curves away and the air bends light back a little.
  const up = (y: number, far: number) => (Math.atan2(y - (far * far) / (2 * 7_320_000) - tall, far) * 180) / Math.PI
  let hidden = -90
  for (let s = 150; s < d - 700; s += 50)
    hidden = Math.max(hidden, up(land.at(eye.x + ((p.x - eye.x) * s) / d, eye.z + ((p.z - eye.z) * s) / d), s))
  let peak = 0
  for (let j = -600; j <= 600; j += 60)
    for (let i = -600; i <= 600; i += 60) peak = Math.max(peak, land.at(p.x + i, p.z + j))
  const bearing = ((Math.atan2(p.x - eye.x, eye.z - p.z) * 180) / Math.PI + 360) % 360
  console.log(
    `${name}: ${(d / 1000).toFixed(1)} km at ${bearing.toFixed(0)} deg, ${peak.toFixed(0)} m high here, ${up(peak, d).toFixed(1)} deg up, ${up(peak, d) > hidden ? 'seen' : 'hidden'} over a skyline at ${hidden.toFixed(1)}`,
  )
}

const W = 1800,
  H = 260,
  data = new Uint8Array(W * H * 3).fill(205)
for (let i = 0; i < W; i++) {
  const t = (i / W) * 2 * Math.PI,
    dx = Math.sin(t),
    dz = -Math.cos(t)
  let low = H
  for (let s = 120; s < 33_000; s += 20 + s * 0.004) {
    const x = eye.x + dx * s,
      z = eye.z + dz * s
    if (Math.abs(x) > REACH || Math.abs(z) > REACH) break
    const y = land.at(x, z),
      e = (Math.atan2(y - (s * s) / (2 * 7_320_000) - tall, s) * 180) / Math.PI
    const row = Math.round(100 - e * 12)
    if (row < low) {
      const water = y < 85 && Math.abs(land.at(x + 60, z) - y) < 0.05
      const c = water ? [60, 95, 140] : [60, 75, 90].map((v) => v + (190 - v) * Math.min(s / 30_000, 1))
      for (let r = Math.max(row, 0); r < low; r++) data.set(c, (r * W + i) * 3)
      low = Math.max(row, 0)
    }
  }
}
await Bun.write(`${DATA}${site.files}skyline.png`, writePng({ w: W, h: H, channels: 3, data }))
