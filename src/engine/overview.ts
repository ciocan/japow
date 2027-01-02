// The view of a real mountain from above. The ride stands still while it is open, and Blood moves the camera above it.
// Dragging turns the mountain, two fingers or the wheel zoom, and two fingers or the right button move across it. The
// arrows, + and -, and W, A, S and D do the same. A click or a tap on a place or a name starts a ride there. With the
// keyboard that is Enter, for the name chosen with Tab and the arrows or for the ring in the middle.

import type { FoxMap } from './fox-map'
import { find } from './hud'
import { reserved } from './menu'
import { survey } from './survey'
import { Workspace } from './resort-module'
import { type Game, U } from './module'
import { heightAt, landing, lineup, pointAt, type Resort, type Start } from './resort'

/** A camera that looks at a point. Metres on the map, and `yaw` is the way it looks: 0 north, and more to the right. */
export interface Orbit {
  x: number
  y: number
  z: number
  far: number // metres from the point
  yaw: number
  pitch: number // how far down it looks, in radians
}

const STILL = 8, // pixels that a finger may slip and still tap
  DOT = 4.5 // pixels from the middle of another rider's dot to its edge

const work = new Workspace(),
  start = work.reserve((6 + 6 + 29 + 10) * 8),
  from = new Float64Array(work.buffer, start, 6),
  to = new Float64Array(work.buffer, start + 6 * 8, 6),
  view = new Float64Array(work.buffer, start + 12 * 8, 29),
  point = new Float64Array(work.buffer, start + 41 * 8, 10)

function write(o: Orbit, values: Float64Array) {
  values.set([o.x, o.y, o.z, o.far, o.yaw, o.pitch])
}

function read(): Orbit {
  const [x, y, z, far, yaw, pitch] = from
  return { x, y, z, far, yaw, pitch }
}

/** The camera's place, its directions and the matrix from map to picture. */
export function aim(o: Orbit, aspect: number) {
  write(o, from)
  work.e.jp_aim(start, 6, aspect, view.byteOffset, view.length)
  return directions(view)
}

function directions(view: Float64Array) {
  const three = (at: number) => Array.from(view.subarray(at, at + 3))
  return { view: view.slice(0, 16), eye: three(16), right: three(19), up: three(22), ahead: three(25), tan: view[28] }
}

export function project(matrix: ArrayLike<number>, x: number, y: number, z: number) {
  for (let i = 0; i < 16; i++) view[i] = matrix[i]
  work.e.jp_project(view.byteOffset, 16, x, y, z, point.byteOffset, 3)
  return { x: point[0], y: point[1], w: point[2] }
}

/** Follow a ray through the map until the snow meets it. */
export function hit(
  map: Resort,
  { eye, right, up, ahead, tan }: Omit<ReturnType<typeof aim>, 'view'>,
  aspect: number,
  x: number,
  y: number,
): { x: number; z: number } | null {
  const { work, at, scratch, heights: h } = survey(map),
    v = new Float64Array(work.buffer, scratch, 29),
    p = new Float64Array(work.buffer, scratch + 29 * 8, 10)
  v.set([...eye, ...right, ...up, ...ahead, tan], 16)
  const done = work.e.jp_hit(at, h.byteOffset, h.length, v.byteOffset, v.length, x, y, aspect, p.byteOffset, p.length)
  return done > 0 ? { x: p[0], z: p[2] } : null
}

/** See the whole mountain from the hotels, with room for the button below. */
export function fit(
  map: Pick<Resort, 'x0' | 'z0' | 'cols' | 'rows' | 'step' | 'facing'>,
  aspect: number,
  y: number,
): Orbit {
  const { x0, z0, cols, rows, step, facing } = map
  work.e.jp_fit(x0, z0, (cols - 1) * step, (rows - 1) * step, facing ?? Math.PI, aspect, y, start, 6)
  return read()
}

const LABEL =
  'absolute top-0 left-0 whitespace-nowrap font-text text-[14px] leading-none font-black text-white ink-[4px] will-change-transform data-on:text-yuzu'
const PIN = `${LABEL} text-[17px] text-yuzu`
const RING =
  'absolute top-1/2 left-1/2 size-7 -translate-1/2 rounded-full border-[3.5px] border-yuzu shadow-[0_0_0_2px_var(--color-ai),inset_0_0_0_2px_var(--color-ai)]'

