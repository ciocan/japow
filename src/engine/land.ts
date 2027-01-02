// Buffers for the ground and the skyline. WebGL takes a copy before the survey reuses its scratch space.
import { BANDS, QUADS, RAYS, RINGS, SECTORS } from './layout.gen'
import type { Country, Resort } from './resort'
import type { Workspace } from './resort-module'
import { survey } from './survey'

const vertices = (RAYS / SECTORS + 1) * RINGS * 7,
  indices = (RAYS / SECTORS) * (RINGS - 1) * 6

const extent = (c?: Country) => (c ? [c.x0, c.z0, c.cols, c.step] : [0, 0, 0, 0])
const cells = (c: Country) => c.heights.length + (c.wood?.length ?? 0)
function put(c: Country, buffer: ArrayBuffer, start: number) {
  const grid = new Int16Array(buffer, start, cells(c))
  grid.set(c.heights)
  if (c.wood) grid.set(c.wood, c.heights.length)
  return grid
}

export function square(map: Resort) {
  const { work, scratch } = survey(map),
    n = QUADS + 3,
    v = new Float32Array(work.buffer, scratch, n * n * 3),
    ix = new Uint16Array(work.buffer, scratch + v.byteLength, (n - 1) * (n - 1) * 6)
  work.e.jp_tile_mesh(scratch, v.length, ix.byteOffset, ix.length)
  return { v, ix }
}

type Upload = (start: number, rows: number, slope: Float32Array<ArrayBuffer>, cover: Uint8Array<ArrayBuffer>) => void

export function textures(map: Resort, upload: Upload) {
  const { work, at, scratch, room, heights: h, groom: g, sun, sky } = survey(map),
    { cols, rows } = map,
    roads = map.roads.flatMap(({ p, wide, clear }) => [wide, clear, p.length, ...p]),
    lines = new Float64Array(work.buffer, scratch, roads.length),
    few = Math.min(128, Math.floor((room - lines.byteLength) / (cols * 12)))
  if (few < 1) throw new Error('No room for the ground')
  lines.set(roads)
  for (let j = 0; j < rows; j += few) {
    const n = Math.min(few, rows - j),
      slope = new Float32Array(work.buffer, scratch + lines.byteLength, cols * n * 2),
      cover = new Uint8Array(work.buffer, slope.byteOffset + slope.byteLength, cols * n * 4)
    work.e.jp_cover(
      at,
      h.byteOffset,
      h.length,
      g.byteOffset,
      g.length,
      sun.byteOffset,
      sun.length,
      sky.byteOffset,
      sky.length,
      scratch,
      lines.length,
      j,
      slope.byteOffset,
      slope.length,
      cover.byteOffset,
      cover.length,
    )
    upload(j, n, slope, cover)
  }
}

/** Build one sector at a time. The indices already refer to the whole circle. */
export function country(map: Resort) {
  const { work, at, scratch, heights: h } = survey(map),
    { far, peak, base } = map,
    about = new Float64Array(work.buffer, scratch, 8),
    verts = new Float32Array(work.buffer, scratch + about.byteLength, vertices),
    triangles = new Uint32Array(work.buffer, verts.byteOffset + verts.byteLength, indices),
    grid = put(far, work.buffer, triangles.byteOffset + triangles.byteLength),
    v = new Float32Array(vertices * SECTORS),
    ix = new Uint32Array(indices * SECTORS),
    row = (RAYS / SECTORS) * 6,
    boxes = new Float32Array(work.buffer, triangles.byteOffset, BANDS * 6),
    bounds = new Float32Array(SECTORS * boxes.length)
  about.set([...extent(far), ...extent(peak)])
  for (let i = 0; i < SECTORS; i++) {
    work.e.jp_country(
      at,
      h.byteOffset,
      h.length,
      base,
      scratch,
      grid.byteOffset,
      grid.length,
      scratch + 32,
      i,
      verts.byteOffset,
      vertices,
      triangles.byteOffset,
      indices,
    )
    v.set(verts, i * vertices)
    // Keep neighbours in a band together so one draw can cross whole sectors.
    for (let j = 0; j < BANDS; j++) {
      const first = Math.floor((j * (RINGS - 1)) / BANDS) * row,
        end = Math.floor(((j + 1) * (RINGS - 1)) / BANDS) * row
      ix.set(triangles.subarray(first, end), first * SECTORS + i * (end - first))
    }
    work.e.jp_sky_bounds(verts.byteOffset, verts.length, RINGS, boxes.byteOffset, boxes.length)
    bounds.set(boxes, i * boxes.length)
  }
  // Reuse the last sector for the light seen from above. Its centre
  // covers 30 km at the present spacing and costs at most 256 KiB.
  const side = Math.min(far.cols, 256)
  if (side * side * 4 > grid.byteOffset - verts.byteOffset) throw new Error('No room for the skyline light')
  const relief = new Uint8Array(work.buffer, verts.byteOffset, side * side * 4)
  work.e.jp_relief(at, scratch, grid.byteOffset, grid.length, side, relief.byteOffset, relief.length)
  return { v, ix, bounds, sector: indices, side, relief }
}

export function summit(peak: Country, base: number, work: Workspace) {
  const { cols, step, x0, z0 } = peak,
    n = cols * cols * 7,
    m = (cols - 1) * (cols - 1) * 6,
    start = work.reserve(32 + n * 4 + m * 4 + cells(peak) * 2),
    v = new Float32Array(work.buffer, start + 32, n),
    ix = new Uint32Array(work.buffer, v.byteOffset + v.byteLength, m),
    grid = put(peak, work.buffer, ix.byteOffset + ix.byteLength)
  new Float64Array(work.buffer, start, 4).set(extent(peak))
  work.e.jp_summit(start, grid.byteOffset, grid.length, base, v.byteOffset, n, ix.byteOffset, m)
  work.e.jp_sky_bounds(v.byteOffset, n, cols, start, 6)
  const bounds = new Float32Array(work.buffer, start, 6).slice()
  return { v, ix, bounds, x: x0 + ((cols - 1) * step) / 2, z: z0 + ((cols - 1) * step) / 2 }
}
