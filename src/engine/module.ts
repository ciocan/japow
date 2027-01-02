// Loads the Blood module and gives its buffers names. Shared by the game and the tests.

import {
  CONTACT,
  DAY_S,
  DRAWS,
  INST,
  INST_MAX,
  MOTION,
  MOVE,
  OTHER_PUFFS,
  PATCH_FLOATS,
  PICTURE,
  PIECE,
  PRACTICE,
  PUFFS,
  RESORT,
  RIDER_FLOATS,
  SOUNDS,
  STRIP_FLOATS,
  TRAIL_N,
  U,
  UNI,
} from './layout.gen'
import type { Point, Jumps, Splits } from './fox-line'
import type { LiftMap, Resort } from './resort'

export * from './layout.gen'

/** The module's exports, as game/frame.blood declares them. */
interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (bytes: number, align: number) => number
  blood_free: (at: number, bytes: number) => void
  jp_thumb_size: () => number
  jp_down: (c: number, thumb: number, right: number, air: number, x: number, y: number, time: number) => void
  jp_drag: (
    c: number,
    thumb: number,
    right: number,
    air: number,
    x: number,
    y: number,
    time: number,
    lock: number,
  ) => number
  jp_input: (c: number, thumb: number, dt: number, left: number, right: number, air: number, lock: number) => number
  jp_record_size: () => number
  jp_record_reset: (r: number) => void
  jp_capture: (r: number, dt: number, steer: number, hold: number, flags: number) => void
  jp_record_length: (r: number) => number
  jp_record_dt: (r: number) => number
  jp_record_steer: (r: number) => number
  jp_columns: (src: number, n: number, dst: number, m: number, decode: number) => void
  jp_measure: (moves: number, n: number, out: number, m: number) => void
  jp_session_size: () => number
  jp_fresh: (session: number) => number
  jp_hints: (session: number, past: number) => number
  jp_outcome: (session: number, state: number, now: number) => number
  jp_again: (session: number, now: number) => number
  jp_can_skip: (state: number) => number
  jp_daily: (days: number) => number
  jp_target: (best: number, dailyBest: number, daily: number, today: number) => number
  jp_records: (at: number, n: number, daily: number, today: number) => void
  jp_meter: (m: number, n: number, score: number, speed: number, metres: number, dt: number) => number
  jp_gate_records: (
    m: number,
    n: number,
    score: number,
    metres: number,
    gates: number,
    top: number,
    best: number,
  ) => void
  jp_kmh: (speed: number) => number
  jp_coach_size: () => number
  jp_coach_reset: (coach: number) => void
  jp_lesson: (
    coach: number,
    counts: number,
    n: number,
    dt: number,
    metres: number,
    wear: number,
    saves: number,
    flock: number,
    chain: number,
    chunk: number,
  ) => number
  jp_step: (...args: number[]) => void
  jp_initial: (state: number, stage: number, n: number) => number
  jp_strip_mesh: (out: number, n: number) => number
  jp_patch_mesh: (v: number, n: number, ix: number, m: number) => number
  jp_simplifies: (kind: number) => number
  jp_prepare: (state: number, stage: number, n: number) => number
  jp_controls_size: () => number
  jp_setup_controls: (c: number, separate: number) => void
  jp_right_up: (c: number, x: number, y: number, time: number, air: number, cancelled: number) => void
  jp_clear: (c: number) => void
  jp_touch: (c: number, right: number, air: number) => void
  jp_key: (c: number, button: number, on: number, repeat: number, air: number) => void
  jp_reach: (short: number) => number
  jp_pull: (c: number) => number
  jp_steer: (c: number) => number
  jp_timing_size: () => number
  jp_elapsed: (t: number, ms: number) => number
  jp_real_time: (t: number) => number
  jp_feedback: (t: number, buffer: number, n: number, real: number, old: number) => number
  jp_settle: (t: number) => void
  jp_spell: (at: number, n: number, lean: number, flock: number, dt: number) => void
  jp_actions: (screen: number, resort: number, fox: number) => number
  jp_quality: (level: number, w: number, h: number, ratio: number, out: number, n: number) => void
  jp_level: (t: number, ms: number, current: number) => number
  jp_drift_size: () => number
  jp_picture: (
    m: number,
    f: number,
    n: number,
    d: number,
    size: number,
    dt: number,
    cut: number,
    flakes: number,
    out: number,
    room: number,
    patch: number,
    words: number,
  ) => void
  jp_music_size: () => number
  jp_listen: (m: number, time: number) => void
  jp_layers: (m: number, state: number, zone: number, time: number, out: number, room: number) => number
  jp_next_beat: (m: number) => number
  jp_beat: (
    m: number,
    out: number,
    n: number,
    chance: number,
    leap: number,
    gain: number,
    offset: number,
    extra: number,
  ) => number
  jp_cues: (
    m: number,
    code: number,
    a: number,
    b: number,
    time: number,
    pitch: number,
    pan: number,
    out: number,
    n: number,
  ) => number
  jp_state_size: () => number
  jp_motion: (state: number, out: number, count: number) => void
  jp_start: (state: number, seed: number, mode: number) => void
  jp_guide: (state: number) => number
  jp_aim: (state: number, ahead: number, risky: number) => number
  jp_drop_in: (state: number) => number
  jp_fox_record: (state: number) => void
  jp_fox_run: (
    state: number,
    line: number,
    n: number,
    birds: number,
    m: number,
    x: number,
    z: number,
    first: number,
    second: number,
    third: number,
    fourth: number,
    last: number,
    split1: number,
    split2: number,
    split3: number,
  ) => number
  jp_fox_birds: (state: number, out: number, n: number) => number
  jp_fox_score: (state: number, out: number, n: number) => void
  jp_fox_bonus: (flock: number) => number
  jp_fox_flick: (state: number, controls: number) => void
  jp_fox_hold: (state: number) => number
  jp_fox_tracks: (state: number, out: number, n: number) => number
  jp_fox_state: (state: number, out: number, n: number) => void
  jp_hill_set: (state: number, about: number, n: number) => void
  jp_hill: (state: number, ...layers: number[]) => number
  jp_hill_trees: (state: number, list: number, n: number) => void
  jp_hill_lift: (state: number, which: number, line: number, n: number, about: number, m: number) => void
  jp_chairs: (state: number, which: number, clock: number, ride: number, both: number, at: number, n: number) => number
  jp_on_foot: (state: number) => number
  jp_lift_kit: (state: number, guest: number, dir: number, right: number, sit: number, to: number, n: number) => number
  jp_aboard: (state: number) => number
  jp_riding: (state: number, which: number, t: number, more: number, at: number, n: number) => number
  jp_hill_skip: (state: number) => void
  jp_hill_clock: (state: number, to: number, jump: number) => void
  jp_hill_walls: (state: number, list: number, n: number) => void
  jp_other_tracks: (...args: number[]) => number
  jp_clouds: (state: number, p: number, n: number, dt: number) => void
  jp_other_snow: (state: number, who: number, n: number, dt: number, burst: number) => void
  jp_other_puffs: (state: number, dt: number, puffs: number, n: number) => number
  jp_build: (state: number, stage: number, size: number, rows: number) => number
  jp_frame: (...args: number[]) => void
  jp_observe?: (...args: number[]) => void
  jp_replay: (...args: number[]) => number
  jp_fox_replay: (...args: number[]) => number
  jp_texture: (kind: number, at: number, n: number) => void
  jp_voice: (kind: number, hz: number, rate: number, at: number, n: number) => void
  jp_decay: (rate: number, at: number, n: number) => void
  jp_prop: (kind: number, lod: number, ...out: number[]) => void
  jp_fit_gear: (mode: number, v: number, length: number) => number
  jp_body: (who: number, ...out: number[]) => void
}

