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
