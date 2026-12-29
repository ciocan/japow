// The map stays in the browser. Pack its trees and ground once, then read the lists straight from Blood.
import { BUCKET, INST, LARGE, NEIGHBOURS, PER, SMALL, STRIPS, U } from './layout.gen'
import { BIRCH, FIR, heightAt, pointAt, RIMED, type Resort } from './resort'

const TREES = 14_000, // at most this many distant trees in one picture
  TILES = 600,
  HIGH = [9.05, 9.55, 9.55] // heights of the models in metres

interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (bytes: number, align: number) => number
  jp_scene_size: () => number
  jp_start: (scene: number, x: number, z: number, width: number, depth: number) => void
  jp_bounds: (scene: number, bounds: number, n: number) => void
  jp_reset: (scene: number) => void
  jp_view: (
    scene: number,
    matrix: number,
    n: number,
    ox: number,
    oy: number,
    oz: number,
    ex: number,
    ey: number,
    ez: number,
  ) => void
  jp_crowd: (
    scene: number,
    points: number,
    n: number,
    high: number,
    medium: number,
    low: number,
    out: number,
    room: number,
  ) => number
  jp_seen: (scene: number, x: number, y: number, z: number, radius: number) => number
  jp_near: (scene: number, x: number, z: number, ...buffers: number[]) => number
  jp_trees: (scene: number, reach: number, detail: number, all: number, ...buffers: number[]) => number
  jp_hooks: (scene: number, ...buffers: number[]) => void
  jp_tiles: (scene: number, bounds: number, n: number, tiles: number, room: number) => number
}

interface ArrayType<T> {
  new (buffer: ArrayBuffer, offset: number, length: number): T
  BYTES_PER_ELEMENT: number
}

export class Scenery {
  private readonly e: Exports
  private readonly scene: number
  private readonly view: Float32Array
  private readonly bounds: Float64Array
  private readonly first: Uint32Array
  private readonly heights: Float64Array
  private readonly wood: Float32Array
  private readonly order: Uint32Array
  private readonly near: Float32Array
  readonly counts: Uint32Array
  readonly list: Float32Array
  readonly tiles: Float32Array
  private readonly cable: Float32Array
  readonly hooks: Float32Array
  readonly hanging: Uint32Array
  readonly people: Float64Array
  readonly riders: Uint32Array
  readonly starts: number[]

  constructor(instance: WebAssembly.Instance, map: Resort, capacities: number[] = []) {
    const e = (this.e = instance.exports as unknown as Exports)
    e.__wasm_call_ctors?.()
    const { cols, rows, step, trees, x0, z0 } = map,
      width = (cols - 1) * step,
      depth = (rows - 1) * step,
      wide = Math.floor(width / BUCKET) + 1,
      squares = wide * (Math.floor(depth / BUCKET) + 1)
    let total = 0
    for (let size = LARGE; size >= SMALL; size /= 2) total += Math.ceil(width / size) * Math.ceil(depth / size)

    // Growing memory detaches every view. Reserve everything before taking the first one.
    const room = (bytes: number) => {
      const at = e.blood_alloc(Math.max(bytes, 4), 16) >>> 0
      if (!at) throw new Error('No room for the mountain')
      return at
    }
    const reserve = <T>(Type: ArrayType<T>, length: number) => {
      const offset = room(length * Type.BYTES_PER_ELEMENT)
      return () => new Type(e.memory.buffer, offset, length)
    }
    this.scene = room(e.jp_scene_size())
    let places = 1 // all the buildings share the first instance
    this.starts = capacities.map((n) => {
      places += n
      return places - n
    })
    this.starts.push(places)
    const people = reserve(Float64Array, NEIGHBOURS * 3),
      riders = reserve(Uint32Array, NEIGHBOURS * 4),
      cable = reserve(Float32Array, Math.max(0, ...capacities) * 6),
      hooks = reserve(Float32Array, places * INST),
      hanging = reserve(Uint32Array, capacities.length),
      view = reserve(Float32Array, 16),
      bounds = reserve(Float64Array, total * 2),
      first = reserve(Uint32Array, squares + 1),
      heights = reserve(Float64Array, squares),
      wood = reserve(Float32Array, trees.x.length * INST),
      order = reserve(Uint32Array, TREES),
      near = reserve(Float32Array, STRIPS * PER * 7),
      counts = reserve(Uint32Array, 4),
      list = reserve(Float32Array, TREES * INST),
      tiles = reserve(Float32Array, TILES * 3)
    this.people = people()
    this.riders = riders()
    this.cable = cable()
    this.hooks = hooks()
    this.hooks.fill(0)
    this.hooks[3] = 1
    this.hanging = hanging()
    this.view = view()
    this.bounds = bounds()
    this.first = first()
    this.heights = heights()
    this.wood = wood()
    this.order = order()
    this.near = near()
    this.counts = counts()
    this.list = list()
    this.tiles = tiles()
    e.jp_start(this.scene, x0, z0, width, depth)
    this.plant(map, wide)
    this.ground(map)
  }

