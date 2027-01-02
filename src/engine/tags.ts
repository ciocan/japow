// The names over the other riders, as elements of the page.

import { U } from './module'
import type { Other, Others } from './others'
import { survey } from './survey'
import type { Resort } from './resort'

const TAG =
    'absolute top-0 left-0 whitespace-nowrap font-text text-[15px] leading-none font-black text-white ink-[4px] will-change-transform',
  REACH = 63, // metres from the camera to the board, allowing three for the rider
  ROW = 7 // two columns of the helmet matrix and the half width of the name

export class Tags {
  private readonly tags = new Map<number, HTMLElement>()

  private readonly near: Other[] = []
  constructor(
    private readonly at: HTMLElement,
    private readonly others: Others,
    private readonly map: Resort,
  ) {}

  step(f: Float32Array) {
    const { near, tags } = this
    for (const [id, tag] of tags) {
      if (this.others.all.has(id)) continue
      tag.remove()
      tags.delete(id)
    }
    near.length = 0
    const ox = f[U.org],
      oy = f[U.org + 1],
      oz = f[U.org + 2]
    const ex = ox + f[U.eye],
      ey = oy + f[U.eye + 1],
      ez = oz + f[U.eye + 2]
    for (const r of this.others.all.values()) {
      if (
        r.here &&
        !r.inside &&
        r.opacity > 0.2 &&
        r.name &&
        Math.hypot(r.at[0] - ex, r.at[1] - ey, r.at[2] - ez) < REACH
      )
        near.push(r)
      else {
        const tag = tags.get(r.id)
        if (tag) tag.style.opacity = '0'
      }
    }
    if (!near.length) return
    // Reuse the survey's scratch so the visibility test can read the ground without another copy.
    const { work, at, scratch, heights } = survey(this.map)
    const v = new Float64Array(work.buffer, scratch, 22)
    v.set(f.subarray(U.view, U.view + 16))
    v.set(f.subarray(U.org, U.org + 3), 16)
    v.set(f.subarray(U.eye, U.eye + 3), 19)
    const rows = new Float64Array(work.buffer, scratch + v.byteLength, near.length * ROW)
    for (let i = 0; i < near.length; i++) {
      const r = near[i],
        bones = r.bones(ox, oy, oz)
      for (let j = 0; j < 3; j++) {
        rows[i * ROW + j * 2] = bones[24 + j * 4 + 1]
        rows[i * ROW + j * 2 + 1] = bones[24 + j * 4 + 3]
      }
      rows[i * ROW + 6] = r.name.length * 4.5 + 4
    }
    work.e.jp_names(
      at,
      heights.byteOffset,
      heights.length,
      scratch,
      v.length,
      this.at.clientWidth,
      this.at.clientHeight,
      rows.byteOffset,
      rows.length,
    )
    for (let i = 0; i < near.length; i++) {
      const r = near[i],
        o = i * ROW,
        opacity = rows[o + 2] * r.opacity
      let tag = tags.get(r.id)
      if (!opacity) {
        if (tag) tag.style.opacity = '0'
        continue
      }
      if (!tag) {
        tag = document.createElement('div')
        tag.className = TAG
        this.at.append(tag)
        tags.set(r.id, tag)
      }
      // A returning rider can have a new name. It is always text.
      if (tag.textContent !== r.name) tag.textContent = r.name
      tag.style.opacity = opacity.toFixed(2)
      tag.style.transform = `translate(${rows[o].toFixed(1)}px, ${rows[o + 1].toFixed(1)}px) translate(-50%, -100%)`
    }
  }
}
