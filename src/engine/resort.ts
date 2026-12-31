// The map of a real resort: the shape of the ground, the trees, the lifts and the country around. `tools/resort/bake.ts`
// writes it from survey data, and the page, the tests and the module read it. x is metres east, z is metres south.

import { MAX_POSTS, SKATE_CM, WALK_CM } from './layout.gen'
import { assemble } from './survey'
export { heightAt, pressedAt, indoors, landing, pointAt, shadows } from './survey'

export const FIR = 0,
  BIRCH = 1,
  RIMED = 2 // a birch white with frozen fog

/** Every tree. The lists hold one number for each. */
export interface Forest {
  x: Float32Array
  z: Float32Array
  tall: Float32Array
  kind: Uint8Array
}

/** The tapered square posts need a wider wrap than the pipes. */
export const padRadius = (l: LiftMap) => (l.look.round ? 0.58 : 0.68)

export interface Tower {
  x: number
  z: number
  ground: number
  top: number // of the cables
}

export const QUAD = 0, // four seats under a hood
  PAIR = 1, // two seats in the open, on a rope that never slows down
  CABIN = 2,
  SIX = 3,
  SINGLE = 4

export interface LiftMap {
  name: string
  seat: number
  full: number // m/s out on the line
  creep: number // and inside a station
  every: number // seconds between chairs
  stay: number // seconds that a chair creeps at each end
  leave: number // the way that the nearest piste runs at the top
  look: Look
  /** Where people get off: 0 straight on, or out of the right side (1) or the left (-1) where the ground ahead climbs. */
  door: number
  /** x, y, z of the middle between the two cables, every `gap` metres from the bottom to the top. */
  line: Float32Array
  gap: number
  gauge: number // metres between the cables, less than 0 where people go up on the left
  towers: Tower[]
  /** The stations, bottom and top. */
  sheds: [Shed, Shed]
  /** 'both' when people ride it in both directions. Its other direction is a lift of its own on the same cable, 'back'. */
  way: 'up' | 'both' | 'back'
}

/** Colours that differ from lift to lift. */
export interface Look {
  post: 'brown' | 'navy' | 'green' | 'grey' | 'red'
  round?: true // its towers are tubes, and not square
  hood: 'white' | 'cream' | 'smoke' | 'none'
  cabin?: 'white' | 'black' // red without it
  gear: 'blue' | 'yellow' | 'brown' | 'grey' | 'red' | 'black' // the machinery inside the stations
}

/** `hall` is a long grey shed, `gable` has a steep pointed front, `dome` is round with a glass top and no walls, `stilts`
 *  is a grey box on short legs, `roof` is only a low roof on posts, `bare` is machinery in the open by a log hut, `deck`
 *  is the same on a steel platform, `pod` is machinery under a long cover on two legs, and `none` is machinery inside the
 *  station of another lift. */
export type Building = 'hall' | 'pod' | 'gable' | 'dome' | 'stilts' | 'roof' | 'bare' | 'deck' | 'none'

/** A station, in line with its lift. */
export interface Shed {
  kind: Building
  sign: string
  x: number
  z: number
  floor: number
  wide: number
  long: number
  high: number
  skin?: 'blue' | 'maroon' | 'black' | 'slate' // the colour of its walls or its cover, light grey without it
}

/** A place to start a ride, and the way to face there. */
export interface Start {
  x: number
  z: number
  dir: number
}

/** What a piste or a lift is called, and a place in the middle of it. */
export interface Name {
  text: string
  x: number
  z: number
  lift: boolean
  from: Start // the top of the piste, or the place to wait for the lift
}

/** Plan of one end in metres. Look down the line from the surveyed end.
 *  Across is positive on the right, along is positive towards the line.
 *  The painted lane, the hut and the ride all take their edges from here. */
