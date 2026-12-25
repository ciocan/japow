// One thumb: slide to carve, flick up to jump, flick in the air to flip, pull back on the snow to
// press the tail. Keys do the same.

export const JUMP = 1, BACK = 2, FRONT = 4

export class Input {
  constructor(target) {
    this.steer = 0
    this.hold = 0
    this.flags = 0
    this.air = false        // set by the page every frame
    this.pull = false
    this.keys = new Set()
    this.finger = null
    this.trail = []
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

  get reach() { return Math.max(46, Math.min(92, innerWidth * 0.2)) }

  down(e) {
    if (this.finger !== null) return
    this.finger = e.pointerId
    try { e.target.setPointerCapture(e.pointerId) } catch { /* a synthetic pointer cannot be captured */ }
    this.anchor = e.clientX
    this.born = e.timeStamp
    this.from = { x: e.clientX, y: e.clientY }
    this.trail = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }]
    this.flicked = false
    this.pull = false
    this.hold = 1
  }

  move(e) {
    if (e.pointerId !== this.finger) return
    const now = { x: e.clientX, y: e.clientY, t: e.timeStamp }
    this.trail.push(now)
    while (this.trail.length > 2 && now.t - this.trail[0].t > 110) this.trail.shift()
    // The centre follows a thumb that slides past full lock, so turning back always answers at once.
    const r = this.reach
    this.anchor = Math.max(now.x - r, Math.min(now.x + r, this.anchor))
    const x = (now.x - this.anchor) / r
    this.finger_steer = Math.sign(x) * Math.max(Math.abs(x) - 0.06, 0) / 0.94
    const dx = now.x - this.trail[0].x, dy = now.y - this.trail[0].y
    if (!this.flicked && Math.abs(dy) > 34 && Math.abs(dy) > Math.abs(dx) * 1.15) {
      if (dy < 0) { this.flags |= JUMP | BACK; this.pull = false }
      else if (this.air) this.flags |= FRONT
      else { this.pull = true; this.low = now.y }
      this.flicked = true
    } else if (this.flicked && Math.abs(dy) < 8) {
      this.flicked = false
    }
    // Easing the thumb back up lets the nose down again.
    if (this.pull) { this.low = Math.max(this.low, now.y); if (this.low - now.y > 30) this.pull = false }
  }

  up(e) {
    if (e.pointerId !== this.finger) return
    // A quick tap jumps too.
    const still = Math.hypot(e.clientX - this.from.x, e.clientY - this.from.y) < 12
    if (e.type === 'pointerup' && still && e.timeStamp - this.born < 190) this.flags |= JUMP
    this.finger = null
    this.finger_steer = 0
    this.hold = 0
    this.pull = false
  }

  key(e, on) {
    const k = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ArrowUp: 'up', w: 'up', W: 'up', ' ': 'up', ArrowDown: 'down', s: 'down', S: 'down', Shift: 'grab' }[e.key]
    if (!k || (e.target instanceof HTMLButtonElement && e.key === ' ')) return
    e.preventDefault()
    if (on && !e.repeat) {
      if (k === 'up') this.flags |= JUMP | BACK
      if (k === 'down') { if (this.air) this.flags |= FRONT; else this.pull = true }
    }
    if (on) this.keys.add(k); else this.keys.delete(k)
    if (!on && k === 'down') this.pull = false
  }

  clear() { this.keys.clear(); this.finger = null; this.finger_steer = 0; this.hold = 0; this.flags = 0; this.pull = false }

  /** Read this frame's controls and clear the one-shot ones. */
  take(dt) {
    const keys = (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0)
    const want = this.finger !== null ? this.finger_steer ?? 0 : keys
    this.steer += (want - this.steer) * (1 - Math.exp(-(this.finger !== null ? 40 : 11) * dt))
    const flags = this.flags
    this.flags = 0
    const down = this.finger !== null || this.keys.has('grab') || this.keys.has('up')
    return { steer: this.steer, hold: this.pull ? 2 : down ? 1 : 0, flags }
  }
}
