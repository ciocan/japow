// Works out how wide and how steep each piste really is, and where the trees stand.
//   bun tools/resort/shape.ts

import { DATA, Grid, site, things, toMap, writePng } from './geo'

const ground = await Grid.load(`${site.name}-1m`),
  canopy = await Grid.load('canopy-1m')
const deg = (v: number) => (Math.atan(v) * 180) / Math.PI
const HEAVENLY = /Heavenly|Isola Grand$|Steamboat/

/** The slope over 10 m around a point, whichever way it falls. */
const slope = (x: number, z: number) =>
  Math.hypot(ground.at(x + 5, z) - ground.at(x - 5, z), ground.at(x, z + 5) - ground.at(x, z - 5)) / 10

console.log(
  'PISTES: width m (narrow tenth, middle, wide tenth), slope deg on the cleared ground (middle, steep tenth, steepest)',
)
for (const t of await things()) {
  const name = t.tags?.['name:en'] ?? ''
  if (!t.tags?.['piste:type'] || !t.geometry || !HEAVENLY.test(name)) continue
  const p = t.geometry.map(toMap)
  const widths: number[] = [],
    slopes: number[] = []
  let worst = { s: 0, d: 0, h: 0 },
    s = 0
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i],
      long = Math.hypot(b.x - a.x, b.z - a.z),
      fx = (b.x - a.x) / long,
      fz = (b.z - a.z) / long
    for (let d = 0; d < long; d += 5, s += 5) {
      const x = a.x + fx * d,
        z = a.z + fz * d
      // Step out to each side until the trees begin.
      const side = (way: number) => {
        let r = 0
        while (r < 80 && canopy.at(x - fz * way * r, z + fx * way * r) < 3) r++
        return r
      }
      const [l, r] = [side(1), side(-1)]
      if (l < 80 && r < 80) widths.push(l + r)
      for (let q = -r + 2; q < l - 2; q += 4) {
        const v = slope(x - fz * q, z + fx * q)
        slopes.push(v)
        if (v > worst.d) worst = { s, d: v, h: ground.at(x - fz * q, z + fx * q) }
      }
    }
  }
  widths.sort((a, b) => a - b)
  slopes.sort((a, b) => a - b)
  const w = (k: number) => widths[Math.floor(k * widths.length)] ?? 0,
    g = (k: number) => deg(slopes[Math.min(Math.floor(k * slopes.length), slopes.length - 1)]).toFixed(0)
  console.log(
    `  ${name}: ${w(0.1)}, ${w(0.5)}, ${w(0.9)} | ${g(0.5)}, ${g(0.9)}, ${deg(worst.d).toFixed(0)} at ${worst.s} m along, ${worst.h.toFixed(0)} m up`,
  )
}

// ── Trees ────────────────────────────────────────────────────────────────────

/** A tree at each peak of the canopy. Taller trees have wider crowns, so they keep others further off. */
export function findTrees(c: Grid, x0: number, z0: number, x1: number, z1: number) {
  const { cols, v } = c,
    soft = new Float32Array(v.length)
  const i0 = Math.max(Math.floor(x0 - c.x0), 6),
    i1 = Math.min(Math.floor(x1 - c.x0), cols - 7),
    j0 = Math.max(Math.floor(z0 - c.z0), 6),
    j1 = Math.min(Math.floor(z1 - c.z0), c.rows - 7)
  // Heights come in whole metres, so smooth them a little first or every crown is a plateau.
  for (let j = j0 - 5; j <= j1 + 5; j++) {
    for (let i = i0 - 5; i <= i1 + 5; i++) {
      const o = j * cols + i
      soft[o] =
        (4 * v[o] +
          2 * (v[o - 1] + v[o + 1] + v[o - cols] + v[o + cols]) +
          v[o - cols - 1] +
          v[o - cols + 1] +
          v[o + cols - 1] +
          v[o + cols + 1]) /
        16
    }
  }
  const out: { x: number; z: number; h: number }[] = []
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const o = j * cols + i,
        h = soft[o]
      if (h < 3) continue
      const r = Math.min(1.2 + h * 0.09, 4),
        n = Math.ceil(r)
      let top = true
      for (let b = -n; b <= n && top; b++) {
        for (let a = -n; a <= n; a++) {
          if (
            (a || b) &&
            a * a + b * b <= r * r &&
            (soft[o + b * cols + a] > h || (soft[o + b * cols + a] === h && (b < 0 || (b === 0 && a < 0))))
          ) {
            top = false
            break
          }
        }
      }
      if (top) out.push({ x: c.x0 + i, z: c.z0 + j, h: v[o] })
    }
  }
  return out
}

if (import.meta.main) {
  const area = [-560, -420, 1080, 960] as const
  const trees = findTrees(canopy, ...area)
  const hectares = ((area[2] - area[0]) * (area[3] - area[1])) / 10_000
  const tall = trees.map((t) => t.h).toSorted((a, b) => a - b)
  console.log(
    `TREES: ${trees.length} in ${hectares.toFixed(0)} ha, ${(trees.length / hectares).toFixed(0)} per ha with the pistes counted in`,
  )
  console.log(
    `  height: middle ${tall[tall.length >> 1].toFixed(0)} m, tallest tenth over ${tall[Math.floor(tall.length * 0.9)].toFixed(0)} m`,
  )
  for (const [from, to] of [
    [570, 700],
    [700, 800],
    [800, 900],
    [900, 1000],
  ]) {
    const here = trees.filter((t) => ground.at(t.x, t.z) >= from && ground.at(t.x, t.z) < to).map((t) => t.h)
    let land = 0
    for (let z = area[1]; z < area[3]; z += 5)
      for (let x = area[0]; x < area[2]; x += 5) {
        const y = ground.at(x, z)
        if (y >= from && y < to && canopy.at(x, z) >= 3) land += 25
      }
    here.sort((a, b) => a - b)
    console.log(
      `  ${from} to ${to} m up: ${here.length} trees, ${(here.length / (land / 10_000)).toFixed(0)} per ha of forest, one every ${Math.sqrt(land / here.length).toFixed(1)} m, middle height ${here[here.length >> 1].toFixed(0)} m`,
    )
  }
  // A close look at whether the peaks are trees, at the scale of photo.ts at zoom 18.
  const m = 0.439,
    W = Math.floor(420 / m),
    H = Math.floor(340 / m),
    data = new Uint8Array(W * H * 3)
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++)
      data.fill(Math.min(255, canopy.at(800 + i * m, -260 + j * m) * 9), (j * W + i) * 3, (j * W + i) * 3 + 3)
  for (const t of trees) {
    const i = Math.round((t.x - 800) / m),
      j = Math.round((t.z + 260) / m)
    if (i > 0 && j > 0 && i < W - 1 && j < H - 1)
      for (const o of [0, 1, W, W + 1]) data.set([255, 60, 40], (j * W + i + o) * 3)
  }
  await Bun.write(`${DATA}trees-bottom.png`, writePng({ w: W, h: H, channels: 3, data }))
}
