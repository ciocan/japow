// The real mountain and a rider on it, for the tests that need them.
// The map is not in git, so those tests skip themselves on a machine that has not made it with tools/resort/bake.ts.

import { gunzipSync } from 'node:zlib'
import type { Readout } from '../src/engine/module'
import { readResort, type Resort } from '../src/engine/resort'
import { loadGame } from './ride'

export const file = Bun.file(new URL('../public/resorts/rusutsu.bin', import.meta.url))
export const made = await file.exists()
if (!made) console.log('No map of Rusutsu here, so its tests are skipped. bun tools/resort/bake.ts makes one.')
export const resort = made ? readResort(gunzipSync(await file.arrayBuffer()).buffer) : (null as unknown as Resort)

export const ride = await loadGame()
if (made) ride.loadHill(resort)

/** Put the rider somewhere, at rest and facing `dir`, and let them settle on the snow. */
export function put(x: number, z: number, dir: number) {
  ride.startHill(x, z, dir)
  return ride.hud
}
/** Ride for a while. `thumb` gives the steering and whether the brake is on. */
export function go(
  seconds: number,
  thumb: (h: Readout, t: number) => [steer: number, brake?: boolean],
  each?: (h: Readout) => void,
) {
  for (let i = 0; i < seconds * 60; i++) {
    const [steer, brake] = thumb(ride.hud, i / 60)
    ride.fillHill()
    ride.frame(1 / 60, steer, brake ? 2 : 0, 0, 0.46, 300, 1)
    each?.(ride.hud)
  }
  return ride.hud
}
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Ride straight at a point, braking above 2.5 m/s. */
export const toward =
  (x: number, z: number) =>
  (h: Readout): [number, boolean?] => {
    const off = turn(Math.atan2(x - h.x, h.z - z) - h.dir)
    return [Math.max(-1, Math.min(1, off * 2)), h.speed > 2.5]
  }
