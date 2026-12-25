// Two thumbs. The left one has the snow: slide to steer, pull down to press the tail. The right one has the
// air: touch to jump, flick to flip or spin, keep it down to grab. Keys do the same.

export const JUMP = 1, BACK = 2, FRONT = 4, SPIN_LEFT = 8, SPIN_RIGHT = 16

/** Movement over the last tenth of a second. */
class Thumb {
  constructor(e) { this.id = e.pointerId; this.x0 = this.x = e.clientX; this.y0 = this.y = e.clientY; this.trail = [{ x: this.x, y: this.y, t: e.timeStamp }]; this.flicked = false }
  move(e) {
    this.x = e.clientX; this.y = e.clientY
    this.trail.push({ x: this.x, y: this.y, t: e.timeStamp })
    while (this.trail.length > 2 && e.timeStamp - this.trail[0].t > 110) this.trail.shift()
    return [this.x - this.trail[0].x, this.y - this.trail[0].y]
  }
}

export class Input {
  constructor(target) {
    this.steer = 0
    this.flags = 0
    this.air = false        // set by the page every frame
    this.keys = new Set()
    this.left = null        // the thumb on the snow
    this.right = null       // the thumb in the air
    this.pull = false
    target.addEventListener('pointerdown', (e) => this.down(e))
    target.addEventListener('pointermove', (e) => this.move(e))
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) target.addEventListener(type, (e) => this.up(e))
    target.addEventListener('contextmenu', (e) => e.preventDefault())
    // Safari still pans and zooms from these unless they are cancelled.
    for (const type of ['touchstart', 'touchmove', 'gesturestart']) target.addEventListener(type, (e) => e.preventDefault(), { passive: false })
    addEventListener('keydown', (e) => this.key(e, true))
    addEventListener('keyup', (e) => this.key(e, false))
    addEventListener('blur', () => this.clear())
  }

  /** How far the left thumb slides to reach full lock. */
  get reach() { return Math.max(40, Math.min(64, Math.min(innerWidth, innerHeight) * 0.13)) }

  down(e) {
    const side = e.clientX < innerWidth / 2 ? 'left' : 'right'
    if (this[side]) return
    this[side] = new Thumb(e)
    try { e.target.setPointerCapture(e.pointerId) } catch { /* a synthetic pointer cannot be captured */ }
    // The jump goes on touch, not on release, so it never feels late. A flick right after adds the trick.
    if (side === 'right' && !this.air) this.flags |= JUMP
  }

  move(e) {
    const { left, right } = this
    if (left?.id === e.pointerId) {
      const [dx, dy] = left.move(e), r = this.reach
      // The centre follows a thumb that slides past full lock, so turning back always answers at once.
      left.x0 = Math.max(left.x - r, Math.min(left.x + r, left.x0))
      if (!this.pull && dy > 38 && dy > Math.abs(dx) * 1.6) { this.pull = true; this.low = left.y }
      // Easing the thumb back up lets the nose down again.
      if (this.pull) { this.low = Math.max(this.low, left.y); if (this.low - left.y > 28) this.pull = false }
    } else if (right?.id === e.pointerId) {
      const [dx, dy] = right.move(e), far = Math.max(Math.abs(dx), Math.abs(dy))
      if (!right.flicked && far > 24) {
        right.flicked = true
        this.flags |= (Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? SPIN_LEFT : SPIN_RIGHT) : dy < 0 ? BACK : FRONT) | (this.air ? 0 : JUMP)
      } else if (right.flicked && far < 8) right.flicked = false       // it has come to rest and can flick again
    }
  }

  up(e) {
    if (this.left?.id === e.pointerId) { this.left = null; this.pull = false }
    if (this.right?.id === e.pointerId) this.right = null
  }

  key(e, on) {
    const k = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ' ': 'up', ArrowDown: 'down', s: 'down', S: 'down', Shift: 'grab' }[e.key]
    if (!k || (e.target instanceof HTMLButtonElement && e.key === ' ')) return
    e.preventDefault()
    if (on && !e.repeat) {
      if (this.air) this.flags |= { up: BACK, down: FRONT, left: SPIN_LEFT, right: SPIN_RIGHT }[k] ?? 0
      else if (k === 'up') this.flags |= JUMP
    }
    if (on) this.keys.add(k); else this.keys.delete(k)
  }

  clear() { this.keys.clear(); this.left = this.right = null; this.flags = 0; this.pull = false }

  /** Read this frame's controls and clear the one-shot ones. */
  take(dt) {
    const x = this.left ? (this.left.x - this.left.x0) / this.reach : 0
    const want = this.left ? Math.sign(x) * Math.max(Math.abs(x) - 0.06, 0) / 0.94 : (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0)
    this.steer += (want - this.steer) * (1 - Math.exp(-(this.left ? 40 : 11) * dt))
    const flags = this.flags
    this.flags = 0
    const press = this.pull || (this.keys.has('down') && !this.air)
    return { steer: this.steer, hold: press ? 2 : this.right || this.keys.has('grab') || this.keys.has('up') ? 1 : 0, flags }
  }
}
