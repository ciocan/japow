// The map of a real resort: the shape of the ground, the trees, the lifts and the country around. `tools/resort/bake.ts`
// writes it from survey data, and the page, the tests and the module read it. x is metres east, z is metres south.

export const FIR = 0,
  BIRCH = 1,
  RIMED = 2 // a birch white with frozen fog

export interface Tree {
  x: number
  z: number
  tall: number
  kind: number
}

export interface Tower {
  x: number
  z: number
  ground: number
  top: number // of the cables
}

export const QUAD = 0, // four seats under a hood
  PAIR = 1, // two seats in the open, on a rope that never slows down
  CABIN = 2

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
  gauge: number // metres between the cables
  towers: Tower[]
  /** The stations, bottom and top. */
  sheds: [Shed, Shed]
}

/** Colours that differ from lift to lift. */
export interface Look {
  post: 'brown' | 'navy' | 'green'
  hood: 'white' | 'cream' | 'none'
  gear: 'blue' | 'yellow' | 'brown' // the machinery inside the stations
}

/** `hall` is a long grey shed, `gable` has a steep pointed front, `dome` is round with a glass top and no walls, `stilts`
 *  is a grey box on short legs, `roof` is only a low roof on posts, and `bare` is machinery in the open by a log hut. */
export type Building = 'hall' | 'gable' | 'dome' | 'stilts' | 'roof' | 'bare'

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
}

/** What a piste or a lift is called, and a place in the middle of it. */
export interface Name {
  text: string
  x: number
  z: number
  lift: boolean
}

/** Layers of the grid, `cols` by `rows` points `step` metres apart. Row 0 is the northern edge. */
interface Layers {
  heights: Uint16Array // centimetres above `base`
  across: Int16Array // centimetres from the middle of the nearest piste, less than 0 on its left
  groom: Uint8Array // 0 powder, 255 pressed
  sun: Uint8Array // how much of the sun the trees let through
  sky: Uint8Array // and of the sky
}

export interface Resort extends Layers {
  cols: number
  rows: number
  step: number
  x0: number
  z0: number
  base: number // metres above the sea that y = 0 stands for
  light: [number, number, number] // the way to the sun that `sun` was made for
  trees: Tree[]
  lifts: LiftMap[]
  names: Name[]
  /** The country around, in whole metres above the sea. */
  far: { cols: number; step: number; x0: number; z0: number; heights: Int16Array }
  start: { x: number; z: number; dir: number }
}

const MARK = 0x4a525335, // the file's first four bytes, and the version of its layout
  TREE = 4 // numbers a tree takes: x and z in sixteenths of a metre, height in centimetres, kind

type Head = Omit<Resort, keyof Layers | 'trees' | 'lifts' | 'far'> & {
  trees: number
  lifts: (Omit<LiftMap, 'line'> & { points: number })[]
  far: Omit<Resort['far'], 'heights'>
}

const layout = (h: Head) => {
  const n = h.cols * h.rows
  return [
    [Float32Array, h.lifts.reduce((all, l) => all + l.points, 0) * 3],
    [Uint16Array, n],
    [Int16Array, n],
    [Uint16Array, h.trees * TREE],
    [Int16Array, h.far.cols * h.far.cols],
    [Uint8Array, n],
    [Uint8Array, n],
    [Uint8Array, n],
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

/** Undo `squeeze`, in place. */
function stretch<T extends Uint16Array | Int16Array | Uint8Array>(v: T, cols: number): T {
  for (let o = 1; o < v.length; o++) {
    const left = o % cols ? v[o - 1] : 0,
      above = o >= cols ? v[o - cols] : 0
    v[o] += left + above - (left && above ? v[o - cols - 1] : 0)
  }
  return v
}

export function writeResort(r: Resort): Uint8Array<ArrayBuffer> {
  const { heights, across, groom, sun, sky, trees, lifts, far, ...rest } = r
  const { heights: farHeights, ...farGrid } = far,
    line = Float32Array.from(lifts.flatMap((l) => [...l.line]))
  const head: Head = {
    ...rest,
    trees: trees.length,
    lifts: lifts.map(({ line: own, ...l }) => Object.assign(l, { points: own.length / 3 })),
    far: farGrid,
  }
  const wood = Uint16Array.from(
    trees.flatMap((t) => [
      Math.round((t.x - r.x0) * 16),
      Math.round((t.z - r.z0) * 16),
      Math.round(t.tall * 100),
      t.kind,
    ]),
  )
  let text = JSON.stringify(head)
  text += ' '.repeat((4 - (text.length % 4)) % 4)
  const parts = [
    line,
    squeeze(heights, r.cols),
    squeeze(across, r.cols),
    wood,
    farHeights,
    groom,
    sun,
    squeeze(sky, r.cols),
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
  let at = 8 + size
  const parts = layout(head).map(([Kind, n]) => {
    if (at + n * Kind.BYTES_PER_ELEMENT > file.byteLength) throw broken()
    const part = new Kind(file, at, n)
    at = (at + part.byteLength + 3) & ~3
    return part
  })
  const [line, heights, across, wood, farHeights, groom, sun, sky] = parts as [
    Float32Array,
    Uint16Array,
    Int16Array,
    Uint16Array,
    Int16Array,
    Uint8Array,
    Uint8Array,
    Uint8Array,
  ]
  let from = 0
  const lifts = head.lifts.map(({ points, ...l }) => {
    const own = line.subarray(from, from + points * 3)
    from += points * 3
    return Object.assign(l, { line: own })
  })
  return {
    ...head,
    heights: stretch(heights, head.cols),
    across: stretch(across, head.cols),
    groom,
    sun,
    sky: stretch(sky, head.cols),
    trees: Array.from({ length: head.trees }, (_tree, i) => ({
      x: head.x0 + wood[i * TREE] / 16,
      z: head.z0 + wood[i * TREE + 1] / 16,
      tall: wood[i * TREE + 2] / 100,
      kind: wood[i * TREE + 3],
    })),
    lifts,
    far: { ...head.far, heights: farHeights },
  }
}

/** Fetch a map. The file is gzipped, because servers do not squeeze files they do not know. */
export async function fetchResort(name: string): Promise<Resort> {
  const r = await fetch(`/resorts/${name}.bin`)
  // A server that has no such file may answer with the page instead.
  if (!r.ok || !r.body || r.headers.get('content-type')?.includes('html')) throw new Error('There is no map here')
  return readResort(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

/** A smooth curve through b and c, `t` of the way between them. `hillHeight` in game/hill.blood does the same. */
const curve = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))

/** Height of the snow at a point, in metres above `base`. */
export function heightAt(r: Resort, x: number, z: number): number {
  const fx = Math.min(Math.max((x - r.x0) / r.step, 1), r.cols - 2.001),
    fz = Math.min(Math.max((z - r.z0) / r.step, 1), r.rows - 2.001)
  const i = Math.floor(fx),
    j = Math.floor(fz)
  const row = (k: number) => {
    const o = (j + k) * r.cols + i,
      h = r.heights
    return curve(h[o - 1], h[o], h[o + 1], h[o + 2], fx - i)
  }
  return curve(row(-1), row(0), row(1), row(2), fz - j) / 100
}
