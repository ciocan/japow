# Rusutsu test implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `?resort` rides the real ground under the Isola No.3 Quad at Rusutsu, with a working lift back up.

**Architecture:** A script bakes survey data into one map file. The page hands that file to the Blood module, which copies the 200 m around the rider into the ring buffer that physics already reads. The page draws the whole hill itself from height textures, and Blood keeps owning the rider, the snow tracks, the near trees and the lift ride.

**Tech stack:** Blood 0.0.23 to WebAssembly, TypeScript, WebGL2, Bun 1.5.

**Spec:** [Rusutsu test design](../specs/2026-12-27-rusutsu-test-design.md). Facts and figures: [rusutsu.md](../../resorts/rusutsu.md).

## Global constraints

- Never commit or push. Radu does that. Work stays on the `rusutsu` branch.
- Nothing baked or downloaded goes into git: `tools/resort/data/` and `public/resorts/` are ignored.
- `bun tools/parity.ts` against the build from before this work finds no difference in any mode.
- `bun run verify` passes.
- The map loads only with `?resort`. The main game downloads nothing new except a slightly larger module.
- Axes: x is metres east, z is metres south, y is metres above the sea minus the map's `base`. Heading 0 is north and grows to the right, as `Rider.dir` already does.
- 60 frames a second on Radu's phone. No layer may need more than one draw call per tile, tree model or lift part.
- In the sandbox, set `BLOOD_CACHE_DIR` to a private folder before `tools/build.sh`.

## Review focus

1. The rider reaches the edge of the map: they are turned back within 30 m and never fall through. Task 3.
2. The rider holds the brake on a 30 degree slope: they stop and stay stopped. Task 3.
3. The rider hits the bottom station at speed, or from behind: no boarding, no trap inside it. Task 6.
4. The map file is missing or cut short: the page says so in words and does not hang. Task 1.
5. The phone sleeps or the tab hides in the middle of a lift ride: it carries on from the same place. Task 6.

## Files

| File                   | Job                                                                        |
| ---------------------- | -------------------------------------------------------------------------- |
| `tools/resort/map.ts`  | New name for `probe.ts`. Fetches OpenStreetMap and the vegetation map      |
| `tools/resort/bake.ts` | Turns everything in `data/` into `public/resorts/isola.bin`                |
| `src/engine/resort.ts` | Reads that file. Used by the page, the tests and the bake script           |
| `game/hill.blood`      | Fills the ring from the map and answers for the ground                     |
| `game/lift.blood`      | Boarding, riding and leaving the chair                                     |
| `src/engine/hill.ts`   | Draws the hill, the horizon, the far trees and the lift                    |
| `game/ride.blood`      | Free heading, brake and skating, only where `g.hill()`                     |
| `game/ground.blood`    | `height` and `pressed` ask the hill when there is one                      |
| `tests/resort.test.ts` | All of the tests below. It skips itself, and says so, without the map file |

---

### Task 1: The map file

**Produces:**

```ts
// src/engine/resort.ts
export interface Tree {
  x: number
  z: number
  tall: number
  kind: 0 | 1 | 2
} // fir, birch, rimed birch
export interface LiftMap {
  line: Float32Array // x, y, z of the up-cable every 4 m, bottom to top
  towers: { x: number; z: number; ground: number; top: number }[]
  gauge: number // metres between the two cables, 5.2
}
export interface Resort {
  cols: number
  rows: number
  step: 2
  x0: number
  z0: number
  base: number
  heights: Uint16Array // centimetres above base
  groom: Uint8Array // 0 powder, 255 pressed
  across: Int16Array // centimetres from the middle of the nearest piste
  shade: Uint8Array // share of sky and sun the trees leave, 0 to 255
  trees: Tree[]
  lift: LiftMap
  far: { step: 120; cols: number; x0: number; z0: number; heights: Int16Array } // whole metres
  start: { x: number; z: number; dir: number }
}
export function readResort(file: ArrayBuffer): Resort // throws Error('The map is damaged')
export function writeResort(r: Resort): Uint8Array
export function heightAt(r: Resort, x: number, z: number): number // Catmull-Rom through the 2 m grid
```

Area: x from -700 to 1,300 and z from -500 to 1,000.

- [ ] **Step 1:** Write the failing tests:
  - `readResort(writeResort(r))` gives back equal layers.
  - A file cut to half its length throws `The map is damaged`.
  - Summit within 5 m of 994. Ridge A within 10% of 1,250 m and its average within 1 degree of 14.
  - Lift within 3% of 1,660 m. Both ends within 6 m above the snow, and the cable never under 3 m above it between stations.
  - No tree within 1 m of a piste's pressed snow.
  - Over 2,000 random points, the incline across 30 m differs from the raw survey by at most 1 degree for 95% of them, away from stations.
- [ ] **Step 2:** Run `bun test tests/resort.test.ts`. Expect failures for missing `readResort`.
- [ ] **Step 3:** Write `resort.ts` and `bake.ts`. Decisions the tests leave open:
  - Snow on top: 1.9 m at 570 m up, rising to 2.5 m at 990 m.
  - Smoothing: Gaussian of 3 m in the forest and Canyon, 5 m on groomed pistes.
  - Groomed: View, Ridge A, Ridge B and the summit. Pressed snow reaches to 3 m from the tree edge in the canopy map, with a 4 m fade.
  - Trees: canopy peaks at least 2.5 m apart, then more placed at random where the canopy is over 4 m until they average 7 m apart. The 7 m is a guess for Radu to judge.
  - Kinds from the vegetation map. Birch above 850 m is rimed. One tree in 12 is a fir below 800 m.
  - The lift line runs 30 m past OpenStreetMap's end at the bottom and 25 m at the top.