export function platform(l: LiftMap, k: number) {
  const { line, gauge, door } = l,
    s = l.sheds[k]
  const i = k ? line.length - 3 : 0
  const dx = line.at(-3)! - line[0],
    dz = line.at(-1)! - line[2]
  const scale = (k ? -1 : 1) / Math.hypot(dx, dz)
  const along = ((s.x - line[i]) * dx + (s.z - line[i + 2]) * dz) * scale
  const room = s.kind === 'hall' || s.kind === 'gable' || s.kind === 'stilts'
  const edge = Math.abs(gauge) / 2
  const side = Math.sign(gauge)
  const half = room ? s.wide / 2 : s.kind === 'deck' ? 7.3 : edge + (k && l.way === 'up' ? 2.45 : 3.55)
  const rear = Math.min(-3.65, room ? along - s.long / 2 : 0)
  const front = Math.max(k ? 8.2 : 14.4, room || s.kind === 'dome' || s.kind === 'pod' ? along + s.long / 2 : 0)
  const left = s.kind === 'deck' ? -5.3 : !k && side > 0 && s.kind === 'bare' ? -edge - 1.45 : -half
  // At the west end of the two-way gondola the base faces the platform
  // for the ride back. Keep the queue on its own side of that exit.
  const gate = k ? 0 : room || s.kind === 'none' ? (l.way === 'both' ? 3.25 : 6.8) : 0
  // Gondola 1 shares the east hall. Its cable meets the wall at an
  // angle. The distance is to the doorway, along the passenger lane.
  const reach = s.kind === 'none' ? 10.64 : half
  const staff = ['bare', 'pod', 'dome'].includes(s.kind)
  const hut = staff ? (k ? [door < 0 ? -7.6 : 7.6, s.kind === 'bare' ? 7 : 5] : [-1.35 * side, -6.75]) : [0, 0]
  // Keep both posts inside the ropes, with room for an upright board.
  const aisle = gauge * 0.5 + side * 1.72
  const readers = gate ? [side * (reach - 0.26), gate, 1.7] : [aisle, rear + 0.28, 1.59]
  // The ropes can run well past a wall. Only a solid room or a
  // staff hut comes between the rider and the camera.
  let walls = [0, 0, 0, 0, 0]
  if (room) walls = [0, along, s.wide / 2, s.long / 2, s.floor + s.high]
  if (staff) walls = [...hut, 1.75, 2.2, s.floor + 3.8]
  if (s.kind === 'deck') walls = [5.7, 3, 1.26, 1.85, s.floor + 3.2]
  return { rear, front, left, right: half, gate, reach, hut, readers, walls }
}

/** The first seventeen numbers describe the line. The two sets
 *  of fourteen after them are the station limits in game/station.blood. */
export function liftData(l: LiftMap, _: number, all: LiftMap[]) {
  const {
    gap,
    gauge,
    leave,
    full,
    creep,
    every,
    stay,
    seat,
    sheds: [bottom, top],
    door,
  } = l
  const enclosed = top.kind !== 'bare' && top.kind !== 'roof'
  const data = [
    gap,
    gauge,
    leave,
    full,
    creep,
    every,
    stay,
    seat,
    top.x,
    top.z,
    top.long,
    top.wide,
    door,
    Number(enclosed),
    bottom.x,
    bottom.z,
    bottom.long,
  ]
  for (const k of [0, 1]) {
    const p = platform(l, k)
    // A transfer can end inside the base of another lift. Carry
    // the rider through the shared hall before closing the gate.
    const host =
      l.sheds[k].kind !== 'none'
        ? -1
        : all.findIndex((other) => {
            const b = other.sheds[0],
              s = l.sheds[k]
            return b.kind === 'gable' && Math.hypot(s.x - b.x, s.z - b.z) < b.long / 2
          })
    data.push(p.left, p.right, p.rear, p.front, p.gate, p.reach, ...p.hut, host + 1, ...p.walls)
  }
  if (l.way !== 'back') {
    if (l.towers.length > MAX_POSTS) throw Error('Too many towers on a lift')
    data.push(padRadius(l))
    for (const t of l.towers) data.push(t.x, t.top, t.z)
  }
  return data
}

/** The survey gives the loading stripe. Start a few pushes
 *  behind it, clear of the chairs passing on the rope. */
export function lineup(map: Resort, place: Name): Start {
  const { from } = place
  if (!place.lift) return from
  const lift = map.lifts.find((l) => l.name === place.text)
  if (!lift) return from
  const { x, z, dir } = from,
    out = ((lift.seat === CABIN ? WALK_CM : SKATE_CM) * Math.sign(lift.gauge)) / 100
  return {
    x: x - 4.65 * Math.sin(dir) + out * Math.cos(dir),
    z: z + 4.65 * Math.cos(dir) + out * Math.sin(dir),
    dir,
  }
}

export interface House {
  look: 'tower' | 'hotel' | 'lodge' | 'plain'
  floor: number
  high: number
  wall?: [number, number, number] // its colour, where the look does not say enough
  p: number[] // x and z of each corner
}

export interface Road {
  wide: number
  clear: number // how much of the asphalt shows, from 0 to 1
  p: number[] // x and z of each bend
}

/** Layers of the grid, `cols` by `rows` points `step` metres apart. Row 0 is the northern edge. */
interface Layers {
  heights: Uint16Array // centimetres above `base`
  across: Int16Array // centimetres from the middle of the nearest piste, less than 0 on its left
  groom: Uint8Array // 0 powder, 255 pressed
  shade: Uint8Array // how much of the sun the mountain itself lets through
  sky: Uint8Array // how much of the sky the trees let through
}

