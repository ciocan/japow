// Lay out the survey once. The browser keeps views of the same layers for WebGL and the ride.
import { BOARD_M, OFF_M, CHAIR_CM, CABIN_CM, BUCKET, INST, SMALL, QUADS, RINGS, RAYS, SECTORS } from './layout.gen'
import { eaves } from './houses'
import { Workspace } from './resort-module'
import { CABIN, platform, type House, type Resort } from './resort'

type Mountain = Pick<Resort, 'cols' | 'rows' | 'step' | 'x0' | 'z0' | 'light' | 'heights' | 'lean' | 'trees' | 'shade'>
type MapData = Omit<Resort, 'sun' | 'trees'>
type Packed = MapData & { trees: { count: Uint8Array; wood: Uint8Array[]; wide: number; tight: number } }
type Layer = Uint8Array | Int16Array | Uint16Array | Float32Array | Uint32Array | Float64Array
type Format<T> = { new (buffer: ArrayBuffer, offset: number, n: number): T; BYTES_PER_ELEMENT: number }
const BATCH = 4096
const surveys = new WeakMap<Resort, Survey>()

class Survey {
  readonly work = new Workspace()
  readonly at: number
  readonly heights: Uint16Array
  readonly peak?: Resort['peak']
  readonly across: Int16Array
  readonly groom: Uint8Array
  readonly sky: Uint8Array
  readonly shade: Uint8Array
  readonly sun: Uint8Array
  readonly forest: Float32Array
  readonly kind: Uint8Array
  readonly walls: Float64Array
  readonly scratch: number
  readonly room: number
  readonly result: Float64Array

