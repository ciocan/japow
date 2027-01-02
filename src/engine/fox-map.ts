import type { Choice } from './fox-book'
import { smooth, type FoxRun } from './fox-line'
import type { Menu } from './fox-run'
import { aim, type Orbit } from './overview'
import { heightAt, type Resort } from './resort'
import type { Workspace } from './resort-module'

type Path = { start: number; end: number; done: boolean; index: number }
type Span = { low: number; high: number; min: number; max: number }

/** Fit all the bends between the edges of the part of the picture the menu leaves clear.
 * At depth z a point projects to (x - centre) / (distance + z). Each point puts a lower
 * and upper bound on the centre. The first distance where the two bounds meet fits. */
function span(low: number, high: number): Span {
  return { low, high, min: Infinity, max: -Infinity }
}
function include(span: Span, x: number, z: number) {
  span.min = Math.min(span.min, x - span.low * z)
  span.max = Math.max(span.max, x - span.high * z)
}
function distance(span: Span) {
  return (span.max - span.min) / (span.high - span.low)
}
function middle(span: Span, far: number) {
  return (span.min + span.max - far * (span.low + span.high)) * 0.5
}

/** The overview owns this layer. One path per line, including the actual turns chosen for the next ride. */
export class FoxMap {
  private readonly paths: Path[]
  private readonly world: Float64Array
  private readonly positions: Float64Array
  private width = 0
  private height = 0
  private panel = 0
  private index = -1

  constructor(
    map: Resort,
    readonly menu: Menu,
    route: (choice: Choice) => FoxRun,
    private select: (index: number) => void,
  ) {
    const points: number[] = []
    this.paths = menu.entries.map(({ choice, progress }, index) => {
      const start = points.length
      const line = smooth(route(choice).points)
      // Thin out points only when the two would land on nearly the same pixel.
      for (let j = 0; j < line.length; j += 2) {
        const x = line[j],
          z = line[j + 1]
        if (points.length > start && j < line.length - 2 && Math.hypot(x - points.at(-3)!, z - points.at(-1)!) < 5)
          continue
        points.push(x, heightAt(map, x, z) + 1, z)
      }
      return { start, end: points.length, done: progress.done, index }
    })
    this.world = new Float64Array(points)
    this.positions = new Float64Array(points.length)
  }

  /** Reframe only on a new selection or resize. The rider can still turn and zoom the mountain. */
  focus(
    width: number,
    height: number,
    aspect: number,
    panel: Pick<HTMLElement, 'offsetWidth' | 'offsetHeight'> | null,
  ): Orbit | null {
    const portrait = width < height
    const size = portrait ? panel?.offsetHeight : panel?.offsetWidth
    if (!size || !width || !height) return null
    if (this.width === width && this.height === height && this.panel === size && this.index === this.menu.index)
      return null
    this.width = width
    this.height = height
    this.panel = size
    this.index = this.menu.index
    const path = this.paths[this.index],
      p = this.world
    const first = path.start,
      last = path.end - 3
    const yaw = Math.atan2(p[first] - p[last], p[last + 2] - p[first + 2]) + (portrait ? 0.47 : 0.74)
    const pitch = 1.02
    const { right, up, ahead, tan } = aim({ x: 0, y: 0, z: 0, pitch, yaw, far: 1 }, aspect)
    const edge = Math.min(56, width * 0.1),
      top = Math.min(104, height * 0.24),
      bottom = portrait ? size + 50 : Math.min(height * 0.16, 72)
    const horizontal = span(
      ((2 * edge) / width - 1) * tan * aspect,
      (1 - (2 * (edge + (portrait ? 0 : size + 20))) / width) * tan * aspect,
    )
    const vertical = span(((2 * bottom) / height - 1) * tan, (1 - (2 * top) / height) * tan)
    const centre = [0, 1, 2].map((j) => (p[first + j] + p[last + j]) * 0.5)
    let front = 0
    for (let i = path.start; i < path.end; i += 3) {
      const along = (axis: number[]) =>
        axis[0] * (p[i] - centre[0]) + axis[1] * (p[i + 1] - centre[1]) + axis[2] * (p[i + 2] - centre[2])
      const z = along(ahead)
      front = Math.max(front, -z)
      include(horizontal, along(right), z)
      include(vertical, along(up), z)
    }
    const far = Math.max(350, front + 160, distance(horizontal), distance(vertical))
    const [x, y, z] = centre.map((v, j) => v + right[j] * middle(horizontal, far) + up[j] * middle(vertical, far))
    return { x, y, z, pitch, yaw, far }
  }

