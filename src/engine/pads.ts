// The rings under the thumbs, or where the thumbs should go.

import { find, mark } from './hud'
import type { Input } from './input'

const hold = (v: number, most: number) => Math.max(-most, Math.min(most, v))

/** Move a ring under its thumb, with the knob this far from the middle. Without a thumb it goes back to its place. */
function put(ring: HTMLElement, thumb: { x0: number; y0: number } | null, dx: number, dy: number) {
  const knob = ring.children[1] as HTMLElement
  mark(ring, 'on', !!thumb)
  if (!thumb) {
    ring.style.transform = knob.style.transform = ''
    return
  }
  // A ring that is not shown has no place to measure from.
  const x = ring.offsetLeft ? thumb.x0 - ring.offsetLeft - 60 : 0
  ring.style.transform = `translate(${x.toFixed(1)}px, ${(thumb.y0 - ring.offsetTop - 60).toFixed(1)}px)`
  knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`
}

export class Pads {
  private readonly rings = find('pads')

  /** `fresh` while the player is still learning where they go. */
  reset(fresh: boolean) {
    mark(this.rings, 'new', fresh)
  }

  frame({ left, right, pull, reach }: Input) {
    const [l, r] = this.rings.children as Iterable<HTMLElement> as [HTMLElement, HTMLElement]
    mark(l, 'brake', pull === 3)
    put(l, left, left ? hold(left.x - left.x0, reach) : 0, pull === 3 ? 50 : pull === 2 ? -34 : pull ? 34 : 0)
    put(r, right, right ? hold(right.x - right.x0, 40) : 0, right ? hold(right.y - right.y0, 40) : 0)
  }
}