interface Label {
  x: number
  y: number
  z: number
  at: HTMLElement
  wide: number
  box: number[] | null // where it is on the screen, when it is there
  from: Start | null
}

function label(text: string, x: number, y: number, z: number, how: string, from: Start | null = null): Label {
  const at = document.createElement('div')
  at.className = how
  at.textContent = text
  return { x, y, z, at, wide: 0, box: null, from }
}

export class Overview {
  private readonly projection = new Workspace()

  private rows(matrix: ArrayLike<number>, size: number) {
    const w = this.projection,
      at = w.reserve((16 + size) * 8),
      v = new Float64Array(w.buffer, at, 16)
    v.set(matrix)
    return { at, data: new Float64Array(w.buffer, at + 16 * 8, size) }
  }

  private now: Orbit
  private goal: Orbit
  private kept: Float32Array | null = null
  private leaving = false
  private stop = new AbortController()
  private readonly fingers = new Map<number, { x: number; y: number }>()
  private readonly labels: Label[]
  private readonly you: Label
  private buttons: DOMRect[] | null = null
  private readonly ring: HTMLElement
  private readonly people: HTMLCanvasElement // everybody on the mountain
  private readonly ink: CanvasRenderingContext2D | null
  private others: number[][] = []
  private chosen: Label | null = null
  private readonly places = find('places')
  private readonly place = find('place-name')
  private tap: { x: number; y: number } | null = null // where a finger came down, until it moves
  private sight: Omit<ReturnType<typeof aim>, 'view'> | null = null
  private aspect = 1
  private chart: FoxMap | null = null
  private opening = false
  private still = false

  routes(chart: FoxMap | null) {
    this.chart = chart
    this.still = false
    this.ring.hidden = true
    this.choose(null)
    for (const l of this.labels) {
      l.at.hidden = !!chart
      l.box = null
    }
    this.places.inert = !!chart
  }

  constructor(
    private readonly view: HTMLCanvasElement,
    private readonly game: Game,
    private readonly map: Resort,
    names: HTMLElement,
    /** Start a ride somewhere else, or with null go back to the one that waits. */
    private readonly go: (from: Start | null) => void,
  ) {
    this.now = this.goal = { x: 0, y: 0, z: 0, far: 1, yaw: 0, pitch: 1 }
    this.you = label('You', 0, 0, 0, PIN)
    this.labels = [
      this.you,
      ...map.names.map((n) =>
        label(n.text, n.x, heightAt(map, n.x, n.z) + (n.lift ? 14 : 4), n.z, LABEL, lineup(map, n)),
      ),
    ]
    this.ring = document.createElement('div')
    this.ring.className = RING
    this.ring.hidden = true
    this.people = document.createElement('canvas')
    this.people.className = 'absolute inset-0 size-full'
    this.ink = this.people.getContext('2d')
    names.replaceChildren(this.people, this.ring, ...this.labels.map((l) => l.at))
  }

  /** Everybody else on the mountain now. */
  dots(at: [x: number, z: number][]) {
    this.others = at.map(([x, z]) => [x, heightAt(this.map, x, z) + 1, z])
  }

  /** The rider, seen from just behind, where the ride's own camera is. */
  private rider(): Orbit {
    const { x, z, dir, ground } = this.game.hud
    work.e.jp_behind(x, ground, z, dir, start, 6)
    return read()
  }

  /** Rise from the rider to the whole mountain. The first time, `first`, there has been no ride to rise from. */
  open(aspect: number, first?: string) {
    this.kept = this.game.uni.slice(0, U.misc + 4)
    this.leaving = false
    this.opening = !!first
    this.places.inert = false
    this.choose(null)
    this.tap = null
    this.now = this.rider()
    Object.assign(this.you, { x: this.now.x, y: this.now.y + 1, z: this.now.z })
    this.goal = fit(this.map, aspect, pointAt(this.map, this.map.heights.length >> 1))
    this.you.at.textContent = first ?? 'You'
    this.you.wide = 0
    if (first) this.now = { ...this.goal }
    // Turn the short way round.
    this.now.yaw = work.e.jp_short_turn(this.goal.yaw, this.now.yaw)
    this.fingers.clear()
    this.stop = new AbortController()
    this.listen(this.stop.signal)
  }

