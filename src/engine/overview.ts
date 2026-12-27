// The view of a real mountain from above. The ride stands still while it is open, so the page moves the camera itself.
// Dragging turns the mountain, two fingers or the wheel zoom, and two fingers or the right button move across it. The
// arrows, + and -, and W, A, S and D do the same.

import { type Game, U } from './module'
import { heightAt, type Resort } from './resort'

/** A camera that looks at a point. Metres on the map, and `yaw` is the way it looks: 0 north, and more to the right. */
export interface Orbit {
  x: number
  y: number
  z: number
  far: number // metres from the point
  yaw: number
  pitch: number // how far down it looks, in radians
}

const NEAR = 4,
  FAR = 16_000,
  CLOSEST = 60,
  FURTHEST = 8000,
  LOW = 0.2,
  HIGH = 1.5,
  BACK = 14 // metres from the rider at which the view from above gives way to the ride

/** Tangent of half the height of the picture, wider on a tall screen so that the mountain fits across it. */
const lens = (aspect: number) => (aspect < 1 ? 0.7 : 0.42)

const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high)

/** The camera's place, its directions, and the matrix from the map to the picture, column by column. */
export function aim(o: Orbit, aspect: number) {
  const s = Math.sin(o.yaw),
    c = Math.cos(o.yaw),
    d = Math.sin(o.pitch),
    l = Math.cos(o.pitch),
    tan = lens(aspect)
  const right = [c, 0, s],
    up = [s * d, l, -c * d],
    ahead = [s * l, -d, -c * l]
  const eye = [o.x - ahead[0] * o.far, o.y - ahead[1] * o.far, o.z - ahead[2] * o.far]
  const za = (FAR + NEAR) / (FAR - NEAR),
    rows = [right.map((v) => v / (tan * aspect)), up.map((v) => v / tan), ahead.map((v) => v * za), ahead]
  const view = new Float64Array(16)
  rows.forEach((row, i) => {
    for (let k = 0; k < 3; k++) view[k * 4 + i] = row[k]
    view[12 + i] = -(row[0] * eye[0] + row[1] * eye[1] + row[2] * eye[2])
  })
  view[14] -= (2 * FAR * NEAR) / (FAR - NEAR)
  return { view, eye, right, up, ahead, tan }
}

/** Where a point lands in the picture: -1 to 1 across and up, and `w` metres in front of the camera. */
export function project(view: ArrayLike<number>, x: number, y: number, z: number) {
  const at = (i: number) => view[i] * x + view[4 + i] * y + view[8 + i] * z + view[12 + i],
    w = at(3)
  return { x: at(0) / w, y: at(1) / w, w }
}

/** The whole mountain, seen from the north. The gondola starts there, so the way down runs towards the bottom. */
export function fit(map: Pick<Resort, 'x0' | 'z0' | 'cols' | 'rows' | 'step'>, aspect: number, y: number): Orbit {
  const deep = (map.cols - 1) * map.step,
    wide = (map.rows - 1) * map.step,
    o = { x: map.x0 + deep / 2, y, z: map.z0 + wide / 2, far: 600, yaw: Math.PI, pitch: 0.95 }
  const seen = () => {
    const { view } = aim(o, aspect)
    return [-0.5, 0.5].every((a) =>
      [-0.5, 0.5].every((b) => {
        const p = project(view, o.x + a * deep, y, o.z + b * wide)
        return p.w > 0 && Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.92
      }),
    )
  }
  while (o.far < FURTHEST && !seen()) o.far *= 1.03
  return o
}

const LABEL =
  'absolute top-0 left-0 whitespace-nowrap font-text text-[14px] leading-none font-black text-white ink-[4px] will-change-transform'
const PIN = `${LABEL} text-[17px] text-yuzu`

interface Label {
  x: number
  y: number
  z: number
  at: HTMLElement
  wide: number
}

function label(text: string, x: number, y: number, z: number, how: string): Label {
  const at = document.createElement('div')
  at.className = how
  at.textContent = text
  return { x, y, z, at, wide: 0 }
}

