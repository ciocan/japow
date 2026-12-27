// Shared by the scripts that turn survey data into a mountain: places, tiles, pictures and grids.

import { deflateSync, inflateSync } from 'node:zlib'
import { hirafu } from './sites/hirafu'
import { rusutsu } from './sites/rusutsu'

const SITES = [rusutsu, hirafu],
  asked = process.env.RESORT ?? rusutsu.name,
  found = SITES.find((s) => s.name === asked)
if (!found) throw new Error(`RESORT is one of ${SITES.map((s) => s.name).join(', ')}`)
/** The resort to work on. RESORT in the environment names it. */
export const site = found

export const DATA = new URL('./data/', import.meta.url).pathname
/** Where the files of this resort are. */
export const OWN = DATA + site.files
export const AGENT = { 'User-Agent': 'resort-terrain-script/1.0' }

export interface Place {
  lat: number
  lon: number
}

/** The origin of the map. x is metres east of it and z metres south. */
export const ORIGIN: Place = site.origin

const RAD = Math.PI / 180
const A = 6378137,
  E2 = 0.00669438002
const w = 1 - E2 * Math.sin(ORIGIN.lat * RAD) ** 2
/** Metres in one degree of latitude and of longitude at the origin, on the GRS80 ellipsoid Japan surveys with. */
export const NORTH_M = ((A * (1 - E2)) / w ** 1.5) * RAD
export const EAST_M = (A / Math.sqrt(w)) * Math.cos(ORIGIN.lat * RAD) * RAD

export const toMap = (p: Place) => ({ x: (p.lon - ORIGIN.lon) * EAST_M, z: (ORIGIN.lat - p.lat) * NORTH_M })
export const toPlace = (x: number, z: number): Place => ({
  lat: ORIGIN.lat - z / NORTH_M,
  lon: ORIGIN.lon + x / EAST_M,
})

/** Web map pixels at a zoom, as fractions. A tile is 256 of them. */
export function toPixel(p: Place, zoom: number) {
  const n = 256 * 2 ** zoom
  return {
    px: ((p.lon + 180) / 360) * n,
    py: ((1 - Math.asinh(Math.tan(p.lat * RAD)) / Math.PI) / 2) * n,
  }
}

// ── PNG ──────────────────────────────────────────────────────────────────────

export interface Picture {
  w: number
  h: number
  channels: number
  data: Uint8Array
}

/** Read a PNG of 8 bits a channel without interlacing, which is what map tiles are. */
export function readPng(file: Uint8Array): Picture {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  let at = 8,
    wide = 0,
    high = 0,
    kind = 0,
    palette: Uint8Array | null = null
  const parts: Uint8Array[] = []
  while (at < file.length) {
    const size = view.getUint32(at),
      name = String.fromCharCode(...file.subarray(at + 4, at + 8)),
      body = file.subarray(at + 8, at + 8 + size)
    if (name === 'IHDR') {
      wide = view.getUint32(at + 8)
      high = view.getUint32(at + 12)
      kind = body[9]
      if (body[8] !== 8 || body[12] !== 0) throw new Error(`PNG with ${body[8]} bits, interlace ${body[12]}`)
    } else if (name === 'PLTE') palette = body
    else if (name === 'IDAT') parts.push(body)
    at += size + 12
  }
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind]
  if (!channels) throw new Error(`PNG of kind ${kind}`)
  const raw = inflateSync(Buffer.concat(parts)),
    line = wide * channels,
    data = new Uint8Array(line * high)
  for (let y = 0; y < high; y++) {
    const filter = raw[y * (line + 1)]
    for (let i = 0; i < line; i++) {
      const o = y * line + i,
        left = i >= channels ? data[o - channels] : 0,
        up = y ? data[o - line] : 0,
        corner = y && i >= channels ? data[o - line - channels] : 0
      let add = 0
      if (filter === 1) add = left
      else if (filter === 2) add = up
      else if (filter === 3) add = (left + up) >> 1
      else if (filter === 4) {
        const p = left + up - corner,
          a = Math.abs(p - left),
          b = Math.abs(p - up),
          c = Math.abs(p - corner)
        add = a <= b && a <= c ? left : b <= c ? up : corner
      }
      data[o] = raw[y * (line + 1) + 1 + i] + add
    }
  }
  if (!palette) return { w: wide, h: high, channels, data }
  const rgb = new Uint8Array(wide * high * 3)
  for (let i = 0; i < wide * high; i++) rgb.set(palette.subarray(data[i] * 3, data[i] * 3 + 3), i * 3)
  return { w: wide, h: high, channels: 3, data: rgb }
}

function chunk(name: string, body: Uint8Array) {
  const out = Buffer.alloc(body.length + 12)
  out.writeUInt32BE(body.length, 0)
  out.write(name, 4, 'latin1')
  out.set(body, 8)
  out.writeUInt32BE(Bun.hash.crc32(out.subarray(4, body.length + 8)), body.length + 8)
  return out
}

export function writePng({ w: wide, h: high, channels, data }: Picture) {
  const line = wide * channels,
    raw = Buffer.alloc((line + 1) * high)
  for (let y = 0; y < high; y++) raw.set(data.subarray(y * line, (y + 1) * line), y * (line + 1) + 1)
  const head = Buffer.alloc(13)
  head.writeUInt32BE(wide, 0)
  head.writeUInt32BE(high, 4)
  head[8] = 8
  head[9] = { 1: 0, 3: 2, 4: 6 }[channels] ?? 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', new Uint8Array()),
  ])
}

// ── Grids ────────────────────────────────────────────────────────────────────

/** Heights or anything else on a square grid. Row 0 is the northern edge, column 0 the western. */
export class Grid {
  constructor(
    readonly x0: number,
    readonly z0: number,
    readonly step: number,
    readonly cols: number,
    readonly rows: number,
    readonly v: Float32Array = new Float32Array(cols * rows),
  ) {}

  at(x: number, z: number) {
    const fx = Math.min(Math.max((x - this.x0) / this.step, 0), this.cols - 1.001),
      fz = Math.min(Math.max((z - this.z0) / this.step, 0), this.rows - 1.001)
    const i = Math.floor(fx),
      j = Math.floor(fz),
      u = fx - i,
      t = fz - j,
      o = j * this.cols + i
    const { v, cols } = this
    return (v[o] * (1 - u) + v[o + 1] * u) * (1 - t) + (v[o + cols] * (1 - u) + v[o + cols + 1] * u) * t
  }

  async save(name: string) {
    const { x0, z0, step, cols, rows, v } = this
    await Bun.write(`${OWN}${name}.json`, JSON.stringify({ x0, z0, step, cols, rows }))
    await Bun.write(`${OWN}${name}.f32`, new Uint8Array(v.buffer, v.byteOffset, v.byteLength))
  }

  static async load(name: string) {
    const { x0, z0, step, cols, rows } = (await Bun.file(`${OWN}${name}.json`).json()) as Omit<Grid, 'v'>
    return new Grid(x0, z0, step, cols, rows, new Float32Array(await Bun.file(`${OWN}${name}.f32`).arrayBuffer()))
  }
}

// ── OpenStreetMap ────────────────────────────────────────────────────────────

export interface Thing {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  tags?: Record<string, string>
  geometry?: Place[]
  members?: { type: string; role: string; geometry?: Place[] }[]
}

export const things = async () => ((await Bun.file(`${OWN}osm.json`).json()) as { elements: Thing[] }).elements