/** What ended a run. */
export const FALL = { wash: 1, edge: 2, landing: 3, hit: 4 } as const
/** The most pieces of somebody's track that go to the module at once. */
export const PIECES = 32

/** What just happened, as game/state.blood numbers it. */
export const E = {
  pop: 1,
  land: 2,
  trick: 3,
  bird: 4,
  gate: 5,
  crash: 6,
  brush: 7,
  close: 8,
  slash: 9,
  place: 10,
  foxIn: 11,
  foxJoy: 12,
  fin: 13,
  foxOut: 14,
  slide: 15,
  carve: 16,
  butter: 17,
  skid: 18,
  save: 19,
  line: 20,
  great: 21,
  home: 22,
  foxHint: 23,
  foxLeap: 24,
  foxHold: 25,
  foxGrab: 26,
  foxMiss: 27,
} as const

/** The clock of the lifts starts again after this many ms. */
export const LIFT_DAY = DAY_S * 1000

type Floats = Float32Array<ArrayBuffer>
type Layer = Uint16Array | Int16Array | Uint8Array
type BufferName = keyof typeof SIZES
/** One event: its code, two details that depend on the code, and the points it earned. */
export type GameEvent = [code: number, a: number, b: number, points: number]
export interface Model {
  verts: number
  indices: number
  v: Floats
  ix: Uint16Array<ArrayBuffer>
}
export type Readout = Game['hud']