  pick(x: number, y: number) {
    const near = closestLine(this.paths, this.positions, x, y)
    if (near >= 0) this.select(near)
  }

  draw(work: Workspace, ink: CanvasRenderingContext2D, k: number, view: ArrayLike<number>, org: number[]) {
    const { positions: p, world, width, height } = this
    if (this.index < 0) return
    const at = work.reserve((16 + world.length) * 8)
    new Float64Array(work.buffer, at, 16).set(view)
    const data = new Float64Array(work.buffer, at + 16 * 8, world.length)
    for (let i = 0; i < world.length; i++) data[i] = world[i] - org[i % 3]
    work.e.jp_points(at, 16, data.byteOffset, data.length)
    for (let j = 0; j < p.length; j += 3) {
      p[j] = (1 + data[j]) * 0.5 * width
      p[j + 1] = (1 - data[j + 1]) * 0.5 * height
      p[j + 2] = data[j + 2]
    }
    ink.save()
    ink.scale(k, k)
    ink.lineJoin = 'round'
    ink.lineCap = 'round'
    function trace({ start, end, done }: Path, on = false) {
      ink.setLineDash(done || on ? [] : [4, 6])
      ink.beginPath()
      let pen = false
      for (let i = start; i < end; i += 3) {
        if (p[i + 2] <= 0 || Math.abs(p[i]) > width * 3 || Math.abs(p[i + 1]) > height * 3) {
          pen = false
          continue
        }
        if (pen) ink.lineTo(p[i], p[i + 1])
        else ink.moveTo(p[i], p[i + 1])
        pen = true
      }
      ink.strokeStyle = on ? '#102858' : done ? '#102858b0' : '#17326b8a'
      ink.lineWidth = on ? 8 : done ? 5 : 2.4
      ink.stroke()
      if (done || on) {
        ink.strokeStyle = on ? '#ffcd48' : '#97ffea'
        ink.lineWidth = on ? 4 : 2.5
        ink.stroke()
      }
    }
    for (const path of this.paths) if (path.index !== this.index) trace(path)
    const chosen = this.paths[this.index]
    trace(chosen, true)
    for (const [j, label] of [
      [chosen.start, 'Start'],
      [chosen.end - 3, 'Finish'],
    ] as const) {
      if (p[j + 2] <= 0) continue
      ink.fillStyle = label === 'Start' ? '#ffcd48' : '#fff'
      ink.strokeStyle = '#102858'
      ink.lineWidth = 3
      ink.beginPath()
      ink.arc(p[j], p[j + 1], 6, 0, Math.PI * 2)
      ink.fill()
      ink.stroke()
      ink.textAlign = 'center'
      ink.lineWidth = 5
      ink.font = '900 15px "Zen Maru Gothic", sans-serif'
      const y = p[j + 1] + (label === 'Start' ? -14 : 24)
      ink.strokeText(label, p[j], y)
      ink.fillText(label, p[j], y)
    }
    ink.restore()
  }
}

// A thumb can land between two bends. At full zoom they can be far apart.
export function closestLine(paths: Path[], p: Float64Array, x: number, y: number) {
  let best = 21 * 21,
    near = -1
  for (const { start, end, index } of paths) {
    for (let i = start + 3; i < end; i += 3) {
      if (p[i - 1] <= 0 || p[i + 2] <= 0) continue
      const u = p[i] - p[i - 3],
        v = p[i + 1] - p[i - 2]
      const a = x - p[i - 3],
        b = y - p[i - 2]
      const length = u * u + v * v
      const t = length ? Math.max(0, Math.min(1, (a * u + b * v) / length)) : 0
      const d = (a - u * t) ** 2 + (b - v * t) ** 2
      if (d < best) {
        best = d
        near = index
      }
    }
  }
  return near
}
