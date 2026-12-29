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
  jp_pack: (bones: number, n: number, bytes: number, room: number) => void
  jp_unpack: (bytes: number, n: number, pose: number, room: number) => void
  jp_real: (pose: number, n: number) => number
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
  jp_play: (
    r: number,
    now: number,
    ms: number,
    ride: number,
    out: number,
    n: number,
    pose: number,
    room: number,
  ) => number
  jp_ridden: (time: number, departed: number, clock: number, every: number, day: number) => number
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
