/* oxlint-disable no-await-in-loop -- one request at a time, to go easy on the servers */
// Draws a mountain as lines of equal height, for a resort whose map is still to be made.
//   bun tools/resort/contours.ts niseko 42.8655 140.688 7600

import { AGENT, DATA, EAST_M, readPng, toPixel, writePng } from './geo'

const [name, ...rest] = Bun.argv.slice(2),
  [lat, lon, across] = rest.map(Number)
if (!name || !across) throw new Error('contours.ts <name> <latitude> <longitude> <metres across>')

const W = 1280,
  H = 720,
  ZOOM = 14,
  STEP = 20 // metres between the lines, and every fifth is a strong one
const middle = toPixel({ lat, lon }, ZOOM),
  // One pixel of the map in metres. A degree is a little shorter here than at the origin, and nobody will see it.
  metres = (EAST_M * 360) / (256 * 2 ** ZOOM),
  scale = across / W / metres
const x0 = Math.floor((middle.px - (W / 2) * scale) / 256),
  y0 = Math.floor((middle.py - (H / 2) * scale) / 256),
  nx = Math.floor((middle.px + (W / 2) * scale) / 256) - x0 + 1,
  ny = Math.floor((middle.py + (H / 2) * scale) / 256) - y0 + 1
const land = new Float32Array(nx * 256 * ny * 256)
for (let ty = 0; ty < ny; ty++) {
  for (let tx = 0; tx < nx; tx++) {
    const file = Bun.file(`${DATA}dem_png/${ZOOM}-${x0 + tx}-${y0 + ty}.png`)
    if (!(await file.exists())) {
      const r = await fetch(`https://cyberjapandata.gsi.go.jp/xyz/dem_png/${ZOOM}/${x0 + tx}/${y0 + ty}.png`, {
        headers: AGENT,
      })
      if (!r.ok) throw new Error(`${tx},${ty}: ${r.status}`)
      await Bun.write(file, await r.arrayBuffer())
    }
    const { data, channels } = readPng(new Uint8Array(await file.arrayBuffer()))
    for (let i = 0; i < 65536; i++) {
      const n = data[i * channels] * 65536 + data[i * channels + 1] * 256 + data[i * channels + 2]
      land[(ty * 256 + (i >> 8)) * nx * 256 + tx * 256 + (i & 255)] =
        n === 8388608 ? 0 : (n < 8388608 ? n : n - 16777216) * 0.01
    }
  }
}
/** Height at a pixel of the picture, evened out over a few metres so that the lines run smoothly. */
const at = (i: number, j: number) => {
  const x = middle.px + (i - W / 2) * scale - x0 * 256 - 0.5,
    y = middle.py + (j - H / 2) * scale - y0 * 256 - 0.5
  let sum = 0,
    all = 0
  for (let b = -2; b <= 2; b++) {
    for (let a = -2; a <= 2; a++) {
      const p = Math.min(Math.max(Math.round(x) + a, 0), nx * 256 - 1),
        q = Math.min(Math.max(Math.round(y) + b, 0), ny * 256 - 1),
        w = Math.exp(-((p - x) ** 2 + (q - y) ** 2) / 2.2)
      sum += land[q * nx * 256 + p] * w
      all += w
    }
  }
  return sum / all
}
const h = new Float32Array((W + 2) * (H + 2))
for (let j = 0; j < H + 2; j++) for (let i = 0; i < W + 2; i++) h[j * (W + 2) + i] = at(i - 1, j - 1)
const data = new Uint8Array(W * H * 3)
let top = 0
for (let j = 0; j < H; j++) {
  for (let i = 0; i < W; i++) {
    const o = (j + 1) * (W + 2) + i + 1,
      y = h[o],
      dx = (h[o + 1] - h[o - 1]) / 2,
      dy = (h[o + W + 2] - h[o - W - 2]) / 2,
      steep = Math.max(Math.hypot(dx, dy), 0.02)
    top = Math.max(top, y)
    // How many pixels away the nearest line is.
    const near = (step: number) => Math.abs(y - Math.round(y / step) * step) / steep
    const thin = Math.min(Math.max(1.1 - near(STEP), 0), 1) * 0.34,
      thick = Math.min(Math.max(1.7 - near(STEP * 5), 0), 1) * 0.75,
      line = Math.max(thin, thick),
      // Light from the north-west, as on printed maps.
      lit = Math.min(Math.max((-dx - dy) / (metres * scale), -1), 1) * 14 + Math.min(y / 1300, 1) * 22
    const ground = [23 + lit * 0.8, 50 + lit, 107 + lit * 1.4]
    for (let k = 0; k < 3; k++) data[(j * W + i) * 3 + k] = ground[k] + ([207, 224, 244][k] - ground[k]) * line
  }
}
await Bun.write(`${DATA}contours-${name}.png`, writePng({ w: W, h: H, channels: 3, data }))
console.log(`${DATA}contours-${name}.png, highest ${top.toFixed(0)} m`)
