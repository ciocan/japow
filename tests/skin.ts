// Measure the drawn rider against the snow patch in its own coordinates.
import { RIDER_BONES, RIDER_FLOATS, RIDING, RUN, TRAINING, U, type Game } from '../src/engine/module'
import { skin } from '../tools/browser/skin'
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
  const model = g.body(0)
  const v = model.v.slice()
  if (flags) {
    const gear = g.fit(model.v, TRAINING + RUN + RIDING + flags)
    v.set(gear, v.length - gear.length)
  }
  const offsets: number[] = []
  for (let i = 0; i < model.verts; i++) {
    const o = i * RIDER_FLOATS
    if (all || i % 4 === 0 || v[o + 6] === 1) offsets.push(o)
  }
  const samples = offsets.map((o) => {
    const a = v[o + 13],
      b = v[o + 14],
      c = 1 - a - b
    const bone = v[o + 10 + (a >= b && a >= c ? 0 : b >= c ? 1 : 2)]
    return { o, part: PARTS[bone] }
  })
  return { v, samples }
}
export type Nearest = { part: string; gap: number; x: number; z: number }

/** The lowest gap to the snow for each part, in metres. Negative is below the surface. */
export function gapsToSnow(g: Game, points: ReturnType<typeof sampleSkin>, nearest?: Nearest) {
  const B = g.uni.subarray(U.rider, U.rider + RIDER_BONES * 12),
    out: Record<string, number> = {}
  const { v, samples } = points
  for (const { o, part } of samples) {
    const x = skin(B, v, o, 0),
      y = skin(B, v, o, 4),
      z = skin(B, v, o, 8)
    const d = y - snowAt(g, x, z, false)
    if (nearest && d < nearest.gap) {
      nearest.gap = d
      nearest.part = part === 'board' ? (v[o] > 0 ? 'nose' : 'tail') : part
      nearest.x = x
      nearest.z = z
    }
    if (!(d > out[part])) out[part] = d
    if (part === 'board') {
      const end = v[o] > 0 ? 'nose' : 'tail'
      if (!(d > out[end])) out[end] = d
    }
  }
  return out
}