  /** The page can go away while the view from above is still open. */
  dispose() {
    this.stop.abort()
  }

  /** Fly back to the rider. */
  close() {
    if (this.leaving || !this.kept) return
    this.leaving = true
    this.places.inert = true
    this.dispose()
    const to = this.rider()
    to.yaw = work.e.jp_short_turn(this.now.yaw, to.yaw)
    this.goal = to
  }

  /** The ride has started somewhere else. Fly down to it. */
  land() {
    this.kept = this.game.uni.slice(0, U.misc + 4)
    this.close()
  }

  /** Where Enter starts a ride: at the chosen name, or under the ring. */
  picked(): Start | null {
    if (this.leaving) return null
    if (this.chosen) return this.chosen.from
    return this.ring.hidden ? null : landing(this.map, this.goal.x, this.goal.z)
  }

  /** Go to the next name, or with -1 to the one before. */
  next(by: number, fromEnd = false) {
    if (this.leaving) return
    const names = this.labels.filter((l) => l.from),
      i = this.chosen && !fromEnd ? names.indexOf(this.chosen) : by > 0 ? -1 : 0
    if (!names.length) return
    this.choose(names[(i + by + names.length) % names.length])
    const { x, y, z } = this.chosen!
    Object.assign(this.goal, { x, y, z, far: work.e.jp_focus(this.goal.far) })
  }

  private choose(l: Label | null) {
    this.buttons = null
    this.chosen = l
    this.place.textContent = l?.at.textContent ?? 'Ride here'
    this.ring.hidden = true
    this.light(l)
  }

  /** Show one of the names in yellow. */
  private light(l: Label | null) {
    for (const q of this.labels) q.at.toggleAttribute('data-on', q === l)
  }

  /** The name under a point of the screen. */
  private under(x: number, y: number) {
    const r = this.view.getBoundingClientRect()
    return this.labels.find(
      ({ box: b }) => b && x - r.left > b[0] && x - r.left < b[2] && y - r.top > b[1] - 4 && y - r.top < b[3] + 4,
    )
  }

  /** Ride from what is under a point of the screen. */
  private pick(x: number, y: number) {
    if (this.chart) {
      const r = this.view.getBoundingClientRect()
      this.chart.pick(x - r.left, y - r.top)
      return
    }
    const name = this.under(x, y)
    if (name) {
      this.go(name.from)
      return
    }
    const r = this.view.getBoundingClientRect(),
      at =
        this.sight &&
        hit(this.map, this.sight, this.aspect, ((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2)
    if (at) this.go(landing(this.map, at.x, at.z))
  }

  private listen(signal: AbortSignal) {
    const { view, fingers } = this,
      places = find('places')
    const moved = () => {
      this.still = false
      this.buttons = null
    }
    window.addEventListener('resize', moved, { signal })
    // Safari can clear the routes at the same time as the snow or restore the two canvases separately.
    view.addEventListener('webglcontextrestored', moved, { signal })
    this.people.addEventListener('contextrestored', moved, { signal })
    places.addEventListener(
      'focus',
      () => {
        moved()
        if (this.chart) return
        if (!this.chosen && this.ring.hidden) this.next(1)
        else this.light(this.chosen)
      },
      { signal },
    )
    places.addEventListener(
      'blur',
      () => {
        moved()
        this.light(null)
      },
      { signal },
    )
    places.addEventListener('click', () => this.go(this.picked()), { signal })
    view.style.cursor = 'crosshair'
    signal.addEventListener('abort', () => (view.style.cursor = ''), { once: true })
    view.addEventListener(
      'pointerdown',
      (e) => {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        this.tap = fingers.size === 1 && e.button === 0 && !e.shiftKey ? { x: e.clientX, y: e.clientY } : null
      },
      { signal },
    )
    view.addEventListener(
      'pointerup',
      (e) => {
        const { tap } = this
        fingers.delete(e.pointerId)
        this.tap = null
        if (tap) this.pick(e.clientX, e.clientY)
      },
      { signal },
    )
    for (const type of ['pointercancel', 'lostpointercapture'] as const)
      view.addEventListener(type, (e) => fingers.delete(e.pointerId), { signal })
    view.addEventListener(
      'pointermove',
      (e) => {
        const f = fingers.get(e.pointerId)
        if (!f) {
          const name = this.under(e.clientX, e.clientY)
          this.light(name ?? this.chosen)
          view.style.cursor = name ? 'pointer' : 'crosshair'
          return
        }
        // A finger that slips a little still taps, and does not turn the mountain yet.
        if (this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) < STILL) return
        this.tap = null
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
        this.zoom(e.deltaY * (e.deltaMode ? 30 : 1), true)
      },
      { signal, passive: false },
    )
    window.addEventListener(
      'keydown',
      (e) => {
        if (reserved(e) || this.chart) return
        if (e.target === places) {
          const key = e.key
          if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'Home' || key === 'End') {
            e.preventDefault()
            this.next(key === 'ArrowUp' || key === 'End' ? -1 : 1, key === 'Home' || key === 'End')
            return
          }
        }
        const step = (this.view.clientHeight || innerHeight) * 0.08
        if (/^Key[WASD]$/.test(e.code)) {
          this.choose(null)
          this.ring.hidden = false
        }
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
        else return
        e.preventDefault()
      },
      { signal },
    )
  }

