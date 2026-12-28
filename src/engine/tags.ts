// The names over the other riders, as elements of the page.

import { U } from './module'
import type { Others } from './others'
import { project } from './overview'
import { crown } from './pose'
import { heightAt, type Resort } from './resort'

const TAG =
    'absolute top-0 left-0 whitespace-nowrap font-text text-[15px] leading-none font-black text-white ink-[4px] will-change-transform',
  FAR = 60, // metres from the camera
  FADE = 15,
  HIGH = 0.12, // metres over the helmet
  LETTER = 4.5, // pixels, about half a letter
  LINE = 18

export class Tags {
  private readonly tags = new Map<number, HTMLElement>()

  constructor(
    private readonly at: HTMLElement,
    private readonly others: Others,
    private readonly map: Resort,
  ) {}

  /** Whether a slope is in the way. */
  private hidden(eye: number[], p: number[]) {
    for (let k = 0.1; k < 0.99; k += 0.08) {
      const [x, y, z] = eye.map((v, i) => v + (p[i] - v) * k)
      if (heightAt(this.map, x, z) > y + 0.1) return true
    }
    return false
  }

  step(f: Float32Array) {
    const org = [f[U.org], f[U.org + 1], f[U.org + 2]],
      eye = [0, 1, 2].map((i) => f[U.eye + i] + org[i]),
      view = f.subarray(U.view, U.view + 16),
      wide = this.at.clientWidth,
      tall = this.at.clientHeight
    for (const [id, tag] of this.tags) {
      if (this.others.all.has(id)) continue
      tag.remove()
      this.tags.delete(id)
    }
    const taken: number[][] = [],
      shown = new Set<number>(),
      near = [...this.others.all.values()]
        .filter((r) => r.name && Math.hypot(...r.at.map((v, i) => v - eye[i])) < FAR + 3)
        .map((r) => {
          const p = crown(r.parts, r.at[0], r.at[1], r.at[2])
          return { r, p, away: Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) }
        })
        .sort((q, s) => q.away - s.away)
    for (const { r, p, away } of near) {
      const q = project(view, p[0] - org[0], p[1] + HIGH - org[1], p[2] - org[2]),
        x = ((q.x + 1) / 2) * wide,
        y = ((1 - q.y) / 2) * tall,
        half = r.name.length * LETTER + 4,
        // Of names that cover each other only the nearest shows, as on a chair.
        free = taken.every((t) => Math.abs(t[0] - x) > t[2] + half || Math.abs(t[1] - y) > LINE),
        on = r.here && !r.inside && away < FAR && q.w > 0.5 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1 && free
      if (!on || this.hidden(eye, p)) continue
      taken.push([x, y, half])
      shown.add(r.id)
      let tag = this.tags.get(r.id)
      if (!tag) {
        tag = document.createElement('div')
        tag.className = TAG
        // It comes from another player, so it is text and never markup.
        tag.textContent = r.name
        this.at.append(tag)
        this.tags.set(r.id, tag)
      }
      tag.style.opacity = Math.min((FAR - away) / FADE, 1).toFixed(2)
      tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`
    }
    for (const [id, tag] of this.tags) if (!shown.has(id)) tag.style.opacity = '0'
  }
}