const SIZES = {
  uni: UNI,
  draws: DRAWS,
  inst: INST_MAX * INST,
  puffs: PUFFS * 12,
  patch: PATCH_FLOATS,
  trail: TRAIL_N * TRAIL_N * 2,
  stage: STRIP_FLOATS * 2,
  picture: PICTURE,
}

export async function load(source: BufferSource | Response | Promise<Response>) {
  const module =
    source instanceof Response || source instanceof Promise
      ? await WebAssembly.compileStreaming(source)
      : await WebAssembly.compile(source)
  return open(module)
}

/** Start a module that is already compiled, which is the only kind the server is given. */
export async function open(module: WebAssembly.Module) {
  const instance = await WebAssembly.instantiate(module, {})
  return new Game(instance.exports as unknown as Exports)
}

/** How a replayed run went. */
export interface Replayed {
  ended: boolean // it reached a fall, and the end screen after it
  score: number
  metres: number
  how: number
  flock: number
  frames: number // how many of the recording's frames it took
}

const NO_EVENTS: readonly GameEvent[] = Object.freeze([])

export class Game {
  readonly e: Exports
  private readonly at = {} as Record<BufferName, number>
  readonly state: number
  private probe = 0
  private seen?: ArrayBuffer
  private layers: number[] = [] // the map of a resort in the module's memory: where each layer is and its length
  private about = 0
  private map?: Resort
  private guest = 0 // room for what the page says about the others, and then for their snow
  private cuts!: Floats
  private spray!: Floats
  uni!: Floats
  picture!: Floats
  inst!: Floats
  puffs!: Floats
  patch!: Floats
  trail!: Floats
  stage!: Floats
  draws!: Int32Array<ArrayBuffer>

  constructor(e: Exports) {
    this.e = e
    e.__wasm_call_ctors?.()
    const bytes = e.jp_state_size()
    this.state = this.alloc(bytes)
    new Uint8Array(e.memory.buffer, this.state, bytes).fill(0)
    for (const [name, n] of Object.entries(SIZES) as [BufferName, number][]) {
      this.at[name] = this.alloc(n * 4)
      new Uint8Array(e.memory.buffer, this.at[name], n * 4).fill(0)
    }
    this.refresh()
  }

  /** A zeroed buffer that lives as long as this game. Keep its address across memory growth. */
  reserve(bytes: number) {
    const at = this.alloc(bytes)
    new Uint8Array(this.e.memory.buffer, at, bytes).fill(0)
    this.refresh()
    return at
  }

  private alloc(bytes: number) {
    const p = this.e.blood_alloc(bytes, 16) >>> 0
    if (!p) throw new Error(`out of memory: ${bytes} bytes`)
    return p
  }

