// The map of a real resort: the shape of the ground, the trees, the lifts and the country around. `tools/resort/bake.ts`
// writes it from survey data, and the page, the tests and the module read it. x is metres east, z is metres south.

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

/** Undo `squeeze`, in place. */
function stretch<T extends Uint16Array | Int16Array | Uint8Array>(v: T, cols: number): T {
  for (let o = 1; o < v.length; o++) {
    const left = o % cols ? v[o - 1] : 0,
      above = o >= cols ? v[o - cols] : 0
    v[o] += left + above - (left && above ? v[o - cols - 1] : 0)
  }
  return v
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

/** Height of one point of the grid, in metres above `base`. */
export const pointAt = (r: Pick<Resort, 'heights' | 'lean' | 'cols' | 'step'>, o: number) => {
  const h = r.heights[o] / 100
  if (!r.lean) return h
  const [up, east, south] = r.lean
  return h + up + (o % r.cols) * r.step * east + Math.floor(o / r.cols) * r.step * south
}

/** The shadows of the trees on top of the mountain's own. Making them here saves a third of the download. */
export function shadows(
  r: Pick<Resort, 'cols' | 'rows' | 'step' | 'x0' | 'z0' | 'light' | 'heights' | 'lean' | 'trees' | 'shade'>,
): Uint8Array {
  const { cols, rows, step, x0, z0, light, trees, shade } = r,
    flat = Math.hypot(light[0], light[2]) || 1,
    // The way the shadows fall, and how much lower the light is after each metre.
    lx = -light[0] / flat,
    lz = -light[2] / flat,
    fall = light[1] / flat
  const out = new Uint8Array(cols * rows).fill(255)
  for (let n = 0; n < trees.x.length; n++) {
    const x = (trees.x[n] - x0) / step,
      z = (trees.z[n] - z0) / step,
      tall = trees.tall[n]
    // Bare branches let half of the light by, and firs hardly any.
    const fir = trees.kind[n] === FIR,
      wide = tall * (fir ? 0.2 : 0.24),
      dense = fir ? 0.85 : 0.42
    const root = pointAt(r, Math.min(Math.round(z), rows - 1) * cols + Math.min(Math.round(x), cols - 1))
    let past = false
    for (let s = 0; s < tall / fall && !past; s += step * 0.8) {
      for (let q = -wide - 0.7; q <= wide + 0.7; q += step * 0.8) {
        const i = Math.round(x + (lx * s - lz * q) / step),
          j = Math.round(z + (lz * s + lx * q) / step)
        if (i < 0 || j < 0 || i >= cols || j >= rows) continue
        const o = j * cols + i,
          dx = (i - x) * step,
          dz = (j - z) * step,
          off = Math.abs(dz * lx - dx * lz),
          // Where the ground falls away the shadow has further to go.
          over = (root + tall * 0.55 - (dx * lx + dz * lz) * fall - pointAt(r, o)) / tall
        if (over < -0.62) {
          past ||= Math.abs(q) < step
          continue
        }
        const half = wide * Math.max(1 - Math.abs(over) * 1.5, 0.12),
          soft = Math.min((half + 0.7 - off) / 1.4, 1)
        if (soft <= 0) continue
        const lit = 255 * (1 - dense * (1 - 0.6 * Math.min((off * off) / (half * half), 1)) * soft)
        if (lit < out[o]) out[o] = lit
      }
    }
  }
  for (let o = 0; o < out.length; o++) out[o] = Math.round((out[o] * shade[o]) / 255)
  return out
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
    const own = line.subarray(from, from + points * 3)
    from += points * 3
    return Object.assign(l, { line: own })
  })
  const { cols, rows, step } = head,
    nc = nodes(cols),
    sky = new Uint8Array(cols * rows)
  stretch(thin, nc)
  for (let j = 0; j < rows; j++) {
    const b = Math.floor(j / EVERY) * nc,
      t = (j % EVERY) / EVERY,
      below = t ? nc : 0
    for (let i = 0; i < cols; i++) {
      const o = b + Math.floor(i / EVERY),
        u = (i % EVERY) / EVERY,
        next = u ? 1 : 0
      const top = thin[o] + (thin[o + next] - thin[o]) * u,
        low = thin[o + below] + (thin[o + below + next] - thin[o + below]) * u
      sky[j * cols + i] = Math.round(top + (low - top) * t)
    }
  }
  const n = head.trees,
    trees: Forest = {
      x: new Float32Array(n),
      z: new Float32Array(n),
      tall: Float32Array.from(wood[2], (h) => h / PARTS),
      kind: wood[3],
    },
    wide = squares(cols, step)
  for (let q = 0, i = 0; q < count.length; q++) {
    for (let k = 0; k < count[q]; k++, i++) {
      trees.x[i] = head.x0 + (q % wide) * SQUARE + wood[0][i] / PARTS
      trees.z[i] = head.z0 + Math.floor(q / wide) * SQUARE + wood[1][i] / PARTS
    }
  }
  const r = {
    ...head,
    heights: stretch(heights, cols),
    across: stretch(across, cols),
    groom,
    shade,
    sky,
    trees,
    lifts,
    far: head.far.wooded ? { ...head.far, heights: farHeights, wood: wooded[0] } : { ...head.far, heights: farHeights },
    peak: head.peak && { ...head.peak, heights: stretch(wooded[1], head.peak.cols), wood: wooded[2] },
  }
  return { ...r, sun: shadows(r) }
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
  const y = curve(row(-1), row(0), row(1), row(2), fz - j) / 100
  return r.lean ? y + r.lean[0] + (fx * r.lean[1] + fz * r.lean[2]) * r.step : y
}