  constructor(map: Mountain | Packed, full?: MapData, roofBytes = 0) {
    const { cols, rows, step, trees } = map,
      n = cols * rows,
      count = 'wood' in trees ? trees.wood[3].length : trees.x.length,
      towers = full?.lifts.flatMap((l) => l.towers) ?? [],
      houses = full?.houses.filter((h) => h.p.length >= 2) ?? [],
      walls = houses.reduce((sum, h) => sum + 1 + h.p.length, 3 * towers.length),
      width = (cols - 1) * step,
      depth = (rows - 1) * step,
      bins = (Math.floor(width / BUCKET) + 1) * (Math.floor(depth / BUCKET) + 1),
      tiles = Math.ceil(width / SMALL) * Math.ceil(depth / SMALL)
    // Take all addresses before creating views. A growing memory detaches every view.
    let bytes = 0
    const slot = <T extends Layer>(Type: Format<T>, size: number) => {
      const start = bytes
      bytes += Math.ceil((size * Type.BYTES_PER_ELEMENT) / 8) * 8
      return () => new Type(this.work.buffer, this.at + start, size)
    }
    const meta = slot(Float64Array, 11),
      result = slot(Float64Array, 3),
      height = slot(Uint16Array, n),
      across = slot(Int16Array, full ? n : 0),
      summit = slot(Int16Array, 'wood' in trees && full?.peak ? full.peak.heights.length : 0),
      groom = slot(Uint8Array, full ? n : 0),
      sky = slot(Uint8Array, full ? n : 0),
      shade = slot(Uint8Array, n),
      sun = slot(Uint8Array, n),
      forest = slot(Float32Array, count * 3),
      kind = slot(Uint8Array, count),
      plan = slot(Float64Array, walls)
    // The survey, texture strips and skyline take turns in this space.
    const sector = (RAYS / SECTORS + 1) * RINGS * 7 + (RAYS / SECTORS) * (RINGS - 1) * 6
    const room = full
      ? Math.max(
          'wood' in trees ? Math.max(full.sky.length, trees.count.length + 3 * count + 8 + 64 * full.lifts.length) : 0,
          4 * (count + towers.length + houses.length),
          16 * tiles,
          16 * bins + 8 + 4 * count + BATCH * INST * 4,
          24 * (QUADS + 3) ** 2,
          64 + 4 * sector + 2 * (full.far.heights.length + (full.far.wood?.length ?? 0)),
          12 * cols * 32 + full.roads.reduce((n, r) => n + 8 * (3 + r.p.length), 0),
        )
      : 0
    this.room = Math.ceil(Math.max(room, roofBytes) / 8) * 8
    this.at = this.work.reserve(bytes + this.room)
    this.scratch = this.at + bytes
    meta().set([cols, rows, step, map.x0, map.z0, ...(map.lean ?? [0, 0, 0]), ...map.light])
    this.result = result()
    this.heights = height()
    this.heights.set(map.heights)
    this.across = across()
    this.groom = groom()
    this.sky = sky()
    if (full) {
      if (!('wood' in trees)) this.sky.set(full.sky)
      this.across.set(full.across)
      this.groom.set(full.groom)
    }
    this.shade = shade()
    this.shade.set(map.shade)
    this.sun = sun()
    this.forest = forest()
    this.kind = kind()
    if ('wood' in trees && full) {
      // Restore the file directly into the final views. The sparse sky and tree bytes take turns in scratch.
      const { e, buffer } = this.work,
        packed = new Uint8Array(buffer, this.scratch, this.room)
      e.jp_stretch(this.heights.byteOffset, n, cols)
      e.jp_stretch(this.across.byteOffset, n, cols)
      // Finish the snow at both ends of every line before asking
      // how high a passing chair has to be. Nearby lifts share snow.
      const fitted: Resort['lifts'] = []
      for (const shape of [true, false]) {
        for (const lift of full.lifts) {
          const { line, sheds, seat, way, gauge, towers, door } = lift
          if (shape && way === 'back') continue
          const bytes = Math.ceil(line.byteLength / 8) * 8
          if (bytes + 16 * towers.length > this.room) throw new Error('The map is damaged')
          const rail = new Float32Array(buffer, this.scratch, line.length)
          const posts = new Float64Array(buffer, this.scratch + bytes, 2 * towers.length)
          rail.set(line)
          if (!shape)
            for (const [k, p] of towers.entries()) {
              posts[2 * k] = p.x
              posts[2 * k + 1] = p.z
            }
          const complete = e.jp_platforms(
            this.at,
            this.heights.byteOffset,
            n,
            this.scratch,
            line.length,
            sheds[0].floor,
            sheds[1].floor,
            gauge,
            (seat === CABIN ? CABIN_CM : CHAIR_CM) / 100,
            BOARD_M,
            way === 'up' ? OFF_M : BOARD_M,
            sheds[1].x,
            sheds[1].z,
            way === 'up' && door === 0 ? sheds[1].long : 0,
            Number(shape),
            posts.byteOffset,
            posts.length,
          )
          if (shape || !complete) continue
          fitted.push(lift)
          line.set(rail)
          for (const [k, p] of towers.entries()) {
            p.ground = posts[2 * k]
            p.top = posts[2 * k + 1]
          }
        }
      }
      if (full.peak) {
        const heights = summit()
        heights.set(full.peak.heights)
        e.jp_stretch(heights.byteOffset, heights.length, full.peak.cols)
        this.peak = { ...full.peak, heights }
      }
      packed.set(full.sky)
      e.jp_expand(this.scratch, full.sky.length, cols, this.sky.byteOffset, n, trees.tight)
      packed.set(trees.count)
      for (let i = 0; i < 3; i++) packed.set(trees.wood[i], trees.count.length + i * count)
      // Keep the walk up to the reader clear of branches. Give
      // Blood the centre of each approach and its sideways axis.
      const offset = this.scratch + Math.ceil((trees.count.length + 3 * count) / 8) * 8
      const gates = new Float64Array(buffer, offset, 8 * full.lifts.length)
      let used = 0
      // Only a line with a working platform has a queue.
      for (const lift of fitted) {
        const { line, gauge } = lift,
          p = platform(lift, 0),
          side = Math.sign(gauge)
        const dx = line.at(-3)! - line[0],
          dz = line.at(-1)! - line[2],
          d = Math.hypot(dx, dz)
        const x = dx / d,
          z = dz / d
        const gate = (u: number, v: number, a: number, b: number) => {
          gates.set([line[0] + x * v - z * u, line[2] + z * v + x * u, a, b], used)
          used += 4
        }
        gate((p.reach + 2.25) * side, p.gate || 7.35, x, z)
        if (!p.gate) gate(p.readers[0], p.rear - 2, -z, x)
      }
      if (
        !e.jp_forest(
          this.at,
          this.scratch,
          trees.count.length + 3 * count,
          trees.wide,
          this.forest.byteOffset,
          this.forest.length,
          gates.byteOffset,
          used,
        )
      )
        throw new Error('The map is damaged')
      this.kind.set(trees.wood[3])
    } else if ('x' in trees) {
      this.forest.set(trees.x)
      this.forest.set(trees.z, count)
      this.forest.set(trees.tall, 2 * count)
      this.kind.set(trees.kind)
    }
    this.walls = plan()
    let o = 0
    for (const t of towers) {
      this.walls.set([2, t.x, t.z], o)
      o += 3
    }
    for (const h of houses) {
      this.walls[o++] = h.p.length
      this.walls.set(h.p, o)
      o += h.p.length
    }
  }