  /** Keep the trees in map order within each square. */
  private plant(map: Resort, wide: number) {
    const { trees, x0, z0 } = map,
      { first, wood, heights } = this,
      square = (i: number) => Math.floor((trees.z[i] - z0) / BUCKET) * wide + Math.floor((trees.x[i] - x0) / BUCKET)
    first.fill(0)
    for (let i = 0; i < trees.x.length; i++) first[square(i) + 1]++
    for (let q = 0; q < heights.length; q++) {
      if (first[q + 1]) {
        const x = x0 + ((q % wide) + 0.5) * BUCKET,
          z = z0 + (Math.floor(q / wide) + 0.5) * BUCKET
        heights[q] = heightAt(map, x, z)
      }
      first[q + 1] += first[q]
    }
    const next = first.slice()
    for (let i = 0; i < trees.x.length; i++) {
      const mess = Math.sin(i * 12.9898) * 43758.5453,
        seed = mess - Math.floor(mess),
        kind = trees.kind[i],
        o = next[square(i)]++ * INST
      wood[o] = trees.x[i]
      wood[o + 1] = heightAt(map, trees.x[i], trees.z[i])
      wood[o + 2] = trees.z[i]
      wood[o + 3] = trees.tall[i] / HIGH[kind]
      wood[o + 4] = seed * 6.28
      wood[o + 5] = kind === RIMED ? -9 : kind === BIRCH ? -5 : 0
      wood[o + 6] = kind === FIR ? FIR : BIRCH
      wood[o + 7] = seed
    }
  }

  /** Sample the survey once. Blood combines these bounds for the larger squares. */
  private ground(map: Resort) {
    const { cols, rows, step } = map,
      nx = Math.ceil(((cols - 1) * step) / SMALL),
      nz = Math.ceil(((rows - 1) * step) / SMALL),
      w = SMALL / step
    let at = this.bounds.length - 2 * nx * nz
    for (let q = 0; q < nx * nz; q++) {
      let low = Infinity,
        high = 0
      for (let j = 0; j <= w; j += 2) {
        const start = Math.min(Math.floor(q / nx) * w + j, rows - 1) * cols
        for (let i = 0; i <= w; i += 2) {
          const h = pointAt(map, start + Math.min((q % nx) * w + i, cols - 1))
          low = Math.min(low, h)
          high = Math.max(high, h)
        }
      }
      this.bounds[at++] = low
      this.bounds[at++] = high
    }
    this.e.jp_bounds(this.scene, this.bounds.byteOffset, this.bounds.length / 2)
  }

  reset() {
    this.e.jp_reset(this.scene)
  }

  /** Null keeps the trees already in the ride. An empty list clears them. */
  nearby(x: number, z: number) {
    const { first, wood, near } = this
    const n = this.e.jp_near(
      this.scene,
      x,
      z,
      first.byteOffset,
      first.length,
      wood.byteOffset,
      wood.length / INST,
      near.byteOffset,
      near.length,
    )
    return n < 0 ? null : near.subarray(0, n)
  }

  /** Set the camera once, before choosing riders, chairs, trees and ground. */
  look(f: Float32Array) {
    for (let i = 0; i < 16; i++) this.view[i] = f[U.view + i]
    this.e.jp_view(
      this.scene,
      this.view.byteOffset,
      16,
      f[U.org],
      f[U.org + 1],
      f[U.org + 2],
      f[U.eye],
      f[U.eye + 1],
      f[U.eye + 2],
    )
  }

  buildings(f: Float32Array) {
    this.hanging.fill(0)
    for (let i = 0; i < 3; i++) this.hooks[i] = -f[U.org + i]
  }

  hang(model: number, chairs: Float32Array) {
    const { cable, starts, hooks, hanging } = this,
      i = model * 2
    cable.set(chairs)
    this.e.jp_hooks(
      this.scene,
      cable.byteOffset,
      chairs.length,
      hooks.byteOffset + starts[i] * INST * 4,
      (starts[i + 1] - starts[i]) * INST,
      hooks.byteOffset + starts[i + 1] * INST * 4,
      (starts[i + 2] - starts[i + 1]) * INST,
      hanging.byteOffset + i * 4,
      2,
    )
  }

  crowd(count: number, [high, medium, low]: number[]) {
    return this.e.jp_crowd(
      this.scene,
      this.people.byteOffset,
      count * 3,
      high,
      medium,
      low,
      this.riders.byteOffset,
      this.riders.length,
    )
  }

  seen(x: number, y: number, z: number, radius: number) {
    return !!this.e.jp_seen(this.scene, x, y, z, radius)
  }

  trees(reach: number, detail: number, all: boolean) {
    const { first, heights, wood, order, counts, list } = this
    return this.e.jp_trees(
      this.scene,
      reach,
      detail,
      +all,
      first.byteOffset,
      first.length,
      heights.byteOffset,
      heights.length,
      wood.byteOffset,
      wood.length / INST,
      order.byteOffset,
      order.length,
      counts.byteOffset,
      counts.length,
      list.byteOffset,
      TREES,
    )
  }

  groundTiles() {
    return this.e.jp_tiles(this.scene, this.bounds.byteOffset, this.bounds.length / 2, this.tiles.byteOffset, TILES)
  }
}