  /** Views die when the module's memory grows, so rebuild them whenever the buffer changes. */
  private refresh() {
    const buffer = this.e.memory.buffer
    if (this.seen === buffer) return
    this.seen = buffer
    if (this.guest) {
      this.cuts = new Float32Array(buffer, this.guest, PIECE * PIECES)
      this.spray = new Float32Array(buffer, this.guest + this.cuts.byteLength, OTHER_PUFFS * 12)
    }
    const view = (name: BufferName) => new Float32Array(buffer, this.at[name], SIZES[name])
    this.uni = view('uni')
    this.picture = view('picture')
    this.inst = view('inst')
    this.puffs = view('puffs')
    this.patch = view('patch')
    this.trail = view('trail')
    this.stage = view('stage')
    this.draws = new Int32Array(buffer, this.at.draws, SIZES.draws)
  }

  start(seed: number, mode: number) {
    this.e.jp_start(this.state, seed, mode)
  }
  /** A test can sample forces without changing the frame layout. Valid until the next sample or memory growth. */
  motion() {
    this.probe ||= this.reserve(4 * MOTION)
    this.e.jp_motion(this.state, this.probe, MOTION)
    return new Float32Array(this.e.memory.buffer, this.probe, MOTION)
  }

  guide() {
    return this.e.jp_guide(this.state)
  }
  /** How far to turn to meet the safe or the risky line of the course, `ahead` metres on. */
  aim(ahead: number, risky: boolean) {
    return this.e.jp_aim(this.state, ahead, risky ? 1 : 0)
  }
  dropIn() {
    return this.e.jp_drop_in(this.state) === 1
  }

  /** Give the module the map of a resort. It stays in its memory until the page closes. */
  loadHill(r: Resort, describe: (l: LiftMap, index: number, all: LiftMap[]) => number[]) {
    this.layers = [r.heights, r.across, r.groom, r.sun, r.sky].flatMap((layer: Layer) => {
      const at = this.alloc(layer.byteLength)
      new Uint8Array(this.e.memory.buffer, at, layer.byteLength).set(
        new Uint8Array(layer.buffer, layer.byteOffset, layer.byteLength),
      )
      return [at, layer.length]
    })
    r.lifts.forEach((l, i) => {
      const { line } = l
      const about = describe(l, i, r.lifts),
        bytes = about.length * 8 + line.byteLength,
        at = this.alloc(bytes),
        path = at + about.length * 8
      new Float64Array(this.e.memory.buffer, at, about.length).set(about)
      new Float32Array(this.e.memory.buffer, path, line.length).set(line)
      this.e.jp_hill_lift(this.state, i, path, line.length, at, about.length)
      this.e.blood_free(at, bytes)
    })
    const walls = r.houses.flatMap(({ p, floor, high }) => [floor, high, p.length, ...p])
    const bytes = Math.max(1, walls.length) * 8,
      at = this.alloc(bytes)
    new Float64Array(this.e.memory.buffer, at, walls.length).set(walls)
    this.e.jp_hill_walls(this.state, at, walls.length)
    this.e.blood_free(at, bytes)
    this.about = this.alloc(14 * 4)
    this.guest = this.alloc((PIECE * PIECES + OTHER_PUFFS * 12) * 4)
    this.seen = undefined // A new staging area can fit without growing memory.
    this.setHill(r, r.start.x, r.start.z, r.start.dir)
    this.refresh()
  }

  private setHill(r: Resort, x: number, z: number, dir: number) {
    const { x0, z0, step, cols, rows, light, lean = [0, 0, 0] } = (this.map = r),
      about = [x0, z0, step, cols, rows, ...light, x, dir, z, ...lean]
    new Float32Array(this.e.memory.buffer, this.about, about.length).set(about)
    this.e.jp_hill_set(this.state, this.about, about.length)
  }

  /** Start a ride on the map, from its own start or from anywhere on it. */
  startHill(x = this.map!.start.x, z = this.map!.start.z, dir = this.map!.start.dir) {
    this.setHill(this.map!, x, z, dir)
    this.start(1, PRACTICE + RESORT + CONTACT)
    this.fillHill()
  }

