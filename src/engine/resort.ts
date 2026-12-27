// The map of a real resort: the shape of the ground, the trees, the lift and the country around. `tools/resort/bake.ts`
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

export interface LiftMap {
  /** x, y, z of the middle between the two cables, every `gap` metres from the bottom to the top. */
  line: Float32Array
  gap: number
  gauge: number // metres between the cables
  towers: Tower[]
}

/** A hut on the map, along the lift. */
export interface Shed {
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
  lift: LiftMap
  sheds: Shed[]
  names: Name[]
  /** The country around, in whole metres above the sea. */
  far: { cols: number; step: number; x0: number; z0: number; heights: Int16Array }
  start: { x: number; z: number; dir: number }
}

const MARK = 0x4a525332, // the file's first four bytes, and the version of its layout
  TREE = 4 // numbers a tree takes: x and z in 5 cm steps, height in centimetres, kind

type Head = Omit<Resort, keyof Layers | 'trees' | 'lift' | 'far'> & {
  trees: number
  lift: Omit<LiftMap, 'line'> & { points: number }
  far: Omit<Resort['far'], 'heights'>
}

const layout = (h: Head) => {
  const n = h.cols * h.rows
  return [
    [Float32Array, h.lift.points * 3],
    [Uint16Array, n],
    [Int16Array, n],
    [Uint16Array, h.trees * TREE],
    [Int16Array, h.far.cols * h.far.cols],
    [Uint8Array, n],
    [Uint8Array, n],
    [Uint8Array, n],
  ] as const
}

export function writeResort(r: Resort): Uint8Array<ArrayBuffer> {
  const { heights, across, groom, sun, sky, trees, lift, far, ...rest } = r
  const { line, ...lines } = lift,
    { heights: farHeights, ...farGrid } = far
  const head: Head = { ...rest, trees: trees.length, lift: { ...lines, points: line.length / 3 }, far: farGrid }
  const wood = Uint16Array.from(
    trees.flatMap((t) => [
      Math.round((t.x - r.x0) * 20),
      Math.round((t.z - r.z0) * 20),
      Math.round(t.tall * 100),
      t.kind,
    ]),
  )
  let text = JSON.stringify(head)
  text += ' '.repeat((4 - (text.length % 4)) % 4)
  const parts = [line, heights, across, wood, farHeights, groom, sun, sky]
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
  const { points: _, ...lines } = head.lift
  return {
    ...head,
    heights,
    across,
    groom,
    sun,
    sky,
    trees: Array.from({ length: head.trees }, (_tree, i) => ({
      x: head.x0 + wood[i * TREE] / 20,
      z: head.z0 + wood[i * TREE + 1] / 20,
      tall: wood[i * TREE + 2] / 100,
      kind: wood[i * TREE + 3],
    })),
    lift: { ...lines, line },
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
