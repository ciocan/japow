// The small map in the corner while riding a real mountain. North is up, and the arrow is the rider.

import { css, JACKETS } from './jackets'
import type { Other } from './others'
import { FIR, pointAt, type Resort } from './resort'

const SIZES = [300, 620, 0], // metres of mountain from one side to the other, and 0 for all of it
  STEP = 25 // metres between the lines of equal height

const INK = '#17326b',
  LIFT = '#e2412a',
  RIDER = '#ffc94d',
  EVERY_MS = 100 // between two pictures while others are about

/** Which of the sizes is on show. It is null when the map is off. */
export type Size = number | null

/** The size after this one: closer first, then further away, then off. */
export const next = (size: Size): Size => (size === null ? 0 : size === SIZES.length - 1 ? null : size + 1)

/** The middle of what the map shows, and the metres across it. */
export function window(size: number, x: number, z: number, map: Pick<Resort, 'x0' | 'z0' | 'cols' | 'rows' | 'step'>) {
  if (SIZES[size]) return { x, z, across: SIZES[size] }
  const wide = (map.cols - 1) * map.step,
    deep = (map.rows - 1) * map.step
  return { x: map.x0 + wide / 2, z: map.z0 + deep / 2, across: Math.hypot(wide, deep) }
}

const KEPT = 'japow-minimap'

/** The size the player left it at. */
function read(): Size {
  try {
    const kept = localStorage.getItem(KEPT)
    if (kept === 'off') return null
    const size = Number(kept ?? 1)
    return SIZES[size] === undefined ? 1 : size
  } catch {
    return 1
  }
}

const EVERY = 2 // points of the map for each pixel of the picture

/** The whole mountain as a picture. */
function paint(map: Resort) {
  const { rows, groom, sky, trees } = map,
    step = map.step * EVERY,
    wide = Math.floor((map.cols - 1) / EVERY),
    deep = Math.floor((rows - 1) / EVERY),
    picture = document.createElement('canvas')
  picture.width = wide
  picture.height = deep
  const c = picture.getContext('2d')!,
    image = c.createImageData(wide, deep),
    line = STEP * 100,
    base = map.base * 100
  for (let j = 0; j < deep; j++) {
    for (let i = 0; i < wide; i++) {
      const o = (j * map.cols + i) * EVERY,
        h = pointAt(map, o) * 100 + base,
        east = pointAt(map, o + EVERY) * 100 + base,
        south = pointAt(map, o + map.cols * EVERY) * 100 + base,
        at = Math.floor(h / line)
      // Light from the north-west, as on printed maps.
      let lit = Math.min(Math.max(1 + ((east - h + south - h) / (100 * step)) * -0.55, 0.62), 1.12)
      if (at !== Math.floor(east / line) || at !== Math.floor(south / line)) lit *= 0.86
      const piste = groom[o] / 255,
        wood = Math.min((1 - sky[o] / 255) * 2.1, 1) * (1 - piste),
        p = (j * wide + i) * 4
      image.data[p] = (206 - 64 * wood + 49 * piste) * lit
      image.data[p + 1] = (221 - 57 * wood + 34 * piste) * lit
      image.data[p + 2] = (240 - 44 * wood + 15 * piste) * lit
      image.data[p + 3] = 255
    }
  }
  c.putImageData(image, 0, 0)
  c.fillStyle = 'rgb(58 92 120 / .5)'
  for (let i = 0; i < trees.x.length; i++)
    if (trees.kind[i] === FIR)
      c.fillRect((trees.x[i] - map.x0) / step - 0.4, (trees.z[i] - map.z0) / step - 0.4, 0.8, 0.8)
  c.strokeStyle = c.fillStyle = LIFT
  c.lineWidth = 1.5
  for (const { line } of map.lifts) {
    const n = line.length / 3,
      ends = [0, n - 1].map((k) => [(line[k * 3] - map.x0) / step, (line[k * 3 + 2] - map.z0) / step])
    c.beginPath()
    c.moveTo(ends[0][0], ends[0][1])
    c.lineTo(ends[1][0], ends[1][1])
    c.stroke()
    for (const [x, y] of ends) c.fillRect(x - 3, y - 3, 6, 6)
  }
  return picture
}

export class Minimap {
  private readonly picture: HTMLCanvasElement
  private readonly c: CanvasRenderingContext2D
  private last = { x: Infinity, z: Infinity, dir: 0, wide: 0, size: null as Size, others: 0, time: 0 }
  size = read()

  constructor(
    private readonly at: HTMLCanvasElement,
    private readonly map: Resort,
  ) {
    this.picture = paint(map)
    this.c = at.getContext('2d')!
  }

  /** Change to the next size, or off. */
  change() {
    this.size = next(this.size)
    try {
      localStorage.setItem(KEPT, this.size === null ? 'off' : String(this.size))
    } catch {
      /* private windows may refuse */
    }
  }

  /** Draw it for a rider at x, z who faces `dir`. It costs nothing while it is hidden or nothing moves. */
  frame(x: number, z: number, dir: number, others: ReadonlyMap<number, Other>) {
    const { at, c, map, last, size } = this,
      wide = Math.round(at.clientWidth * Math.min(devicePixelRatio || 1, 2)),
      time = performance.now()
    if (!wide || size === null) return
    if (
      Math.hypot(x - last.x, z - last.z) < 0.5 &&
      Math.abs(dir - last.dir) < 0.02 &&
      wide === last.wide &&
      size === last.size &&
      others.size === last.others &&
      (!others.size || time - last.time < EVERY_MS)
    )
      return
    this.last = { x, z, dir, wide, size, others: others.size, time }
    if (at.width !== wide) at.width = at.height = wide
    const mid = window(size, x, z, map),
      k = wide / mid.across // pixels for each metre
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = '#cfe0f4'
    c.fillRect(0, 0, wide, wide)
    c.setTransform(
      k * map.step * EVERY,
      0,
      0,
      k * map.step * EVERY,
      wide / 2 - (mid.x - map.x0) * k,
      wide / 2 - (mid.z - map.z0) * k,
    )
    c.drawImage(this.picture, 0, 0)
    const r = wide / 132
    c.setTransform(1, 0, 0, 1, wide / 2, wide / 2)
    c.lineWidth = 2.4 * r
    c.strokeStyle = INK
    for (const o of others.values()) {
      if (!o.here) continue
      c.beginPath()
      c.arc((o.at[0] - mid.x) * k, (o.at[2] - mid.z) * k, 4.2 * r, 0, Math.PI * 2)
      c.stroke()
      c.fillStyle = css(JACKETS[o.colour][0])
      c.fill()
    }
    c.setTransform(r, 0, 0, r, wide / 2 + (x - mid.x) * k, wide / 2 + (z - mid.z) * k)
    c.rotate(dir)
    c.beginPath()
    c.moveTo(0, -11)
    c.lineTo(8, 9)
    c.lineTo(0, 4.5)
    c.lineTo(-8, 9)
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = 5
    c.strokeStyle = INK
    c.stroke()
    c.fillStyle = RIDER
    c.fill()
  }
}