/** A square of land outside the map, `cols` points along each side. */
export interface Country {
  cols: number
  step: number
  x0: number
  z0: number
  heights: Int16Array // whole metres above the sea
  wood?: Uint8Array // the share of the ground under trees
}

export interface Resort extends Layers {
  cols: number
  rows: number
  step: number
  x0: number
  z0: number
  base: number // metres above the sea that y = 0 stands for
  /** `heights` only reach 655 m, and some mountains are taller. Theirs lie above a plane that is `up` metres over `base`
   *  at the first point, and rises by so many metres for each metre east and south of it. */
  lean?: [up: number, east: number, south: number]
  light: [number, number, number] // the way to the sun
  sun: Uint8Array // how much of the sun reaches the snow, made by `shadows`
  trees: Forest
  lifts: LiftMap[]
  names: Name[]
  houses: House[]
  roads: Road[]
  /** The country around. Without `wood` its forest is guessed from how steep it is. */
  far: Country
  /** One mountain of that country with more detail, where there is one that everybody looks at. */
  peak?: Country
  start: Start
  facing?: number // the way the view from above looks at first, which is south without it
}

const MARK = 0x4a525337, // the file's first four bytes, and the version of its layout
  SQUARE = 32, // metres along the squares that trees are kept in
  PARTS = 4, // a tree's place and height are kept in quarters of a metre
  EVERY = 4 // the sky changes slowly, so only every fourth point of it is kept each way

type Land = Omit<Country, 'heights' | 'wood'> & { wooded?: true }
type Head = Omit<Resort, keyof Layers | 'trees' | 'lifts' | 'far' | 'peak' | 'sun'> & {
  trees: number
  lifts: (Omit<LiftMap, 'line'> & { points: number })[]
  far: Land
  peak?: Land
}
const landOf = ({ heights: _heights, wood, ...land }: Country): Land => (wood ? { ...land, wooded: true } : land)

const nodes = (n: number) => Math.ceil((n - 1) / EVERY) + 1,
  squares = (n: number, step: number) => Math.floor(((n - 1) * step) / SQUARE) + 1

const layout = (h: Head) => {
  const n = h.cols * h.rows,
    peak = (h.peak?.cols ?? 0) ** 2
  return [
    [Float32Array, h.lifts.reduce((all, l) => all + l.points, 0) * 3],
    [Uint16Array, n],
    [Int16Array, n],
    [Int16Array, h.far.cols * h.far.cols],
    [Uint8Array, n],
    [Uint8Array, n],
    [Uint8Array, nodes(h.cols) * nodes(h.rows)],
    [Uint8Array, squares(h.cols, h.step) * squares(h.rows, h.step)],
    [Uint8Array, h.trees],
    [Uint8Array, h.trees],
    [Uint8Array, h.trees],
    [Uint8Array, h.trees],
    [Uint8Array, h.far.wooded ? h.far.cols ** 2 : 0],
    [Int16Array, peak],
    [Uint8Array, h.peak?.wooded ? peak : 0],
  ] as const
}

/** Smooth ground follows from its neighbours. Kept as the difference from that, it packs three times smaller. */
function squeeze<T extends Uint16Array | Int16Array | Uint8Array>(v: T, cols: number): T {
  const out = v.slice() as T
  for (let o = v.length - 1; o > 0; o--) {
    const left = o % cols ? v[o - 1] : 0,
      above = o >= cols ? v[o - cols] : 0
    out[o] = v[o] - left - above + (left && above ? v[o - cols - 1] : 0)
  }
  return out
}

/** Quarters of a metre from the edge of the map. */
const at = (v: number, from: number) => Math.round((v - from) * PARTS)

/** The trees in the order of their squares: how many each square has, and then their places inside it. */
function pack({ trees, x0, z0, cols, rows, step }: Pick<Resort, 'trees' | 'x0' | 'z0' | 'cols' | 'rows' | 'step'>) {
  const wide = squares(cols, step),
    count = new Uint8Array(wide * squares(rows, step)),
    n = trees.x.length
  const square = (i: number) =>
    Math.floor(at(trees.z[i], z0) / (SQUARE * PARTS)) * wide + Math.floor(at(trees.x[i], x0) / (SQUARE * PARTS))
  const order = Array.from({ length: n }, (_, i) => i).toSorted(
    (a, b) => square(a) - square(b) || trees.x[a] - trees.x[b],
  )
  for (const i of order) if (++count[square(i)] === 0) throw new Error('Too many trees in one square')
  const list = (f: (i: number) => number) => Uint8Array.from(order, f)
  return [
    count,
    list((i) => at(trees.x[i], x0) % (SQUARE * PARTS)),
    list((i) => at(trees.z[i], z0) % (SQUARE * PARTS)),
    list((i) => Math.min(Math.round(trees.tall[i] * PARTS), 255)),
    list((i) => trees.kind[i]),
  ]
}