  /** Put the line and all the birds on the mountain just once, after startHill. */
  foxRun(
    line: Float32Array,
    birds: Float32Array,
    [x, z]: Point,
    jumps: Jumps = [0, 0, 0, 0, 0],
    splits: Splits = [0, 0, 0],
    daily = false,
  ) {
    const { stage } = this
    if (line.length + birds.length > stage.length) return 0
    stage.set(line)
    stage.set(birds, line.length)
    const waiting = this.e.jp_fox_run(
      this.state,
      stage.byteOffset,
      line.length,
      stage.byteOffset + line.byteLength,
      birds.length,
      x,
      z,
      ...jumps,
      ...splits,
    )
    if (waiting && daily) this.e.jp_fox_record(this.state)
    return waiting
  }

  /** The next call that uses the stage replaces these vertices. */
  foxTracks() {
    return this.e.jp_fox_tracks(this.state, this.at.stage, this.stage.length)
  }

  foxScore() {
    this.e.jp_fox_score(this.state, this.at.stage, this.stage.length)
    const [distance, tracks, carves, tricks, accuracy] = this.stage
    const sections = Array.from(this.stage.subarray(5, 9))
    return { distance, tracks, carves, tricks, accuracy, sections, centre: this.stage[9], lost: this.stage[10] }
  }

  foxBirds() {
    const n = this.e.jp_fox_birds(this.state, this.at.stage, this.stage.length)
    const birds = []
    for (let i = 0; i < n; i += 4) {
      const [x, y, z, state] = this.stage.subarray(i, i + 4)
      birds.push({ x, y, z, state })
    }
    return birds
  }

  foxFlick(controls: number) {
    this.e.jp_fox_flick(this.state, controls)
  }

  get foxHold() {
    return this.e.jp_fox_hold(this.state)
  }

  get foxJumps() {
    this.e.jp_fox_state(this.state, this.at.stage, this.stage.length)
    return Array.from(this.stage.subarray(12, 17))
  }

  get way() {
    this.e.jp_fox_state(this.state, this.at.stage, this.stage.length)
    const [on, along, long, s, x, z, home, waiting, y, dir, beat, leap] = this.stage
    return {
      on: !!on,
      along,
      long,
      bends: this.stage[17],
      fox: { along: s, x, y, z, dir, beat, leap },
      home: !!home,
      waiting,
    }
  }

  /** The trees around the rider, seven numbers each: x, y, z, scale, yaw, glow and kind. */
  plantHill(trees: ArrayLike<number>) {
    // A real mountain has no strips to build, so their buffer is free for the trees.
    this.stage.set(trees)
    this.e.jp_hill_trees(this.state, this.at.stage, trees.length)
  }

  /** The next call that uses the strip buffer replaces this list. Each chair has x, y, z, direction, time, ownership and bar angle or signed door opening. */
  chairs(which: number, clock: number, ride: number) {
    const both = this.map!.lifts[which].way === 'up'
    const n = this.e.jp_chairs(this.state, which, clock, ride, +both, this.at.stage, this.stage.length)
    return this.stage.subarray(0, n)
  }

  /** Fit the loose boots once per frame. The riding pose stays intact. */
  onBench(bones: Float32Array, guest = 0, dir = 0, right = 0, sit = 1) {
    const { stage } = this
    stage.set(bones)
    const kit = this.e.jp_lift_kit(this.state, guest, dir, right, sit, stage.byteOffset, bones.length)
    if (kit) bones.set(stage.subarray(0, bones.length))
    return kit
  }

  get onFoot() {
    return !!this.e.jp_on_foot(this.state)
  }

  get aboard() {
    return this.e.jp_aboard(this.state)
  }

  riding(which: number, t: number, more = 0) {
    if (!this.e.jp_riding(this.state, which, t, more, this.at.stage, this.stage.length)) return null
    const [x, y, z, dir, drop] = this.stage
    return { x, y, z, dir, drop }
  }

  /** Leave out the rest of a ride on the lift. */
  skipLift() {
    this.e.jp_hill_skip(this.state)
  }

  /** Set the lifts by the time in ms, so that they run alike on every page. A small difference goes away little by little,
   *  or at once with `jump`. */
  setLifts(unix: number, jump = false) {
    this.e.jp_hill_clock(this.state, unix, jump ? 1 : 0)
  }

