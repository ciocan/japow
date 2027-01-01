// The real mountains and a rider on each of them, for the tests that need them.
// Tests of a map that is not here skip themselves. tools/resort/bake.ts makes the maps.

import { gunzipSync } from 'node:zlib'
import { HANGER } from '../src/engine/layout.gen'
import { GRAB, type Readout } from '../src/engine/module'
import { liftData, readResort, type LiftMap, type Resort } from '../src/engine/resort'
import { loadGame } from './ride'

/** The map of a resort, and a game of its own to ride it in. */
export async function mountain(name: string, survey?: Resort) {
  const file = Bun.file(new URL(`../public/resorts/${name}.bin`, import.meta.url)),
    made = await file.exists()
  if (!made) console.log(`No map of ${name} here, so its tests are skipped. bun tools/resort/bake.ts makes one.`)
  const resort =
      survey ?? (made ? readResort(gunzipSync(await file.arrayBuffer()).buffer) : (null as unknown as Resort)),
    ride = await loadGame()
  if (made) ride.loadHill(resort, liftData)

  /** Put the rider somewhere, at rest and facing `dir`, and let them settle on the snow. */
  function put(x: number, z: number, dir: number) {
    ride.startHill(x, z, dir)
    return ride.hud
  }
  /** Ride for a while. `thumb` gives the steering and whether the brake is on. */
  function go(
    seconds: number,
    thumb: (h: Readout, t: number) => [steer: number, brake?: boolean],
    each?: (h: Readout) => void,
  ) {
    for (let i = 0; i < seconds * 60; i++) {
      const [steer, brake] = thumb(ride.hud, i / 60)
      ride.fillHill()
      // These rides read the clock, board and bones, even on a lift.
      ride.observe(1 / 60, steer, brake ? 2 : 0, brake ? GRAB : 0, 0.46, 'none')
      each?.(ride.hud)
    }
    return ride.hud
  }
  return { file, made, resort, ride, put, go }
}
export type Mountain = Awaited<ReturnType<typeof mountain>>

export const rusutsu = await mountain('rusutsu')
export const { file, made, resort, ride, put, go } = rusutsu
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** Ride straight at a point, braking above 2.5 m/s. */
export const toward =
  (x: number, z: number) =>
  (h: Readout): [number, boolean?] => {
    const off = turn(Math.atan2(x - h.x, h.z - z) - h.dir)
    return [Math.max(-1, Math.min(1, off * 2)), h.speed > 2.5]
  }

/** Unpack the same chair instances as the renderer, before the next call reuses their memory. */
export function chairs(game: Mountain['ride'], which: number, clock: number, ride: number) {
  const list = game.chairs(which, clock, ride)
  return Array.from({ length: list.length / HANGER }, (_, i) => {
    const [x, y, z, dir, t, own, angle] = list.subarray(i * HANGER, i * HANGER + HANGER)
    return { x, y, z, dir, t, own: !!own, angle }
  })
}

/** Across and along a lift from either end of the survey, in metres. */
export function liftAxes(l: LiftMap, k: number) {
  const { line } = l,
    b = k ? line.length - 3 : 0
  const angle = Math.atan2(line.at(-3)! - line[0], line[2] - line.at(-1)!) + (k ? Math.PI : 0)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  const local = (x: number, z: number) =>
    [(x - line[b]) * c + (z - line[b + 2]) * s, (x - line[b]) * s - (z - line[b + 2]) * c] as const
  const at = (u: number, v: number, add: number) =>
    [line[b] + s * v + c * u, line[b + 2] - c * v + s * u, angle + add] as const
  return { at, local }
}
