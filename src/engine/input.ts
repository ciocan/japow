// Two thumbs. The left one has the snow: slide to steer, pull down to press the tail. The right one has the
// air: touch to jump, flick to flip or spin, keep it down to grab. Keys do the same.

import type { Device } from './board'
import { BACK, FRONT, GRAB, SPIN_LEFT, SPIN_RIGHT, type Game } from './module'

type Key = 'left' | 'right' | 'up' | 'down' | 'grab'
const KEYS: Record<string, Key | undefined> = {
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  ArrowUp: 'up',
  w: 'up',
  W: 'up',
  ' ': 'up',
  ArrowDown: 'down',
  s: 'down',
  S: 'down',
  Shift: 'grab',
}
const BUTTONS: Record<Key, number> = { up: BACK, down: FRONT, left: SPIN_LEFT, right: SPIN_RIGHT, grab: GRAB }

/** Whether a key is going into a text field, and so is not for the game. */
export const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement

/** Movement over the last tenth of a second. */
class Thumb {
  readonly id: number
  x: number
  y: number
  x0: number
  y0: number
  private readonly trail: { x: number; y: number; t: number }[]

  constructor(e: PointerEvent) {
    this.id = e.pointerId
    this.x0 = this.x = e.clientX
    this.y0 = this.y = e.clientY
    this.trail = [{ x: this.x, y: this.y, t: e.timeStamp }]
  }

  move(e: PointerEvent) {
    this.x = e.clientX
    this.y = e.clientY
    this.trail.push({ x: this.x, y: this.y, t: e.timeStamp })
    while (this.trail.length > 2 && e.timeStamp - this.trail[0].t > 110) this.trail.shift()
    return [this.x - this.trail[0].x, this.y - this.trail[0].y] as const
  }
}

export class Input {
  air = false // set by the page every frame
  left: Thumb | null = null // the thumb on the snow
  right: Thumb | null = null // the thumb in the air
  device: Device = 'desktop'
  private readonly controls: number

  constructor(
    target: HTMLElement,
    signal: AbortSignal,
    private readonly game: Game,
  ) {
    this.controls = game.reserve(game.e.jp_controls_size())
    target.addEventListener('pointerdown', (e) => this.down(e), { signal })
    target.addEventListener('pointermove', (e) => this.move(e), { signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      target.addEventListener(type, (e) => this.up(e), { signal })
    target.addEventListener('contextmenu', (e) => e.preventDefault(), { signal })
    // Safari still pans and zooms from these unless they are cancelled.
    for (const type of ['touchstart', 'touchmove', 'gesturestart'])
      target.addEventListener(type, (e) => e.preventDefault(), { passive: false, signal })
    window.addEventListener('keydown', (e) => this.key(e, true), { signal })
    window.addEventListener('keyup', (e) => this.key(e, false), { signal })
    window.addEventListener('blur', () => this.clear(), { signal })
  }

  /** How far the left thumb slides to reach full lock. */
  get reach() {
    return this.game.e.jp_reach(Math.min(innerWidth, innerHeight))
  }

  get pull() {
    return !!this.left && !!this.game.e.jp_pull(this.controls)
  }

  private down(e: PointerEvent) {
    const side = e.clientX < innerWidth / 2 ? 'left' : 'right'
    this.device = e.pointerType === 'touch' ? 'mobile' : 'desktop'
    if (this[side]) return
    this[side] = new Thumb(e)
    try {
      ;(e.target as Element).setPointerCapture(e.pointerId)
    } catch {
      /* a synthetic pointer cannot be captured */
    }
    // The jump goes on touch, not on release, so it never feels late. A flick right after adds the trick.
    this.game.e.jp_touch(this.controls, Number(side === 'right'), Number(this.air))
  }

  private move(e: PointerEvent) {
    const { left, right } = this
    if (left?.id === e.pointerId) {
      const [dx, dy] = left.move(e)
      left.x0 = this.game.e.jp_slide(this.controls, dx, dy, left.x, left.y, left.x0, this.reach)
    } else if (right?.id === e.pointerId) {
      const [dx, dy] = right.move(e)
      this.game.e.jp_flick(this.controls, dx, dy, Number(this.air))
    }
  }

  private up(e: PointerEvent) {
    if (this.left?.id === e.pointerId) {
      this.left = null
      this.game.e.jp_touch(this.controls, 0, 0)
    }
    if (this.right?.id === e.pointerId) this.right = null
  }

  private key(e: KeyboardEvent, on: boolean) {
    const k = KEYS[e.key]
    if (!k || typing(e) || (e.target instanceof HTMLButtonElement && e.key === ' ')) return
    e.preventDefault()
    this.device = 'desktop'
    this.game.e.jp_key(this.controls, BUTTONS[k], Number(on), Number(e.repeat), Number(this.air))
  }

  clear() {
    this.left = this.right = null
    this.game.e.jp_clear(this.controls)
  }

  /** Read this frame's controls and clear the one-shot ones. */
  take(dt: number) {
    const x = this.left ? (this.left.x - this.left.x0) / this.reach : 0,
      bits = this.game.e.jp_take(this.controls, dt, Number(!!this.left), x, Number(!!this.right), Number(this.air))
    return { steer: this.game.e.jp_steer(this.controls), hold: bits & 3, flags: bits >>> 2 }
  }
}