  /** Cut pieces of the others' tracks, after a frame. Returns a bit for each that was cut. The others have to wait. */
  otherTracks(pieces: ArrayLike<number>[] | Float32Array) {
    const to = this.cuts
    if (pieces instanceof Float32Array) to.set(pieces)
    else pieces.forEach((p, i) => to.set(p, i * PIECE))
    const { trail, draws } = this.at
    return this.e.jp_other_tracks(
      this.state,
      trail,
      SIZES.trail,
      this.guest,
      pieces instanceof Float32Array ? pieces.length : pieces.length * PIECE,
      draws,
      SIZES.draws,
    )
  }

  clouds(data: Float32Array, dt: number) {
    // This part of the staging area gets its final contents from otherPuffs later in the same step.
    this.spray.set(data)
    this.e.jp_clouds(this.state, this.spray.byteOffset, data.length, dt)
  }

  /** Let one of the others throw snow. `who` and `burst` are as in game/others.blood. */
  otherSnow(who: ArrayLike<number>, dt: number, burst = 0) {
    this.cuts.set(who)
    this.e.jp_other_snow(this.state, this.guest, who.length, dt, burst)
  }

  /** Move the others' snow on, and return it as `puffs` holds the player's. */
  otherPuffs(dt: number) {
    const at = this.guest + PIECE * PIECES * 4,
      n = this.e.jp_other_puffs(this.state, dt, at, OTHER_PUFFS * 12)
    return new Float32Array(this.e.memory.buffer, at, n * 12)
  }

  /** Bring the ground to the rider. Call it before every frame on a map. */
  fillHill() {
    return this.e.jp_hill(this.state, ...this.layers)
  }

  /** @returns the finished strip, -1 when the budget ran out, -2 when the view is complete. */
  build(rows: number) {
    return this.e.jp_build(this.state, this.at.stage, SIZES.stage, rows)
  }

  prepare(initial = false) {
    return (initial ? this.e.jp_initial : this.e.jp_prepare)(this.state, this.at.stage, SIZES.stage)
  }

  canSkip() {
    return !!this.e.jp_can_skip(this.state)
  }

  outcome(session: number, now: number) {
    return this.e.jp_outcome(session, this.state, now)
  }

  /** Read the bones, events and instruments without preparing a picture.
   *  Keep tracks when a later frame will need the snow. Older builds draw every frame. */
  observe(dt: number, steer: number, hold: number, flags: number, aspect: number, snow: 'tracks' | 'none') {
    if (!this.e.jp_observe) {
      this.frame(dt, steer, hold, flags, aspect, 300, 1)
      return
    }
    this.e.jp_observe(
      this.state,
      this.at.trail,
      snow === 'tracks' ? SIZES.trail : 0,
      dt,
      steer,
      hold,
      flags,
      aspect,
      this.at.uni,
      SIZES.uni,
    )
    this.refresh()
  }

  frame(
    dt: number,
    steer: number,
    hold: number,
    flags: number,
    aspect: number,
    far: number,
    detail: number,
    recording?: number,
  ) {
    const a = this.at,
      advance = recording === undefined ? this.e.jp_frame : this.e.jp_step
    advance(
      this.state,
      a.trail,
      SIZES.trail,
      dt,
      steer,
      hold,
      flags,
      aspect,
      far,
      detail,
      a.uni,
      SIZES.uni,
      a.inst,
      SIZES.inst,
      a.puffs,
      SIZES.puffs,
      a.patch,
      SIZES.patch,
      a.draws,
      SIZES.draws,
      recording ?? 0,
    )
    this.refresh()
  }

  /** Convert between recorded moves and the columns used for compression. */
  columns(bytes: Uint8Array, decode: boolean) {
    const n = bytes.length
    if (n % MOVE) throw new Error('not a recording')
    if (!n) return new Uint8Array()
    // Growing memory would detach a view into this game.
    const src = bytes.buffer === this.e.memory.buffer ? bytes.slice() : bytes
    const at = this.alloc(2 * n)
    try {
      new Uint8Array(this.e.memory.buffer, at, n).set(src)
      this.e.jp_columns(at, n, at + n, n, Number(decode))
      return new Uint8Array(this.e.memory.buffer.slice(at + n, at + 2 * n))
    } finally {
      this.e.blood_free(at, 2 * n)
      this.refresh()
    }
  }

