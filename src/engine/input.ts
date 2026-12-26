// Two thumbs. The left one has the snow: slide to steer, pull down to press the tail. The right one has the
// air: touch to jump, flick to flip or spin, keep it down to grab. Keys do the same.

import type { Device } from './board'
import { BACK, FRONT, JUMP, SPIN_LEFT, SPIN_RIGHT } from './module'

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
const TRICKS: Record<Key, number> = { up: BACK, down: FRONT, left: SPIN_LEFT, right: SPIN_RIGHT, grab: 0 }

/** Whether a key is going into a text field, and so is not for the game. */
export const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement

/** Movement over the last tenth of a second. */
class Thumb {
  readonly id: number
  x: number
  y: number
  x0: number
  y0: number
  flicked = false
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
  pull = false
  device: Device = 'desktop' // what the player last steered with
  private steer = 0
  private flags = 0
  private low = 0
  private readonly keys = new Set<Key>()

  constructor(target: HTMLElement, signal: AbortSignal) {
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
    return Math.max(40, Math.min(64, Math.min(innerWidth, innerHeight) * 0.13))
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
    if (side === 'right' && !this.air) this.flags |= JUMP
  }

  private move(e: PointerEvent) {
    const { left, right } = this
    if (left?.id === e.pointerId) {
      const [dx, dy] = left.move(e),
        r = this.reach
      // The centre follows a thumb that slides past full lock, so turning back always answers at once.
      left.x0 = Math.max(left.x - r, Math.min(left.x + r, left.x0))
      if (!this.pull && dy > 38 && dy > Math.abs(dx) * 1.6) {
        this.pull = true
        this.low = left.y
      }
      // Easing the thumb back up lets the nose down again.
      if (this.pull) {
        this.low = Math.max(this.low, left.y)
        if (this.low - left.y > 28) this.pull = false
      }
    } else if (right?.id === e.pointerId) {
      const [dx, dy] = right.move(e),
        far = Math.max(Math.abs(dx), Math.abs(dy))
      if (!right.flicked && far > 24) {
        right.flicked = true
        this.flags |=
          (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? SPIN_LEFT : SPIN_RIGHT) : dy < 0 ? BACK : FRONT) |
          (this.air ? 0 : JUMP)
      } else if (right.flicked && far < 8) right.flicked = false // it has come to rest and can flick again
    }
  }

  private up(e: PointerEvent) {
    if (this.left?.id === e.pointerId) {
      this.left = null
      this.pull = false
    }
    if (this.right?.id === e.pointerId) this.right = null
  }

  private key(e: KeyboardEvent, on: boolean) {
    const k = KEYS[e.key]
    if (!k || typing(e) || (e.target instanceof HTMLButtonElement && e.key === ' ')) return
    e.preventDefault()
    this.device = 'desktop'
    if (on && !e.repeat) {
      if (this.air) this.flags |= TRICKS[k]
      else if (k === 'up') this.flags |= JUMP
    }
    if (on) this.keys.add(k)
    else this.keys.delete(k)
  }

  clear() {
    this.keys.clear()
    this.left = this.right = null
    this.flags = 0
    this.pull = false
  }

  /** Read this frame's controls and clear the one-shot ones. */
  take(dt: number) {
    const x = this.left ? (this.left.x - this.left.x0) / this.reach : 0
    const want = this.left
      ? (Math.sign(x) * Math.max(Math.abs(x) - 0.06, 0)) / 0.94
      : (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0)
    this.steer += (want - this.steer) * (1 - Math.exp(-(this.left ? 40 : 11) * dt))
    const flags = this.flags
    this.flags = 0
    const press = this.pull || (this.keys.has('down') && !this.air)
    return {
      steer: this.steer,
      hold: press ? 2 : this.right || this.keys.has('grab') || this.keys.has('up') ? 1 : 0,
      flags,
    }
  }
}