  private turn(right: number, down: number) {
    write(this.goal, from)
    work.e.jp_rotate(start, 6, right, down)
    this.goal.yaw = from[4]
    this.goal.pitch = from[5]
  }

  private zoom(by: number, wheel = false) {
    this.goal.far = work.e.jp_zoom(this.goal.far, by, Number(wheel))
  }

  /** Move across the mountain, so that the ground stays under the finger. */
  private pan(dx: number, dy: number) {
    const { goal, map } = this,
      { x0, z0, cols, rows, step } = map
    write(goal, from)
    work.e.jp_pan(
      start,
      6,
      dx,
      dy,
      this.view.clientWidth,
      this.view.clientHeight || innerHeight,
      x0,
      z0,
      (cols - 1) * step,
      (rows - 1) * step,
    )
    goal.x = from[0]
    goal.z = from[2]
    goal.y = heightAt(map, goal.x, goal.z)
  }

  /** A solo map can keep the last picture. On a shared map other riders keep moving. */
  step(dt: number, aspect: number): 'draw' | 'still' | 'ride' {
    const { now, game, kept } = this
    if (!kept) return 'ride'
    const focus = this.chart?.focus(
      this.view.clientWidth,
      this.view.clientHeight,
      aspect,
      document.getElementById('fox-panel'),
    )
    // Wait for the list before drawing. It sets how much space the first line has.
    if (this.opening && this.chart && !this.leaving && !focus) return 'still'
    if (focus && !this.leaving) {
      focus.yaw = work.e.jp_short_turn(now.yaw, focus.yaw)
      this.goal = focus
      // A direct visit has no previous line to fly from.
      if (this.opening) Object.assign(now, focus)
    }
    if (focus || !this.chart) this.opening = false
    const goal = this.goal
    write(now, from)
    write(goal, to)
    const solo = this.chart && !this.leaving
    if (solo && this.still && !focus && this.aspect === aspect && from.every((v, i) => v === to[i])) return 'still'
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!work.e.jp_orbit(start, 6, to.byteOffset, 6, dt, Number(this.leaving), Number(reduced))) {
      game.uni.set(kept)
      this.kept = null
      return 'ride'
    }
    // Stop easing when the remaining motion is less than a fraction of a pixel.
    this.still = !!solo && from.every((v, i) => Math.abs(v - to[i]) < (i < 4 ? goal.far : 1) / 30000)
    if (this.still) from.set(to)
    Object.assign(now, read())
    const f = game.uni,
      org = [kept[U.org], kept[U.org + 1], kept[U.org + 2]],
      s = survey(this.map),
      o = new Float64Array(s.work.buffer, s.scratch, 9),
      v = new Float64Array(s.work.buffer, s.scratch + 9 * 8, 29)
    o.set(from)
    o.set(org, 6)
    s.work.e.jp_sight(
      s.at,
      s.heights.byteOffset,
      s.heights.length,
      o.byteOffset,
      o.length,
      aspect,
      v.byteOffset,
      v.length,
    )
    const a = directions(v)
    const { eye, ...way } = a
    this.sight = { ...way, eye: eye.map((v, i) => v + org[i]) }
    this.aspect = aspect
    f.set(a.view, U.view)
    f.set(a.eye, U.eye)
    // Keep the haze down in the valley. Start with the same air each
    // time so a longer look cannot make the sky clearer.
    const climb = Math.max(0, eye[1] - kept[U.eye + 1])
    f[U.sky + 15] = kept[U.sky + 15] / (1 + climb / 8300)
    f.set([...a.right, a.tan, ...a.up, aspect, ...a.ahead], U.basis)
    // The ground is whole here. While riding, the fine snow around the rider takes the place of some of it.
    f.set([1, 0, 1, 0], U.hole)
    if (!this.chart) this.write(a.view, org)
    this.mark(a.view, org)
    return 'draw'
  }

  /** A dot for each of the others. */
  private mark(view: ArrayLike<number>, org: number[]) {
    const { people, ink, others } = this,
      k = Math.min(devicePixelRatio || 1, 2),
      wide = Math.round(people.clientWidth * k),
      tall = Math.round(people.clientHeight * k)
    if (!ink) return
    if (people.width !== wide || people.height !== tall) {
      people.width = wide
      people.height = tall
    } else ink.clearRect(0, 0, wide, tall)
    if (this.chart) {
      this.chart.draw(this.projection, ink, k, view, org)
      return
    }
    ink.lineWidth = 2 * k
    ink.strokeStyle = '#17326b'
    ink.fillStyle = '#ff7a59'
    if (!others.length) return
    const { at, data } = this.rows(view, others.length * 3)
    for (let i = 0; i < others.length; i++) for (let j = 0; j < 3; j++) data[3 * i + j] = others[i][j] - org[j]
    this.projection.e.jp_points(at, 16, data.byteOffset, data.length)
    for (let i = 0; i < data.length; i += 3) {
      const x = data[i],
        y = data[i + 1]
      if (data[i + 2] <= 0 || Math.abs(x) > 1 || Math.abs(y) > 1) continue
      ink.beginPath()
      ink.arc(((x + 1) / 2) * wide, ((1 - y) / 2) * tall, DOT * k, 0, Math.PI * 2)
      ink.fill()
      ink.stroke()
    }
  }

  // Read the controls once when the map opens, then only when their
  // size or the focused name changes. A hidden label takes no taps.
  private covered(x: number, y: number, half: number) {
    this.buttons ??= Array.from(
      document.querySelectorAll(
        '#places:focus,#first header,#first a,#first p,#nick,#drop,#map-hint,#back,#full,#sound',
      ),
      (e) => e.getBoundingClientRect(),
    ).filter((b) => b.height > 0)
    for (const b of this.buttons) {
      if (x - half < b.right + 12 && x + half > b.left - 12 && y - 26 < b.bottom + 12 && y > b.top - 12) return true
    }
    return false
  }

  /** Put the names where their places are, and leave out any that would cover another. */
  private write(view: ArrayLike<number>, org: number[]) {
    const wide = this.view.clientWidth,
      tall = this.view.clientHeight,
      ready = !this.leaving && this.now.far > 40
    // Put the chosen name first and measure once the page has shown it.
    const labels = this.chosen ? [this.chosen, ...this.labels.filter((l) => l !== this.chosen)] : this.labels
    const { at, data } = this.rows(view, labels.length * 4)
    for (let i = 0; i < labels.length; i++) {
      const l = labels[i],
        o = i * 4
      l.wide ||= l.at.offsetWidth
      data[o] = l.x - org[0]
      data[o + 1] = l.y - org[1]
      data[o + 2] = l.z - org[2]
      data[o + 3] = l.wide
    }
    if (ready) this.projection.e.jp_labels(at, 16, wide, tall, data.byteOffset, data.length)
    for (let i = 0; i < labels.length; i++) {
      const l = labels[i],
        o = i * 4,
        x = data[o],
        y = data[o + 1],
        width = ready ? data[o + 2] : 0,
        half = width && !this.covered(x, y, width) ? width : 0
      l.at.style.opacity = half ? '1' : '0'
      l.box = half ? [x - half, y - 26, x + half, y] : null
      if (half) l.at.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
    }
  }
}
