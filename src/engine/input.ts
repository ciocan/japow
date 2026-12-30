// Two thumbs. The left one has the snow: slide to steer, pull down to press the tail, farther to brake. The right one has the
// air: touch to jump, flick to flip or spin, keep it down to grab. Keys do the same.

import type { Device } from './board'
import { BACK, FRONT, GRAB, JUMP, SPIN_LEFT, SPIN_RIGHT, STOP, type Game } from './module'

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

const AIR: Record<string, number | undefined> = {
  ' ': JUMP,
  b: STOP,
  i: JUMP | BACK,
  k: JUMP | FRONT,
  j: JUMP | SPIN_LEFT,
  l: JUMP | SPIN_RIGHT,
}

export function button(key: string, separate = true) {
  const jump = separate ? AIR[key.toLowerCase()] : undefined
  if (jump) return jump
  const k = KEYS[key]
  return k ? BUTTONS[k] : undefined
}

/** Leave form controls, open dialogs and browser shortcuts to the browser. */
export const reserved = (e: KeyboardEvent) =>
  e.defaultPrevented ||
  e.isComposing ||
  e.ctrlKey ||
  e.metaKey ||
  e.altKey ||
  (e.target instanceof Element && !!e.target.closest('input, select, textarea, [contenteditable], dialog'))

/** The readout draws the thumbs at their current positions and marks where they started. */
interface Thumb {
  id: number
  x: number
  y: number
  x0: number
  y0: number
}

export class Input {
  active = false
  air = false // set by the page every frame
  left: Thumb | null = null // the thumb on the snow
  right: Thumb | null = null // the thumb in the air
  device: Device = 'desktop'
  private readonly thumbs: { left: number; right: number }
  private readonly controls: number

  constructor(
    target: HTMLElement,
    signal: AbortSignal,
    private readonly game: Game,
  ) {
    this.controls = game.reserve(game.e.jp_controls_size())
    game.e.jp_setup_controls(this.controls, 1)
    const bytes = game.e.jp_thumb_size()
    this.thumbs = { left: game.reserve(bytes), right: game.reserve(bytes) }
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
    return this.left ? this.game.e.jp_pull(this.controls) : 0
  }

  private down(e: PointerEvent) {
    if (!this.active) return
    const side = e.clientX < innerWidth / 2 ? 'left' : 'right'
    this.device = e.pointerType === 'touch' ? 'mobile' : 'desktop'
    if (this[side]) return
    this[side] = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }
    try {
      ;(e.target as Element).setPointerCapture(e.pointerId)
    } catch {
      /* a synthetic pointer cannot be captured */
    }
    // Choose tap or flick before takeoff.
    this.game.e.jp_down(
      this.controls,
      this.thumbs[side],
      Number(side === 'right'),
      Number(this.air),
      e.clientX,
      e.clientY,
      e.timeStamp,
    )
  }

  private move(e: PointerEvent) {
    const side = this.left?.id === e.pointerId ? 'left' : this.right?.id === e.pointerId ? 'right' : null
    if (!side) return
    const thumb = this[side]!
    thumb.x = e.clientX
    thumb.y = e.clientY
    thumb.x0 = this.game.e.jp_drag(
      this.controls,
      this.thumbs[side],
      Number(side === 'right'),
      Number(this.air),
      thumb.x,
      thumb.y,
      e.timeStamp,
      this.reach,
    )
  }

  private up(e: PointerEvent) {
    if (this.left?.id === e.pointerId) {
      this.left = null
      this.game.e.jp_touch(this.controls, 0, 0)
    }
    if (this.right?.id === e.pointerId) {
      this.game.e.jp_right_up(
        this.controls,
        e.clientX,
        e.clientY,
        e.timeStamp,
        Number(this.air),
        Number(e.type !== 'pointerup'),
      )
      this.right = null
    }
  }

  private key(e: KeyboardEvent, on: boolean) {
    if (!this.active) return
    // Release a held key even if focus or a modifier changed in between.
    if (on && reserved(e)) return
    if (on && e.key === 'Tab') {
      this.clear()
      return
    }
    const k = button(e.key)
    if (!k) return
    if (on) {
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) {
        if (e.key === ' ' || e.key === 'Shift') return
        e.target.blur()
      }
      e.preventDefault()
      this.device = 'desktop'
    }
    this.game.e.jp_key(this.controls, k, Number(on), Number(e.repeat), Number(this.air))
  }

  clear() {
    this.left = this.right = null
    this.game.e.jp_clear(this.controls)
  }

  /** Read this frame's controls and clear the one-shot ones. */
  take(dt: number) {
    const bits = this.game.e.jp_input(
      this.controls,
      this.thumbs.left,
      dt,
      Number(!!this.left),
      Number(!!this.right),
      Number(this.air),
      this.reach,
    )
    return { steer: this.game.e.jp_steer(this.controls), hold: bits & 3, flags: bits >>> 2 }
  }
}
