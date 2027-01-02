// Only the modules that draw a real mountain import this. The browser and the offline tools use the same binary.
const url = new URL('./resort.wasm', import.meta.url)
export const resortModule = await WebAssembly.compile(
  url.protocol === 'file:' ? await Bun.file(url).arrayBuffer() : await (await fetch(url)).arrayBuffer(),
)

interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (bytes: number, align: number) => number
  blood_free: (at: number, bytes: number) => void
  jp_platforms: (
    s: number,
    h: number,
    n: number,
    line: number,
    points: number,
    bottom: number,
    top: number,
    gauge: number,
    drop: number,
    boarding: number,
    off: number,
    doorX: number,
    doorZ: number,
    length: number,
    shape: number,
    posts: number,
    size: number,
  ) => number
  jp_stretch: (a: number, n: number, cols: number) => void
  jp_expand: (a: number, n: number, cols: number, sky: number, size: number, tight: number) => void
  jp_forest: (
    s: number,
    a: number,
    n: number,
    wide: number,
    trees: number,
    size: number,
    gates: number,
    g: number,
  ) => number
  jp_tile_mesh: (v: number, n: number, ix: number, m: number) => void
  jp_cover: (s: number, ...layers: number[]) => void
  jp_relief: (s: number, grid: number, data: number, n: number, side: number, out: number, bytes: number) => void
  jp_country: (s: number, ...layers: number[]) => void
  jp_sky_bounds: (v: number, n: number, rows: number, boxes: number, size: number) => void
  jp_summit: (c: number, grid: number, n: number, base: number, v: number, m: number, ix: number, k: number) => void
  jp_footings: (
    s: number,
    grid: number,
    n: number,
    edges: number,
    count: number,
    x: number,
    y: number,
    z: number,
    step: number,
    size: number,
    pixels: number,
    room: number,
  ) => number
  jp_height: (s: number, h: number, n: number, x: number, z: number) => number
  jp_pressed: (s: number, g: number, n: number, x: number, z: number) => number
  jp_point: (h: number, o: number, cols: number, step: number, up: number, east: number, south: number) => number
  jp_indoors: (p: number, n: number, x: number, z: number) => number
  jp_contours: (s: number, ...layers: number[]) => void
  jp_names: (
    s: number,
    h: number,
    n: number,
    view: number,
    size: number,
    width: number,
    height: number,
    rows: number,
    len: number,
  ) => void
  jp_surfaces: (s: number, h: number, n: number, g: number, m: number, p: number, k: number) => void
  jp_shadows: (s: number, ...layers: number[]) => void
  jp_landing: (s: number, ...layers: number[]) => void
  jp_bins: (s: number, ...layers: number[]) => void
  jp_plant: (s: number, ...layers: number[]) => void
  jp_survey_bounds: (s: number, h: number, n: number, bounds: number, m: number) => number
  jp_aim: (o: number, n: number, aspect: number, v: number, room: number) => void
  jp_labels: (view: number, n: number, width: number, height: number, rows: number, size: number) => void
  jp_points: (v: number, n: number, xyz: number, size: number) => void
  jp_project: (v: number, n: number, x: number, y: number, z: number, p: number, room: number) => void
  jp_fit: (
    x: number,
    z: number,
    wide: number,
    deep: number,
    yaw: number,
    aspect: number,
    y: number,
    o: number,
    n: number,
  ) => void
  jp_pan: (
    o: number,
    n: number,
    dx: number,
    dy: number,
    w: number,
    h: number,
    x: number,
    z: number,
    wide: number,
    deep: number,
  ) => void
  jp_orbit: (o: number, n: number, g: number, m: number, dt: number, leaving: number, reduced: number) => number
  jp_hit: (
    s: number,
    h: number,
    n: number,
    v: number,
    m: number,
    x: number,
    y: number,
    aspect: number,
    p: number,
    size: number,
  ) => number
  jp_sight: (s: number, h: number, n: number, o: number, m: number, aspect: number, v: number, size: number) => void
  jp_rotate: (o: number, n: number, right: number, down: number) => void
  jp_short_turn: (from: number, to: number) => number
  jp_zoom: (distance: number, by: number, wheel: number) => number
  jp_focus: (distance: number) => number
  jp_behind: (x: number, y: number, z: number, dir: number, o: number, n: number) => void
  jp_snow_size: () => number
  jp_snow: (s: number, x: number, z: number, now: number) => void
  jp_fresh: (s: number) => void
  jp_follow_all: (s: number, boards: number, n: number) => void
  jp_follow: (s: number, pose: number, n: number, cuts: number, flags: number, last: number, m: number) => void
  jp_spray: (s: number, limit: number, out: number, n: number) => number
  jp_tracks: (s: number, out: number, n: number) => number
  jp_cut: (s: number, done: number) => void
  jp_model: (
    v: number,
    n: number,
    ix: number,
    m: number,
    stride: number,
    cell: number,
    counts: number,
    room: number,
  ) => void
  jp_sender_size: () => number
  jp_moved: (s: number) => void
  jp_send: (s: number, now: number, lift: number, ride: number, every: number, air: number, tumble: number) => number
  jp_departed: (s: number) => number
  jp_bogies: (
    line: number,
    n: number,
    gap: number,
    gauge: number,
    speed: number,
    day: number,
    heads: number,
    m: number,
  ) => void
  jp_width: (seat: number) => number
  jp_places: (seat: number, own: number, out: number, n: number) => number
  jp_pack: (bones: number, n: number, bytes: number, room: number) => void
  jp_unpack: (bytes: number, n: number, pose: number, room: number) => void
  jp_real: (pose: number, n: number) => number
  jp_clear_view: (
    px: number,
    py: number,
    pz: number,
    fx: number,
    fy: number,
    fz: number,
    x: number,
    y: number,
    z: number,
  ) => number
  jp_mix: (a: number, n: number, b: number, m: number, k: number, out: number, room: number) => void
  jp_turn: (p: number, n: number, by: number, out: number, room: number) => void
  jp_stand: (p: number, n: number, x: number, y: number, z: number, bones: number, room: number) => void
  jp_crown: (bones: number, n: number, out: number, room: number) => void
  jp_along: (...way: number[]) => void
  jp_playback_size: () => number
  jp_join: (r: number) => void
  jp_add: (
    r: number,
    time: number,
    flags: number,
    x: number,
    y: number,
    z: number,
    bytes: number,
    n: number,
    now: number,
  ) => number
  jp_tick: (time: number, now: number, ms: number) => number
  jp_players: (
    r: number,
    capacity: number,
    active: number,
    count: number,
    now: number,
    ms: number,
    clock: number,
    day: number,
    mine: number,
    since: number,
    out: number,
    n: number,
    pose: number,
    room: number,
  ) => void
  jp_board: (r: number, lift: number, seat: number, departed: number, now: number, every: number, cabin: number) => void
  jp_chair_rank: (seats: number, n: number, i: number) => number
  jp_place: (x: number, z: number, dir: number, right: number, ahead: number, out: number, n: number) => void
  jp_sit: (
    r: number,
    floor: number,
    height: number,
    k: number,
    out: number,
    n: number,
    pose: number,
    room: number,
  ) => void
  jp_pieces: (
    v: number,
    n: number,
    ix: number,
    count: number,
    cuts: number,
    sections: number,
    model: number,
    parts: number,
    room: number,
  ) => number
  jp_mesh: (plan: number, n: number, verts: number, m: number, indices: number, room: number) => number
  jp_roof: (points: number, n: number, at: number, room: number) => void
}

/** A temporary workspace, separate from the scene so that growing it cannot detach a draw list. */
export class Workspace {
  readonly e = new WebAssembly.Instance(resortModule).exports as unknown as Exports
  private start = 0
  private bytes = 0

  constructor() {
    this.e.__wasm_call_ctors?.()
  }

  get buffer() {
    return this.e.memory.buffer
  }

  reserve(bytes: number) {
    if (bytes <= this.bytes) return this.start
    if (this.start) this.e.blood_free(this.start, this.bytes)
    this.bytes = Math.max(bytes, 2 * this.bytes)
    this.start = this.e.blood_alloc(this.bytes, 16) >>> 0
    if (!this.start) throw new Error('No room for the mountain')
    return this.start
  }
}