/** How pressed the snow is at a point, from 0 in powder to 1 on a piste. */
export function pressedAt(r: Resort, x: number, z: number): number {
  const fx = Math.min(Math.max((x - r.x0) / r.step, 0), r.cols - 1.001),
    fz = Math.min(Math.max((z - r.z0) / r.step, 0), r.rows - 1.001),
    i = Math.floor(fx),
    j = Math.floor(fz),
    row = (k: number) => {
      const o = (j + k) * r.cols + i
      return r.groom[o] + (r.groom[o + 1] - r.groom[o]) * (fx - i)
    }
  return (row(0) + (row(1) - row(0)) * (fz - j)) / 255
}

/** Whether a point is inside a house. */
export function indoors({ p }: House, x: number, z: number): boolean {
  let is = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1] > z !== p[j + 1] > z && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) is = !is
  return is
}

/** Metres from a point to the nearest wall of a house. */
function toWall({ p }: House, x: number, z: number): number {
  let least = Infinity
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const dx = p[i] - p[j],
      dz = p[i + 1] - p[j + 1],
      t = Math.min(Math.max(((x - p[j]) * dx + (z - p[j + 1]) * dz) / (dx * dx + dz * dz || 1), 0), 1)
    least = Math.min(least, Math.hypot(x - p[j] - dx * t, z - p[j + 1] - dz * t))
  }
  return least
}

/** The nearest place to a point where somebody can stand, facing down the piste, or down the slope beside one. */
export function landing(r: Resort, x: number, z: number): Start {
  const { cols, rows, step, x0, z0, across, groom, trees } = r,
    EDGE = 60, // metres from the edge of the map, where riders are turned back
    REACH = 60
  const inX = (v: number) => Math.min(Math.max(v, x0 + EDGE), x0 + (cols - 1) * step - EDGE),
    inZ = (v: number) => Math.min(Math.max(v, z0 + EDGE), z0 + (rows - 1) * step - EDGE)
  const cx = inX(x),
    cz = inZ(z),
    near: number[] = []
  for (let i = 0; i < trees.x.length; i++)
    if (Math.abs(trees.x[i] - cx) < REACH + 3 && Math.abs(trees.z[i] - cz) < REACH + 3) near.push(i)
  const houses = r.houses.filter(({ p }) => Math.hypot(p[0] - cx, p[1] - cz) < 400),
    towers = r.lifts.flatMap((l) => l.towers).filter((t) => Math.hypot(t.x - cx, t.z - cz) < REACH + 5)
  const free = (a: number, b: number) =>
    near.every((i) => Math.hypot(trees.x[i] - a, trees.z[i] - b) > 1.8) &&
    towers.every((t) => Math.hypot(t.x - a, t.z - b) > 2.5) &&
    houses.every((h) => !indoors(h, a, b) && toWall(h, a, b) > 3)
  let at = { x: cx, z: cz }
  search: for (let far = 0; far <= REACH; far += 1.5) {
    const n = Math.max(Math.round(far * 3), 1)
    for (let k = 0; k < n; k++) {
      const a = inX(cx + Math.sin((k / n) * Math.PI * 2) * far),
        b = inZ(cz + Math.cos((k / n) * Math.PI * 2) * far)
      if (!free(a, b)) continue
      at = { x: a, z: b }
      break search
    }
  }
  const o = Math.round((at.z - z0) / step) * cols + Math.round((at.x - x0) / step),
    // `across` grows to the right of somebody going down, by a metre for each metre.
    gx = (across[o + 1] - across[o - 1]) / (200 * step),
    gz = (across[o + cols] - across[o - cols]) / (200 * step),
    grows = Math.hypot(gx, gz)
  if (groom[o] > 100 && grows > 0.8 && grows < 1.2) return { ...at, dir: Math.atan2(gz, gx) }
  return {
    ...at,
    dir: Math.atan2(
      heightAt(r, at.x - 5, at.z) - heightAt(r, at.x + 5, at.z),
      heightAt(r, at.x, at.z + 5) - heightAt(r, at.x, at.z - 5),
    ),
  }
}