export class Overview {
  private now: Orbit
  private goal: Orbit
  private kept: Float32Array | null = null
  private leaving = false
  private stop = new AbortController()
  private readonly fingers = new Map<number, { x: number; y: number }>()
  private readonly labels: Label[]
  private readonly you: Label

  constructor(
    private readonly view: HTMLCanvasElement,
    private readonly game: Game,
    private readonly map: Resort,
    names: HTMLElement,
  ) {
    this.now = this.goal = { x: 0, y: 0, z: 0, far: 1, yaw: 0, pitch: 1 }
    this.you = label('You', 0, 0, 0, PIN)
    this.labels = [
      this.you,
      ...map.names.map((n) => label(n.text, n.x, heightAt(map, n.x, n.z) + (n.lift ? 14 : 4), n.z, LABEL)),
    ]
    names.replaceChildren(...this.labels.map((l) => l.at))
  }

  /** The rider, seen from just behind, where the ride's own camera is. */
  private rider(): Orbit {
    const { x, z, dir, ground } = this.game.hud
    return { x, y: ground + 1, z, far: 8, yaw: dir, pitch: 0.3 }
  }

  open(aspect: number) {
    this.kept = this.game.uni.slice(0, U.misc + 4)
    this.leaving = false
    this.now = this.rider()
    Object.assign(this.you, { x: this.now.x, y: this.now.y + 1, z: this.now.z })
    const { heights } = this.map
    this.goal = fit(this.map, aspect, heights[heights.length >> 1] / 100)
    // Turn the short way round.
    this.now.yaw =
      this.goal.yaw + Math.atan2(Math.sin(this.now.yaw - this.goal.yaw), Math.cos(this.now.yaw - this.goal.yaw))
    this.fingers.clear()
    this.stop = new AbortController()
    this.listen(this.stop.signal)
  }

  /** Fly back to the rider. `step` returns false once it is there. */
  close() {
    if (this.leaving || !this.kept) return
    this.leaving = true
    this.stop.abort()
    const to = this.rider()
    to.yaw = this.now.yaw + Math.atan2(Math.sin(to.yaw - this.now.yaw), Math.cos(to.yaw - this.now.yaw))
    this.goal = to
  }