  /** Duration and changes of steering direction per second. */
  measure(moves: Uint8Array) {
    const bytes = 16 + moves.length,
      p = this.alloc(bytes)
    new Uint8Array(this.e.memory.buffer, p + 16, moves.length).set(moves)
    this.e.jp_measure(p + 16, moves.length, p, 2)
    const [secs, turns] = new Float64Array(this.e.memory.buffer, p, 2)
    this.e.blood_free(p, bytes)
    this.refresh()
    return { secs, turns }
  }

  /** Ride a recording from the start, without the picture. */
  replay(seed: number, mode: number, moves: Uint8Array): Replayed {
    const size = 5,
      at = this.alloc(moves.length || 1),
      out = this.alloc(size * 4)
    new Uint8Array(this.e.memory.buffer, at, moves.length).set(moves)
    const { trail, stage } = this.at
    const frames = this.e.jp_replay(
      this.state,
      trail,
      SIZES.trail,
      stage,
      SIZES.stage,
      seed,
      mode,
      at,
      moves.length,
      out,
      size,
    )
    const [ended, score, metres, how, flock] = new Float32Array(this.e.memory.buffer, out, size)
    this.e.blood_free(at, moves.length || 1)
    this.e.blood_free(out, size * 4)
    this.refresh()
    return { ended: ended === 1, score, metres, how, flock, frames }
  }

  /** Run `fill` on a scratch buffer and copy the result out. */
  private scratch(bytes: number, fill: (at: number) => void) {
    const p = this.alloc(bytes)
    new Uint8Array(this.e.memory.buffer, p, bytes).fill(0)
    fill(p)
    const out = this.e.memory.buffer.slice(p, p + bytes)
    this.e.blood_free(p, bytes)
    this.refresh()
    return out
  }

  texture(kind: number) {
    const n = 256 * 256 * 4
    return new Uint8Array(this.scratch(n, (p) => this.e.jp_texture(kind, p, n)))
  }

  mix(music: number, time: number, out: number) {
    return this.e.jp_layers(music, this.state, this.uni[U.hud + 5], time, out, SOUNDS)
  }

  voice(kind: number, hz: number, rate: number, seconds: number) {
    const n = Math.floor(rate * seconds)
    return new Float32Array(this.scratch(n * 4, (p) => this.e.jp_voice(kind, hz, rate, p, n)))
  }

  reverb(noise: Float32Array, rate: number) {
    const n = Math.floor(rate * 2.2)
    return new Float32Array(
      this.scratch(n * 4, (p) => {
        new Float32Array(this.e.memory.buffer, p, n).set(noise.subarray(0, n))
        this.e.jp_decay(rate, p, n)
      }),
    )
  }

  /** Upload these before the next mesh or the first frame uses the staging buffer. */
  stripMesh() {
    const at = this.at.stage,
      n = this.e.jp_strip_mesh(at, this.stage.byteLength / 2)
    const all = new Uint16Array(this.e.memory.buffer, at, n)
    let offset = 0
    const lods = Array.from(all.subarray(0, 3), (count) => {
      const first = offset
      offset += count * 2
      return { first, count }
    })
    return { ix: all.subarray(3), lods }
  }
  patchMesh() {
    const at = this.at.stage,
      half = this.stage.byteLength / 2
    const count = this.e.jp_patch_mesh(at, half / 4, at + half, half / 2)
    return { v: this.stage.subarray(1, 1 + this.stage[0]), ix: new Uint16Array(this.e.memory.buffer, at + half, count) }
  }
  prop(kind: number, lod: number) {
    return this.model((...out) => this.e.jp_prop(kind, lod, ...out), 10)
  }
  /** 0 is the rider and 1 the fox. */
  body(who: 0 | 1 | 2) {
    return this.model((...out) => this.e.jp_body(who, ...out), who === 1 ? 13 : RIDER_FLOATS)
  }