  contours(data: Uint8ClampedArray, base: number, every: number) {
    const { work, at, heights: h, groom: g, sky, scratch, room } = this
    const bytes = Math.floor(room / 4) * 4
    for (let i = 0; i < data.length; i += bytes) {
      const size = Math.min(bytes, data.length - i)
      work.e.jp_contours(
        at,
        h.byteOffset,
        h.length,
        g.byteOffset,
        g.length,
        sky.byteOffset,
        sky.length,
        base,
        every,
        i / 4,
        scratch,
        size,
      )
      data.set(new Uint8Array(work.buffer, scratch, size), i)
    }
  }

  surfaces(board: Float64Array) {
    const { work, at, heights: h, groom: g, scratch } = this,
      p = new Float64Array(work.buffer, scratch, board.length)
    p.set(board)
    work.e.jp_surfaces(at, h.byteOffset, h.length, g.byteOffset, g.length, scratch, p.length)
    board.set(p)
  }

  light(roofs: number[]) {
    const { heights: h, forest: f, kind: k, shade, sun } = this
    new Float64Array(this.work.buffer, this.scratch, roofs.length).set(roofs)
    this.work.e.jp_shadows(
      this.at,
      h.byteOffset,
      h.length,
      f.byteOffset,
      f.length,
      k.byteOffset,
      k.length,
      shade.byteOffset,
      shade.length,
      this.scratch,
      roofs.length,
      sun.byteOffset,
      sun.length,
    )
    return sun
  }

  prepare(wide: number, first: Uint32Array, heights: Float64Array, wood: Float32Array, bounds: Float64Array) {
    const {
        work: { buffer, e },
        heights: h,
        forest: f,
        kind: k,
        scratch,
      } = this,
      squares = heights.length,
      start = scratch + 8 * squares,
      next = start + first.byteLength,
      order = next + 4 * squares,
      batch = order + 4 * k.length,
      data = new Float32Array(buffer, batch, BATCH * INST)
    e.jp_bins(
      this.at,
      h.byteOffset,
      h.length,
      f.byteOffset,
      f.length,
      wide,
      start,
      first.length,
      scratch,
      squares,
      next,
      squares,
      order,
      k.length,
    )
    first.set(new Uint32Array(buffer, start, first.length))
    heights.set(new Float64Array(buffer, scratch, squares))
    for (let i = 0; i < k.length; i += BATCH) {
      const size = Math.min(BATCH, k.length - i)
      e.jp_plant(
        this.at,
        h.byteOffset,
        h.length,
        f.byteOffset,
        f.length,
        k.byteOffset,
        k.length,
        order + i * 4,
        size,
        batch,
        size,
      )
      wood.set(data.subarray(0, size * INST), i * INST)
    }
    const n = e.jp_survey_bounds(this.at, h.byteOffset, h.length, scratch, Math.floor(this.room / 16))
    bounds.set(new Float64Array(buffer, scratch, 2 * n), bounds.length - 2 * n)
  }
}

