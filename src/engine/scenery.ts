// Copy the survey into the scene once. Read the draw lists straight from Blood.
import {
  BANDS,
  BOGIE,
  SHEAVES,
  BUCKET,
  HANGER,
  INST,
  LARGE,
  NEIGHBOURS,
  PER,
  SECTORS,
  SMALL,
  STRIPS,
  U,
} from './layout.gen'
import type { Resort } from './resort'
import { survey } from './survey'

const TREES = 14_000, // at most this many distant trees in one picture
  TILES = 600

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
  jp_horizon: (
    scene: number,
    x: number,
    y: number,
    z: number,
    lens: number,
    dx: number,
    dz: number,
    boxes: number,
    size: number,
    spans: number,
    n: number,
  ) => number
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
  jp_lifts: (
    scene: number,
    x: number,
    y: number,
    z: number,
    bounds: number,
    n: number,
    visible: number,
    m: number,
  ) => void
  jp_near: (scene: number, x: number, z: number, ...buffers: number[]) => number
  jp_trees: (scene: number, reach: number, detail: number, all: number, ...buffers: number[]) => number
  jp_street: (scene: number, ...buffers: number[]) => number
  jp_cast: (scene: number, ...buffers: number[]) => number
  jp_wheels: (scene: number, clock: number, ...buffers: number[]) => number
  jp_roll: (scene: number, clock: number, ...buffers: number[]) => number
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
  readonly first: Uint32Array
  private readonly heights: Float64Array
  readonly wood: Float32Array
  private readonly order: Uint32Array
  private readonly near: Float32Array
  readonly counts: Uint32Array
  readonly list: Float32Array
  readonly tiles: Float32Array
  readonly sky: Float32Array
  readonly spans: Uint32Array
  private readonly cable: Float32Array
  readonly hooks: Float32Array
  readonly hanging: Uint32Array
  readonly people: Float64Array
  readonly riders: Uint32Array
  readonly starts: number[]
  readonly nearTowers: Uint32Array
  readonly heads: Float64Array
  sheaveCount = 0
  wheelCount = 0
  private readonly liftCount: number
  casterCount = 0
  private readonly facades: Float64Array
  private facadeCount = 0
  streetCount = 0
  readonly street: Uint32Array
  readonly casters: Float64Array
  readonly shadows: Uint32Array
  readonly hubs: Float64Array
  readonly lifts: Float64Array
  readonly visible: Uint32Array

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
    this.liftCount = map.lifts.length
    const towers = map.lifts.reduce((n, l) => n + (l.way === 'back' ? 0 : l.towers.length), 0)
    // Static scenery, drive wheels, tower wheels, then the seats.
    let places = 1 + map.lifts.length * 2 + 2 * SHEAVES * towers
    this.starts = capacities.map((n) => {
      places += n
      return places - n
    })
    this.starts.push(places)
    const parts = map.lifts.reduce((n, l) => n + l.towers.length + 2, map.houses.length)
    const casters = reserve(Float64Array, parts * 7),
      facades = reserve(Float64Array, map.houses.length * 7),
      street = reserve(Uint32Array, map.houses.length * 3),
      shadows = reserve(Uint32Array, parts * 3),
      nearTowers = reserve(Uint32Array, towers + 1),
      heads = reserve(Float64Array, towers * BOGIE),
      hubs = reserve(Float64Array, map.lifts.length * 8),
      lifts = reserve(Float64Array, map.lifts.length * 12),
      visible = reserve(Uint32Array, map.lifts.length),
      people = reserve(Float64Array, NEIGHBOURS * 3),
      riders = reserve(Uint32Array, NEIGHBOURS * 4),
      cable = reserve(Float32Array, Math.max(0, ...capacities) * HANGER),
      hooks = reserve(Float32Array, places * INST),
      hanging = reserve(Uint32Array, capacities.length * 2),
      view = reserve(Float32Array, 16),
      bounds = reserve(Float64Array, total * 2),
      first = reserve(Uint32Array, squares + 1),
      heights = reserve(Float64Array, squares),
      wood = reserve(Float32Array, trees.x.length * INST),
      order = reserve(Uint32Array, TREES),
      near = reserve(Float32Array, STRIPS * PER * 7),
      counts = reserve(Uint32Array, 4),
      list = reserve(Float32Array, TREES * INST),
      sky = reserve(Float32Array, 6 * (SECTORS * BANDS + 1)),
      spans = reserve(Uint32Array, 1 + 2 * SECTORS * BANDS),
      tiles = reserve(Float32Array, TILES * 3)
    this.casters = casters()
    this.facades = facades()
    this.street = street()
    this.shadows = shadows()
    this.nearTowers = nearTowers()
    this.heads = heads()
    this.heads.fill(0)
    this.hubs = hubs()
    this.lifts = lifts()
    this.visible = visible()
    this.people = people()
    this.riders = riders()
    this.cable = cable()
    this.hooks = hooks()
    this.hooks.fill(0)
    this.hooks[3] = 1
    // Fixed structures have no passengers. The first instance
    // lets the camera see past a tower when looking up the line.
    this.hooks[5] = -1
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
    this.sky = sky()
    this.spans = spans()
    e.jp_start(this.scene, x0, z0, width, depth)
    survey(map).prepare(wide, this.first, this.heights, this.wood, this.bounds)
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

  /** Return the end of the list. The summit flag comes before the pairs of first sector and count. */
  horizon(f: Float32Array, x: number, z: number) {
    return this.e.jp_horizon(
      this.scene,
      f[U.basis + 8],
      f[U.basis + 9],
      f[U.basis + 10],
      f[U.basis + 3] * f[U.basis + 7],
      x - f[U.org] - f[U.eye],
      z - (f[U.org + 2] + f[U.eye + 2]),
      this.sky.byteOffset,
      this.sky.length,
      this.spans.byteOffset,
      this.spans.length,
    )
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
    this.streetCount = this.e.jp_street(
      this.scene,
      this.view.byteOffset,
      16,
      this.facades.byteOffset,
      this.facadeCount * 7,
      this.street.byteOffset,
      this.street.length,
    )
  }

  /** A sphere and a range of indices for each station, tower and house. */
  addParts(parts: Float64Array, street = false) {
    if (street) {
      this.facades.set(parts, this.facadeCount * 7)
      this.facadeCount += parts.length / 7
      return
    }
    this.casters.set(parts, this.casterCount * 7)
    this.casterCount += parts.length / 7
  }

  /** Which sections of the same steel and roofs to draw for the sun. */
  cast(f: Float32Array) {
    for (let i = 0; i < 16; i++) this.view[i] = f[U.light + i]
    return this.e.jp_cast(
      this.scene,
      this.view.byteOffset,
      16,
      this.casters.byteOffset,
      this.casterCount * 7,
      this.liftCount,
      this.shadows.byteOffset,
      this.shadows.length,
    )
  }

  buildings(f: Float32Array) {
    this.e.jp_lifts(
      this.scene,
      f[U.org],
      f[U.org + 1],
      f[U.org + 2],
      this.lifts.byteOffset,
      this.lifts.length,
      this.visible.byteOffset,
      this.visible.length,
    )
    this.wheelCount = this.e.jp_wheels(
      this.scene,
      f[U.misc + 3],
      this.hubs.byteOffset,
      this.hubs.length,
      this.visible.byteOffset,
      this.visible.length,
      this.hooks.byteOffset + INST * 4,
      this.visible.length * 2 * INST,
    )
    const start = 1 + this.wheelCount
    this.sheaveCount = this.e.jp_roll(
      this.scene,
      f[U.misc + 3],
      this.heads.byteOffset,
      this.heads.length,
      this.hooks.byteOffset + start * INST * 4,
      (this.starts[0] - start) * INST,
      this.nearTowers.byteOffset,
      this.nearTowers.length,
    )
    this.hanging.fill(0)
    for (let i = 0; i < 3; i++) this.hooks[i] = -f[U.org + i]
  }

  hang(i: number, chairs: Float32Array) {
    const { cable, starts, hooks, hanging } = this
    cable.set(chairs)
    this.e.jp_hooks(
      this.scene,
      cable.byteOffset,
      chairs.length,
      hooks.byteOffset + starts[i] * INST * 4,
      (starts[i + 1] - starts[i]) * INST,
      hanging.byteOffset + i * 8,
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