- [ ] **Step 4:** Run `bun tools/resort/bake.ts`, then the tests. Expect all to pass and the file to be under 5 MB.

### Task 2: The ground in the game

**Consumes:** `Resort` from Task 1.
**Produces:**

```blood
pub const RESORT: u32 = 64                              // added to a mode, beside RUN
pub fn on_hill(seed: i32) -> bool                       // the one seed -5000
pub const HILL_N: i32 = 400                             // half-metre cells each way, kept in Ground.nodes as a torus
@export("jp_hill")   fn(mut g: Game, map: [u16], cover: [u8], meta: [f32]) -> i32   // refill around the rider; cells written
```

```ts
game.loadHill(r: Resort): void
game.fillHill(): number // call before every frame
```

- [ ] **Step 1:** Write the failing tests: at 500 random points within 90 m of the rider, `hud.ground` is within 3 cm of `heightAt`. After moving 300 m in one frame the ring is right again. Every other mode still gives the same ride, by `tools/parity.ts`.
- [ ] **Step 2:** Run them and see them fail.
- [ ] **Step 3:** Write `hill.blood`. `on_course` and `on_run` must be false for the hill's seed. Every caller of `valley`, `row_at`, `zone_at` and `span_at` in `ride`, `frame`, `camera`, `friends` and `world` gets a hill branch or is skipped on the hill.
- [ ] **Step 4:** Run the tests and parity. Expect no difference.

### Task 3: Riding it

- [ ] **Step 1:** Write the failing tests, with simulated thumbs:
  - Hands off on Ridge A, the heading comes within 15 degrees of the steepest way down in 4 s.
  - Full lean for 12 s turns past 180 degrees.
  - Brake held on the steepest 30 m of Ridge A: under 0.3 m/s within 6 s, and moves less than 0.2 m in the next 10 s.
  - On ground flatter than 2 degrees a rider at rest reaches 1.5 to 2.5 m/s.
  - Straight down Ridge A the top speed is between 15 and 30 m/s.
  - Riding at each edge of the map for 60 s never leaves it and never gives NaN.
  - A fall gets back up within 3 s, facing downhill.
- [ ] **Step 2:** Run them and see them fail.
- [ ] **Step 3:** Change `ride.blood` where `g.hill()`: `home` comes from the ground's slope, `dir` wraps with `wrap_angle`, the lab's settled speed is off, `hold` of 2 brakes, and skating stops at 2 m/s. `film` follows the full heading. The patch of fine snow sits round the rider instead of ahead of them.
- [ ] **Step 4:** Run the tests and parity.

### Task 4: Drawing the hill

- [ ] **Step 1:** Write `src/engine/hill.ts`. One 32 by 32 grid is drawn many times, as square tiles from 64 m to 1,024 m wide by distance. The vertex shader reads heights from an `R32F` texture and light from an `RGBA8` one, and skirts hide the cracks. It shades with the game's own `SNOW_SHADE`. Forest beyond the tree models darkens the snow by `shade`.
- [ ] **Step 2:** Draw the 120 m horizon first with its own depth range out to 34 km, then clear depth.
- [ ] **Step 3:** Add `?resort` to `mode.ts` and `game.ts`, with a loading line and the damaged map message.
- [ ] **Step 4:** Check by eye with `tools/browser/resort.mjs`: stills at the summit, at the turn onto Ridge A, halfway and at the base, beside the frames of the 2020 video.

### Task 5: Trees

- [ ] **Step 1:** Write the failing tests: riding straight at a tree is a fall, and riding 1.5 m beside it is not.
- [ ] **Step 2:** The page gives Blood the trees within 100 m, which land in the slots of `Grove`. They collide, cast shadows and shed snow as today.
- [ ] **Step 3:** The page draws trees from 100 to 700 m itself, with the simplest models, in one call for each kind.
- [ ] **Step 4:** Add a rimed birch model to `flora.blood`: the birch with white twigs.

### Task 6: The lift

**Produces:** `hud.chair`, from 0 at the bottom to 1 at the top and -1 when not riding. `game.skipLift()`.

- [ ] **Step 1:** Write the failing tests:
  - Riding into the loading spot at under 4 m/s boards within 8 s. At 12 m/s, or from behind the station, it does not, and the rider can ride away.
  - The ride takes 1,660 m at 4 m/s, within 5%, and moves at 1 m/s inside the stations.
  - At the top the rider is on the snow, clear of the station, facing away from it and able to ride.
  - `skipLift` gives the same end state within 1 s.
  - Stopping frames for 60 s in the middle changes nothing.
- [ ] **Step 2:** Write `lift.blood`. The rider sits, the board hangs, and the thumb looks around.
- [ ] **Step 3:** Draw towers, two cables, 143 chairs 24 m apart and the two sheds in the colours from [rusutsu.md](../../resorts/rusutsu.md). Add the skip button.
- [ ] **Step 4:** Run the tests and parity.

### Task 7: Hand it to Radu

- [ ] **Step 1:** Run `bun run verify` and parity.
- [ ] **Step 2:** Play a whole lap in the browser at phone size: summit, View, Ridge A, station, chair, summit. Keep stills and frame times.
- [ ] **Step 3:** Add `?resort` to the README, new words to `CONTEXT.md` (resort, piste, lift) and the calls made alone to `docs/decisions.md`.
- [ ] **Step 4:** Tell Radu how to open it on their phone with `bun dev --host`, and ask what matches and what does not.