export function survey(map: Resort) {
  let s = surveys.get(map)
  if (!s) {
    s = new Survey(map, map)
    s.sun.set(map.sun)
    surveys.set(map, s)
  }
  return s
}

export function assemble(map: Packed): Resort {
  const roofs = eaves(map.houses),
    s = new Survey(map, map, roofs.length * 8),
    { heights, across, groom, shade, forest, kind } = s,
    n = kind.length
  const result = {
    ...map,
    heights,
    across,
    groom,
    shade,
    sky: s.sky,
    peak: s.peak,
    sun: s.light(roofs),
    trees: { x: forest.subarray(0, n), z: forest.subarray(n, 2 * n), tall: forest.subarray(2 * n), kind },
  }
  surveys.set(result, s)
  return result
}

export function shadows(map: Mountain & { houses?: House[] }) {
  const roofs = eaves(map.houses ?? [])
  return new Survey(map, undefined, roofs.length * 8).light(roofs).slice()
}

const outline = new Workspace()
export function pointAt(r: Pick<Resort, 'heights' | 'lean' | 'cols' | 'step'>, o: number) {
  return outline.e.jp_point(r.heights[o], o, r.cols, r.step, r.lean?.[0] ?? 0, r.lean?.[1] ?? 0, r.lean?.[2] ?? 0)
}

export function heightAt(map: Resort, x: number, z: number) {
  const s = survey(map)
  return s.work.e.jp_height(s.at, s.heights.byteOffset, s.heights.length, x, z)
}

// A 36 m square, with six metres to spare for camera travel on
// each side of the visible twelve. Reuse the survey's staging area.
export const WALL_SIZE = 192,
  WALL_SPAN = 36

export function footings(map: Resort, walls: number[], x: number, y: number, z: number) {
  const { work, at, heights, scratch, room } = survey(map)
  const length = WALL_SIZE * WALL_SIZE * 2
  const offset = walls.length * 8
  if (offset + length * 4 > room) throw Error('Too many walls')
  new Float64Array(work.buffer, scratch, walls.length).set(walls)
  const pixels = new Float32Array(work.buffer, scratch + offset, length)
  const used = work.e.jp_footings(
    at,
    heights.byteOffset,
    heights.length,
    scratch,
    walls.length,
    x,
    y,
    z,
    WALL_SPAN / WALL_SIZE,
    WALL_SIZE,
    pixels.byteOffset,
    length,
  )
  return used ? pixels : null
}

export function pressedAt(map: Resort, x: number, z: number) {
  const s = survey(map)
  return s.work.e.jp_pressed(s.at, s.groom.byteOffset, s.groom.length, x, z)
}

export function indoors({ p }: House, x: number, z: number) {
  const a = outline.reserve(Math.max(p.length, 1) * 8)
  new Float64Array(outline.buffer, a, p.length).set(p)
  return !!outline.e.jp_indoors(a, p.length, x, z)
}

export function landing(map: Resort, x: number, z: number) {
  const { work, at, heights: h, across: a, groom: g, forest: f, walls: w, scratch, room, result } = survey(map)
  work.e.jp_landing(
    at,
    h.byteOffset,
    h.length,
    a.byteOffset,
    a.length,
    g.byteOffset,
    g.length,
    f.byteOffset,
    f.length,
    w.byteOffset,
    w.length,
    scratch,
    room / 4,
    x,
    z,
    result.byteOffset,
    3,
  )
  return { x: result[0], z: result[1], dir: result[2] }
}