export function writeResort(r: Resort): Uint8Array<ArrayBuffer> {
  const { heights, across, groom, shade, sky, sun: _made, trees, lifts, far, peak, ...rest } = r
  const line = Float32Array.from(lifts.flatMap((l) => [...l.line]))
  const head: Head = {
    ...rest,
    trees: trees.x.length,
    lifts: lifts.map(({ line: own, ...l }) => Object.assign(l, { points: own.length / 3 })),
    far: landOf(far),
  }
  if (peak) head.peak = landOf(peak)
  const nc = nodes(r.cols),
    thin = Uint8Array.from(
      { length: nc * nodes(r.rows) },
      (_, o) => sky[Math.min(Math.floor(o / nc) * EVERY, r.rows - 1) * r.cols + Math.min((o % nc) * EVERY, r.cols - 1)],
    )
  let text = JSON.stringify(head)
  text += ' '.repeat((4 - (text.length % 4)) % 4)
  const parts = [
    line,
    squeeze(heights, r.cols),
    squeeze(across, r.cols),
    far.heights,
    groom,
    shade,
    squeeze(thin, nc),
    ...pack(r),
    far.wood ?? new Uint8Array(),
    peak ? squeeze(peak.heights, peak.cols) : new Int16Array(),
    peak?.wood ?? new Uint8Array(),
  ]
  const out = new Uint8Array(8 + text.length + parts.reduce((n, p) => n + p.byteLength + 3, 0))
  const view = new DataView(out.buffer)
  view.setUint32(0, MARK)
  view.setUint32(4, text.length, true)
  out.set(new TextEncoder().encode(text), 8)
  let at = 8 + text.length
  for (const p of parts) {
    out.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), at)
    at = (at + p.byteLength + 3) & ~3
  }
  return out.slice(0, at)
}

const broken = () => new Error('The map is damaged')

export function readResort(file: ArrayBuffer): Resort {
  if (file.byteLength < 8) throw broken()
  const view = new DataView(file),
    size = view.getUint32(4, true)
  if (view.getUint32(0) !== MARK || size > file.byteLength - 8) throw broken()
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 8, size))) as Head
  if (
    ![head.cols, head.rows, head.step, head.trees].every(Number.isFinite) ||
    head.cols < 1 ||
    head.rows < 1 ||
    head.step <= 0 ||
    head.trees < 0 ||
    !Number.isInteger(head.cols) ||
    !Number.isInteger(head.rows) ||
    size % 4
  )
    throw broken()
  let at = 8 + size
  const parts = layout(head).map(([Kind, n]) => {
    if (!Number.isSafeInteger(n) || n < 0 || at + n * Kind.BYTES_PER_ELEMENT > file.byteLength) throw broken()
    const part = new Kind(file, at, n)
    at = (at + part.byteLength + 3) & ~3
    return part
  })
  const wooded = parts.splice(-3) as [Uint8Array, Int16Array, Uint8Array]
  const [line, heights, across, farHeights, groom, shade, thin, count, ...wood] = parts as [
    Float32Array,
    Uint16Array,
    Int16Array,
    Int16Array,
    ...Uint8Array[],
  ]
  let from = 0
  const lifts = head.lifts.map(({ points, ...l }) => {
    const own = line.slice(from, from + points * 3)
    from += points * 3
    return Object.assign(l, { line: own })
  })
  const r = {
    ...head,
    heights,
    across,
    groom,
    shade,
    sky: thin,
    trees: { count, wood, wide: squares(head.cols, head.step), tight: nodes(head.cols) },
    lifts,
    far: head.far.wooded
      ? { ...head.far, heights: farHeights.slice(), wood: wooded[0].slice() }
      : { ...head.far, heights: farHeights.slice() },
    peak: head.peak && { ...head.peak, heights: wooded[1], wood: wooded[2].slice() },
  }
  return assemble(r)
}

/** Fetch a map, and tell how much of it is here, from 0 to 1. The file is gzipped, because servers do not squeeze files
 *  they do not know. */
export async function fetchResort(name: string, signal: AbortSignal, onPart: (share: number) => void): Promise<Resort> {
  const r = await fetch(`/resorts/${name}.bin`, { signal })
  // A server that has no such file may answer with the page instead.
  if (!r.ok || !r.body || r.headers.get('content-type')?.includes('html')) throw new Error('There is no map here')
  const size = Number(r.headers.get('content-length'))
  let here = 0
  const counted = r.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(part, out) {
        here += part.length
        if (size) onPart(Math.min(here / size, 1))
        out.enqueue(part)
      },
    }),
  )
  return readResort(await new Response(counted.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