  private listen(signal: AbortSignal) {
    const { view, fingers } = this
    view.addEventListener('pointerdown', (e) => fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }), { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      view.addEventListener(type, (e) => fingers.delete(e.pointerId), { signal })
    view.addEventListener(
      'pointermove',
      (e) => {
        const f = fingers.get(e.pointerId)
        if (!f) return
        const dx = e.clientX - f.x,
          dy = e.clientY - f.y,
          other = [...fingers].find(([id]) => id !== e.pointerId)?.[1]
        if (other) {
          const before = Math.hypot(f.x - other.x, f.y - other.y),
            after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
          this.zoom(before / Math.max(after, 1))
          // Each finger moves the map by half, so two together move it with them.
          this.pan(dx / 2, dy / 2)
        } else if (e.buttons & 2 || e.shiftKey) this.pan(dx, dy)
        else this.turn(dx * 0.006, dy * 0.005)
        f.x = e.clientX
        f.y = e.clientY
      },
      { signal },
    )
    view.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        // A mouse counts in lines in some browsers, and a trackpad in pixels.
        this.zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0022))
      },
      { signal, passive: false },
    )
    window.addEventListener(
      'keydown',
      (e) => {
        const step = (this.view.clientHeight || innerHeight) * 0.08
        if (e.key === 'ArrowLeft') this.turn(-0.2, 0)
        else if (e.key === 'ArrowRight') this.turn(0.2, 0)
        else if (e.key === 'ArrowUp') this.turn(0, 0.12)
        else if (e.key === 'ArrowDown') this.turn(0, -0.12)
        else if (e.key === '+' || e.key === '=') this.zoom(0.8)
        else if (e.key === '-') this.zoom(1.25)
        else if (e.code === 'KeyW') this.pan(0, step)
        else if (e.code === 'KeyS') this.pan(0, -step)
        else if (e.code === 'KeyA') this.pan(step, 0)
        else if (e.code === 'KeyD') this.pan(-step, 0)
      },
      { signal },
    )
  }

  private turn(right: number, down: number) {
    this.goal.yaw += right
    this.goal.pitch = clamp(this.goal.pitch + down, LOW, HIGH)
  }

  private zoom(by: number) {
    this.goal.far = clamp(this.goal.far * by, CLOSEST, FURTHEST)
  }

  /** Move across the mountain, so that the ground stays under the finger. */
  private pan(dx: number, dy: number) {
    const { goal, map } = this,
      tall = this.view.clientHeight || innerHeight,
      m = (2 * goal.far * lens(this.view.clientWidth / tall)) / tall,
      right = -dx * m,
      on = (dy * m) / Math.max(Math.sin(goal.pitch), 0.35)
    goal.x += Math.cos(goal.yaw) * right + Math.sin(goal.yaw) * on
    goal.z += Math.sin(goal.yaw) * right - Math.cos(goal.yaw) * on
    goal.x = clamp(goal.x, map.x0, map.x0 + (map.cols - 1) * map.step)
    goal.z = clamp(goal.z, map.z0, map.z0 + (map.rows - 1) * map.step)
    goal.y = heightAt(map, goal.x, goal.z)
  }

  /** Move the camera on and hand it to the shaders. Returns false when the ride can go on. */
  step(dt: number, aspect: number): boolean {
    const { now, goal, game, kept } = this
    if (!kept) return false
    const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp((this.leaving ? -7 : -4.5) * dt)
    for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) now[key] += (goal[key] - now[key]) * k
    // Distance changes by a share of itself, which looks steady from near and from far.
    now.far *= (goal.far / now.far) ** k
    if (this.leaving && now.far < BACK) {
      game.uni.set(kept)
      this.kept = null
      return false
    }
    const f = game.uni,
      org = [kept[U.org], kept[U.org + 1], kept[U.org + 2]],
      a = aim({ ...now, x: now.x - org[0], y: now.y - org[1], z: now.z - org[2] }, aspect)
    // Never under the snow.
    const floor = heightAt(this.map, a.eye[0] + org[0], a.eye[2] + org[2]) - org[1] + 3
    if (a.eye[1] < floor) {
      const lift = floor - a.eye[1]
      a.eye[1] += lift
      for (let i = 0; i < 4; i++) a.view[12 + i] -= a.view[4 + i] * lift
    }
    f.set(a.view, U.view)
    f.set(a.eye, U.eye)
    f.set([...a.right, a.tan, ...a.up, aspect, ...a.ahead], U.basis)
    // The ground is whole here. While riding, the fine snow around the rider takes the place of some of it.
    f.set([1, 0, 1, 0], U.hole)
    this.write(a.view, org)
    return true
  }

  /** Put the names where their places are, and leave out any that would cover another. */
  private write(view: ArrayLike<number>, org: number[]) {
    const wide = this.view.clientWidth,
      tall = this.view.clientHeight,
      taken: number[][] = [],
      ready = !this.leaving && this.now.far > 40
    for (const l of this.labels) {
      // The page shows them a moment after the view opens, and only then do they have a width.
      l.wide ||= l.at.offsetWidth
      const p = project(view, l.x - org[0], l.y - org[1], l.z - org[2]),
        x = ((p.x + 1) / 2) * wide,
        y = ((1 - p.y) / 2) * tall
      const box = [x - l.wide / 2 - 4, y - 26, x + l.wide / 2 + 4, y]
      const fits =
        ready &&
        l.wide > 0 &&
        p.w > 0 &&
        box[0] > 0 &&
        box[2] < wide &&
        box[1] > 0 &&
        y < tall &&
        taken.every((t) => box[2] < t[0] || box[0] > t[2] || box[3] < t[1] || box[1] > t[3])
      l.at.style.opacity = fits ? '1' : '0'
      if (!fits) continue
      taken.push(box)
      l.at.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
    }
  }
}