  /** Replace the boots and deck only. The stock mesh stays available for a reset. */
  fit(stock: Floats, mode: number) {
    const at = this.alloc(stock.byteLength)
    try {
      const v = new Float32Array(this.e.memory.buffer, at, stock.length)
      v.set(stock)
      const offset = this.e.jp_fit_gear(mode, at, v.length)
      if (!offset || offset >= v.length || offset % RIDER_FLOATS) throw new Error('incomplete rider model')
      return v.slice(offset)
    } finally {
      this.e.blood_free(at, stock.byteLength)
      this.refresh()
    }
  }

  private model(call: (...out: number[]) => void, floats: number): Model {
    const nv = 40000 * floats,
      ni = 240000
    const v = this.alloc(nv * 4),
      ix = this.alloc(ni * 4),
      sizes = this.alloc(16)
    // Older recordings have only the vertex and index counts.
    new Uint32Array(this.e.memory.buffer, sizes, 3)[2] = 0
    call(v, nv, ix, ni, sizes, 3)
    const [verts, indices, extra] = new Uint32Array(this.e.memory.buffer, sizes, 3)
    if (verts * floats + extra > nv || indices > ni) throw new Error('model too large')
    const out = {
      verts,
      indices,
      v: new Float32Array(this.e.memory.buffer, v, verts * floats + extra).slice(),
      ix: Uint16Array.from(new Uint32Array(this.e.memory.buffer, ix, indices)),
    }
    this.e.blood_free(v, nv * 4)
    this.e.blood_free(ix, ni * 4)
    this.e.blood_free(sizes, 16)
    this.refresh()
    return out
  }

  get boardX() {
    return this.uni[U.org] + this.uni[U.rider + 192 + 3]
  }
  get boardZ() {
    return this.uni[U.org + 2] + this.uni[U.rider + 192 + 11]
  }
  get air() {
    return this.uni[U.hud + 7]
  }
  get liftPosition() {
    return this.uni[U.hud + 39]
  }

  get hud() {
    const h = this.uni,
      o = U.hud
    return {
      mode: h[o],
      score: h[o + 1],
      flock: h[o + 2],
      metres: h[o + 3],
      speed: h[o + 4],
      zone: h[o + 5],
      fox: h[o + 6],
      air: this.air,
      lean: h[o + 8],
      tumble: h[o + 9],
      clock: h[o + 10],
      sink: h[o + 12],
      best: h[o + 13],
      u: h[o + 14],
      dir: h[o + 15],
      spin: h[o + 16],
      flip: h[o + 17],
      combo: h[o + 18],
      comboLeft: h[o + 19],
      press: h[o + 20],
      grind: h[o + 21],
      chain: h[o + 22],
      laid: h[o + 23],
      groom: h[o + 24],
      park: h[o + 25],
      twirl: h[o + 26],
      following: h[o + 27],
      gates: h[o + 28],
      world: h[o + 29],
      wear: h[o + 30],
      loose: h[o + 31],
      how: h[o + 32],
      fell: h[o + 33],
      skids: h[o + 34],
      saves: h[o + 35],
      skid: h[o + 36],
      chunk: h[o + 37],
      ground: h[o + 38],
      chair: h[o + 39] < 0 ? -1 : h[o + 39] % 1, // how far up a lift, from 0 to 1, or -1 when not on one
      lift: Math.floor(h[o + 39]), // and which one
      x: this.boardX,
      y: h[U.org + 1] + h[U.rider + 192 + 7],
      z: this.boardZ,
    }
  }

  /** This frame's events. */
  get events() {
    const u = this.uni,
      n = u[U.hud + 11]
    if (!n) return NO_EVENTS
    const out: GameEvent[] = []
    for (let i = 0; i < n; i++) {
      const o = U.events + i * 4
      out.push([u[o], u[o + 1], u[o + 2], u[o + 3]])
    }
    return out
  }
}
