// The small map in the corner while riding a real mountain. North is up, and the arrow is the rider.

import { FIR, type Resort } from './resort'

const SIZES = [300, 620, 0], // metres of mountain from one side to the other, and 0 for all of it
  STEP = 25 // metres between the lines of equal height

const INK = '#17326b',
  LIFT = '#e2412a',
  RIDER = '#ffc94d'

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

/** The whole mountain as a picture, one pixel for each point of the map. */
function paint(map: Resort) {
  const { cols, rows, step, heights, groom, sky } = map,
    picture = document.createElement('canvas')
  picture.width = cols
  picture.height = rows
  const c = picture.getContext('2d')!,
    image = c.createImageData(cols, rows)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const o = j * cols + i,
        h = heights[o] / 100 + map.base,
        east = heights[j * cols + Math.min(i + 1, cols - 1)] / 100 + map.base,
        south = heights[Math.min(j + 1, rows - 1) * cols + i] / 100 + map.base
      // Light from the north-west, as on printed maps.
      const lit = Math.min(Math.max(1 + ((east - h + south - h) / step) * -0.55, 0.62), 1.12)
      const wood = Math.min((1 - sky[o] / 255) * 2.1, 1) * (1 - groom[o] / 255),
        piste = groom[o] / 255
      const line = Math.floor(h / STEP) !== Math.floor(east / STEP) || Math.floor(h / STEP) !== Math.floor(south / STEP)
      const mix = [
        [206, 142, 255],
        [221, 164, 255],
        [240, 196, 255],
      ].map(([snow, trees, pressed]) => snow + (trees - snow) * wood + (pressed - snow) * piste)
      for (let k = 0; k < 3; k++) image.data[o * 4 + k] = Math.min(mix[k] * lit * (line ? 0.86 : 1), 255)
      image.data[o * 4 + 3] = 255
    }
  }
  c.putImageData(image, 0, 0)
  c.fillStyle = 'rgb(58 92 120 / .5)'
  for (const t of map.trees)
    if (t.kind === FIR) c.fillRect((t.x - map.x0) / step - 0.8, (t.z - map.z0) / step - 0.8, 1.6, 1.6)
  c.strokeStyle = c.fillStyle = LIFT
  c.lineWidth = 3
  for (const { line } of map.lifts) {
    const n = line.length / 3,
      ends = [0, n - 1].map((k) => [(line[k * 3] - map.x0) / step, (line[k * 3 + 2] - map.z0) / step])
    c.beginPath()
    c.moveTo(ends[0][0], ends[0][1])
    c.lineTo(ends[1][0], ends[1][1])
    c.stroke()
    for (const [x, y] of ends) c.fillRect(x - 6, y - 6, 12, 12)
  }
  return picture
}

export class Minimap {
  private readonly picture: HTMLCanvasElement
  private readonly c: CanvasRenderingContext2D
  private last = { x: Infinity, z: Infinity, dir: 0, wide: 0, size: null as Size }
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
  frame(x: number, z: number, dir: number) {
    const { at, c, map, last, size } = this,
      wide = Math.round(at.clientWidth * Math.min(devicePixelRatio || 1, 2))
    if (!wide || size === null) return
    if (
      Math.hypot(x - last.x, z - last.z) < 0.5 &&
      Math.abs(dir - last.dir) < 0.02 &&
      wide === last.wide &&
      size === last.size
    )
      return
    this.last = { x, z, dir, wide, size }
    if (at.width !== wide) at.width = at.height = wide
    const mid = window(size, x, z, map),
      k = wide / mid.across // pixels for each metre
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.fillStyle = '#cfe0f4'
    c.fillRect(0, 0, wide, wide)
    c.setTransform(k * map.step, 0, 0, k * map.step, wide / 2 - (mid.x - map.x0) * k, wide / 2 - (mid.z - map.z0) * k)
    c.drawImage(this.picture, 0, 0)
    const r = wide / 132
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
