// Loads the Blood module and gives its buffers names. Shared by the game and by tools/soak.mjs.

export const TITLE = 0, RIDING = 1, OVER = 2, PRACTICE = 3
export const STRIP_FLOATS = 66150
export const TRAIL_N = 512

/** Offsets into the uniform block and draw list. They mirror game/frame.blood. */
export const U = { view: 0, light: 16, eye: 32, sky: 36, basis: 52, org: 64, patch: 68, hole: 72, misc: 76, rider: 80, fox: 284, strips: 448, hud: 520, events: 560, shade: 608 }
export const D = { strips: 1, counts: 130, shadow: 178, puffs: 194, fox: 195, rects: 196 }
export const KINDS = 16, BINS = KINDS * 3

const SIZES = { uni: 640, draws: 448, inst: 3600 * 8, puffs: 640 * 8, patch: 8192, trail: TRAIL_N * TRAIL_N * 2, stage: STRIP_FLOATS * 2 }

export async function load(source) {
  const { instance } = source instanceof Response || source instanceof Promise
    ? await WebAssembly.instantiateStreaming(source, {})
    : await WebAssembly.instantiate(source, {})
  return new Game(instance.exports)
}

export class Game {
  constructor(e) {
    this.e = e
    e.__wasm_call_ctors?.()
    this.at = {}
    const bytes = e.jp_state_size()
    this.state = this.alloc(bytes)
    new Uint8Array(e.memory.buffer, this.state, bytes).fill(0)
    for (const [name, n] of Object.entries(SIZES)) {
      this.at[name] = this.alloc(n * 4)
      new Uint8Array(e.memory.buffer, this.at[name], n * 4).fill(0)
    }
    this.refresh()
  }

  alloc(bytes) {
    const p = this.e.blood_alloc(bytes, 16) >>> 0
    if (!p) throw new Error(`out of memory: ${bytes} bytes`)
    return p
  }

  /** Views die when the module's memory grows, so rebuild them whenever the buffer changes. */
  refresh() {
    const buffer = this.e.memory.buffer
    if (this.buffer === buffer) return
    this.buffer = buffer
    for (const [name, n] of Object.entries(SIZES)) {
      this[name] = name === 'draws' ? new Int32Array(buffer, this.at[name], n) : new Float32Array(buffer, this.at[name], n)
    }
  }

  start(seed, mode) { this.e.jp_start(this.state, seed, mode) }
  guide() { return this.e.jp_guide(this.state) }
  dropIn() { return this.e.jp_drop_in(this.state) === 1 }

  /** @returns the finished strip, -1 when the budget ran out, -2 when the view is complete. */
  build(rows) { return this.e.jp_build(this.state, this.at.stage, SIZES.stage, rows) }

  frame(dt, steer, hold, flags, aspect, far, detail) {
    const a = this.at
    this.e.jp_frame(
      this.state, a.trail, SIZES.trail, dt, steer, hold, flags, aspect, far, detail,
      a.uni, SIZES.uni, a.inst, SIZES.inst, a.puffs, SIZES.puffs, a.patch, SIZES.patch, a.draws, SIZES.draws,
    )
    this.refresh()
  }

  /** Run `fill` on a scratch buffer and copy the result out. */
  scratch(Type, n, fill) {
    const bytes = n * Type.BYTES_PER_ELEMENT
    const p = this.alloc(bytes)
    new Uint8Array(this.e.memory.buffer, p, bytes).fill(0)
    fill(p, n)
    const out = new Type(this.e.memory.buffer, p, n).slice()
    this.e.blood_free(p, bytes)
    this.refresh()
    return out
  }

  texture(kind) { return this.scratch(Uint8Array, 256 * 256 * 4, (p, n) => this.e.jp_texture(kind, p, n)) }
  voice(kind, hz, rate, seconds) { return this.scratch(Float32Array, Math.floor(rate * seconds), (p, n) => this.e.jp_voice(kind, hz, rate, p, n)) }
  prop(kind, lod) { return this.model((...a) => this.e.jp_prop(kind, lod, ...a), 10) }
  body(who) { return this.model((...a) => this.e.jp_body(who, ...a), 13) }

  model(call, floats) {
    const nv = 16384 * floats, ni = 65536
    const v = this.alloc(nv * 4), ix = this.alloc(ni * 4), sizes = this.alloc(16)
    call(v, nv, ix, ni, sizes, 2)
    const [verts, indices] = new Uint32Array(this.e.memory.buffer, sizes, 2)
    if (verts * floats > nv || indices > ni) throw new Error('model too large')
    const out = {
      verts, indices,
      v: new Float32Array(this.e.memory.buffer, v, verts * floats).slice(),
      ix: Uint16Array.from(new Uint32Array(this.e.memory.buffer, ix, indices)),
    }
    this.e.blood_free(v, nv * 4); this.e.blood_free(ix, ni * 4); this.e.blood_free(sizes, 16)
    this.refresh()
    return out
  }

  get hud() {
    const h = this.uni, o = U.hud
    return {
      mode: h[o], score: h[o + 1], flock: h[o + 2], metres: h[o + 3], speed: h[o + 4], zone: h[o + 5], fox: h[o + 6],
      air: h[o + 7], lean: h[o + 8], tumble: h[o + 9], clock: h[o + 10], sink: h[o + 12], best: h[o + 13], u: h[o + 14],
      dir: h[o + 15], spin: h[o + 16], flip: h[o + 17], combo: h[o + 18], comboLeft: h[o + 19], press: h[o + 20],
      grind: h[o + 21], chain: h[o + 22], laid: h[o + 23], groom: h[o + 24], park: h[o + 25], twirl: h[o + 26], following: h[o + 27], gates: h[o + 28], world: h[o + 29],
    }
  }

  /** This frame's events as [code, a, b, points]. */
  get events() {
    const n = this.uni[U.hud + 11], out = []
    for (let i = 0; i < n; i++) out.push([...this.uni.subarray(U.events + i * 4, U.events + i * 4 + 4)])
    return out
  }
}
