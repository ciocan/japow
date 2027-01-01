// Measure the drawn rider against the snow patch in its own coordinates.
import { RIDER_BONES, RIDER_FLOATS, RIDING, RUN, TRAINING, U, type Game } from '../src/engine/module'
import { snowAt } from './deck'

const PARTS = [
  'pelvis',
  'chest',
  'head',
  'front arm',
  'front arm',
  'back arm',
  'back arm',
  'front thigh',
  'front shin',
  'back thigh',
  'back shin',
  'front boot',
  'back boot',
  'chest',
  'front hand',
  'back hand',
  'board',
  'board',
  'board',
  'pelvis',
  'chest',
  'chest',
]
// Sample every fold on both legs. Taking every fourth point missed the
// inside of the shin when the cut of the jacket changed the numbering.
export function sampleSkin(g: Game, flags = 0, all = false) {
  const skin = g.body(0)
  const v = skin.v.slice()
  if (flags) {
    const gear = g.fit(skin.v, TRAINING + RUN + RIDING + flags)
    v.set(gear, v.length - gear.length)
  }
  const offsets: number[] = []
  for (let i = 0; i < skin.verts; i++) {
    const o = i * RIDER_FLOATS
    if (all || i % 4 === 0 || v[o + 6] === 1) offsets.push(o)
  }
  return offsets.map((o) => {
    const [wa, wb] = v.subarray(o + 13, o + 15)
    const at = [...v.subarray(o, o + 3)],
      bones = [...v.subarray(o + 10, o + 13)],
      w = [wa, wb, 1 - wa - wb]
    return { at, bones, w, part: PARTS[bones[w.indexOf(Math.max(...w))]] }
  })
}
export type Nearest = { part: string; gap: number; x: number; z: number }

/** The lowest gap to the snow for each part, in metres. Negative is below the surface. */
export function gapsToSnow(g: Game, points: ReturnType<typeof sampleSkin>, nearest?: Nearest) {
  const B = g.uni.subarray(U.rider, U.rider + RIDER_BONES * 12),
    out: Record<string, number> = {}
  for (const { at, bones, w, part } of points) {
    let x = 0,
      y = 0,
      z = 0
    for (let k = 0; k < 3; k++) {
      if (w[k] <= 0) continue
      const b = bones[k] * 12
      x += w[k] * (B[b] * at[0] + B[b + 1] * at[1] + B[b + 2] * at[2] + B[b + 3])
      y += w[k] * (B[b + 4] * at[0] + B[b + 5] * at[1] + B[b + 6] * at[2] + B[b + 7])
      z += w[k] * (B[b + 8] * at[0] + B[b + 9] * at[1] + B[b + 10] * at[2] + B[b + 11])
    }
    const d = y - snowAt(g, x, z, false)
    if (nearest && d < nearest.gap) {
      nearest.gap = d
      nearest.part = part === 'board' ? (at[0] > 0 ? 'nose' : 'tail') : part
      nearest.x = x
      nearest.z = z
    }
    if (!(d > out[part])) out[part] = d
    if (part === 'board') {
      const end = at[0] > 0 ? 'nose' : 'tail'
      if (!(d > out[end])) out[end] = d
    }
  }
  return out
}
