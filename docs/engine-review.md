# Where Japow spends work

This review describes the baseline on 29 December 2026 on `engine/blood`, before the map, snow, crowd, culling and shader changes. See the [refactoring queue](refactoring.md) for the next changes and the [Blood package review](blood-packages.md) for the GPU options.

**Start with real mountain loading and crowded rides.** Decoding the maps has a measured CPU win in a separate Blood prototype. During a ride the best leads are doing a rider's pose twice, processing boards one by one and sending empty space for chairs. Measure frame time on a phone before deciding which of these to ship. For a solo run, measure the cost of the picture first.

## What runs where

- `game/` builds the ride, including the course, physics, controls, score, camera, poses, tracks, spray, drawing buffers, sound samples and recording. The checked-in `japow.wasm` has 448,289 bytes and 82 `jp_` exports. The server replays the same code.
- `resort/src/` builds the survey, view, ground, trees, lift and building models, other riders and their snow. The separate `resort.wasm` has 151,230 bytes and 73 `jp_` exports. It only loads on the real mountains. Both modules have zero host imports.
- The browser reads input, owns the animation clock, canvas, WebGL2 and Web Audio objects, sends and receives data and updates the page. GLSL in `shaders.ts`, `hill.ts` and `rider.ts` runs on the GPU. Large loops that build arrays in the browser are good Blood candidates. Moving the calls that hand those arrays to WebGL would still require a browser host.

## Measurements

### Opening a resort

The [map reader](../src/engine/resort.ts) restores heights and signed distances from the piste, expands the sky layer from every fourth point and unpacks the trees. The [survey](../src/engine/survey.ts) then copies layers into Wasm. A large part of that work happens before the first view from above.

| Map     | Bytes after gzip expansion | Grid points |   Trees | Existing JS | Revised JS | Blood Wasm | Copy into Wasm |
| ------- | -------------------------: | ----------: | ------: | ----------: | ---------: | ---------: | -------------: |
| Rusutsu |                 48,941,448 |   7,736,701 | 311,431 |     85.3 ms |    52.5 ms |    30.1 ms |         0.5 ms |
| Hirafu  |                 20,045,552 |   3,035,061 | 109,945 |     33.1 ms |    20.3 ms |    11.7 ms |         0.2 ms |

These are medians for three loops on the shipped maps in headless desktop Chrome 159 on a Mac. Two warmups, then 11 samples with the order of the existing JS and Wasm alternating. The harness reused allocated arrays and started with the sparse sky values already restored. The copy column times setting the two input planes and the sparse sky separately. Fetch, gzip, allocation, compilation, trees, shadows and GPU uploads are outside the timings. These numbers cannot predict the total load time on a phone.

The revised JS and Blood prototypes kept the previous value and the previous row's diagonal while walking each row. Subtract the diagonal only when left and above are both nonzero. Wrap both 16 bit planes in the same way, including negative distances. Expand sky with weights from 0 to 4 on each axis and round with `(sum + 8) >> 4`. All 32,315,286 output values agreed with the existing loops across the two maps. The revised JS result shows how much the loop changes alone saved.

Next, validate the header and lengths before reserving memory. Decode directly into the final survey views. Keep the existing browser fetch, progress, cancellation and decompression. Unpack trees in the same order as the file. Check peak memory and time to the first usable map, including a cancelled visit and a second visit. Test malformed counts, zero neighbours, signed overflow, the last partial row and column, and a map with a separate peak.

### Riding

[work.mjs](../tools/browser/work.mjs) counted 60 steps and draws at full detail in a 390 by 844 Chrome window. The [queue](refactoring.md) lists the calls into Blood. The numbers here count draw calls and bytes supplied to WebGL per frame, rounded. They exclude the initial uploads, individual uniform calls, GPU reads and storage reserved by size alone. Uniform buffer writes count as buffer bytes.

| Opening view | Draws alone | Draws with 36 named riders | Buffer bytes alone | Trail bytes alone | Near patch bytes alone |
| ------------ | ----------: | -------------------------: | -----------------: | ----------------: | ---------------------: |
| Main run     |        46.2 |                        N/A |             18,798 |            58,624 |                 32,768 |
| Rusutsu      |        26.0 |                       60.2 |            139,154 |            14,673 |                 32,768 |
| Hirafu       |        25.0 |                       59.8 |            156,901 |            15,932 |                 32,768 |

The main run uses seed 4242. Lift positions vary with the clock. The synthetic crowd uses one pose per rider. It exercises visibility and names but misses a busy network, moving tracks and sustained spray. More draws or calls show where work grows. They do not prove which part misses a frame.

I also timed four methods separately in desktop Chrome with the counters off. I held the camera, poses and playback clock still. Each result is the median time per call over 11 batches of 200 calls, after two warmup batches. These loops exclude WebGL drawing, browser paint and any work deferred until the next frame.

| With 36 named riders | Playback | Other boards and snow |   Names | Choose riders and build poses |
| -------------------- | -------: | --------------------: | ------: | ----------------------------: |
| Rusutsu              |     2 µs |               10.5 µs |   35 µs |                          7 µs |
| Hirafu               |     2 µs |               10.5 µs | 33.5 µs |                          7 µs |

The names took just 0.5 µs at each resort when the riders had no names. This is worth testing with moving riders on a phone. These small CPU costs on a Mac give little reason to rewrite all four paths at once.

## During a frame

| Part                   | Current work and next measurement                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clock, input and page  | `game.ts` drives the step. `controls.blood`, `timing.blood` and `session.blood` already process thumbs, time, quality, actions and meters. Read the post-step HUD once. Keep the earlier input sample separate. In `run-hud.ts`, `hud.ts`, `coach.ts` and `pads.ts`, count changed text and styles before adding a new buffer. Keep React on screen changes.                                      |
| Main run               | `world`, `chunks`, `ground`, `flora` and `tiles` build the world in Blood. Measure a chunk boundary, a fresh trail and a dense grove separately. `Game.place` in `frame.blood` picks visible props. Try rejecting whole groups first if the scan is costly. Keep the generation order and seeds.                                                                                                  |
| Board, body and camera | `ride`, `core`, `friends`, `rider`, `body`, `rig`, `steady`, `doll` and `camera` already run in Blood. Measure a landing, a fall, birds and a close camera. Avoid changing the step, joint limits or random stream for a rendering shortcut.                                                                                                                                                      |
| Resort collisions      | `Game.stop_at_walls` in `hill.blood` visits every wall. Test a spatial index near a village. Keep the original order, including any wall reached by resolving an earlier hit. Use the existing tree bins as a reference. `trees.blood` already uses 50 m squares and reuses the near list until the rider moves 12 m.                                                                             |
| Lift positions         | `lift.blood` owns the ride clock. `hill.ts` checks each lift and `scenery.ts` packs chair data. Combine visibility and packing across lifts, then upload just the active ranges. Preserve direction, sharing, hoods and the seated pose. Cross-check the browser's `Chairs` against the ride at both stations.                                                                                    |
| Nearby riders          | `people`, `pose`, `crowd` and `sending` already do playback, posing, selection and send decisions in Blood. `tags.ts` computes the helmet in world space and `crowd.ts` builds the bones again relative to the camera origin. Share a result with an explicit origin. Preserve precision, nearest-first priority, hiding behind terrain, inside buildings and seated riders. Cache jacket arrays. |
| Rider draws            | The crowd added about 31 to 32 body draws and three shadow draws per frame. If submission is expensive, group by model and use indexed per-rider pose and colour data. Check GPU limits, texture fetch cost, simplified models, shadow priority and the one-rider case.                                                                                                                           |
| Overview and minimap   | `overview.blood`, `survey.blood` and `view.blood` handle camera and map maths. `overview.ts` still loops over dots and labels, sorting out overlap. Project with one matrix and packed points. Keep text measurement, focus, pinch gestures and page updates in the browser. Refresh static minimap layers only on a change of map or scale.                                                      |
| Buffers and memory     | `module.ts` and `resort-module.ts` use typed views. Different resort workspaces have separate Wasm memories. Reserve before making views. Reuse scratch space and count bytes copied between modules. Batch in the workspace that owns the largest input. Keep `layout.gen.ts` generated and check every offset against Blood.                                                                    |

## Snow and the renderer

1. **The board and its tracks.** `powder.blood` emits and moves particles. `trail.blood` changes the track texture. `frame.blood` packs visible particles. `game/others.blood` keeps separate particles for the other boards. The two pools hold up to 1,100 each. Measure the scans in `drift_all` and `Camera.place` with little spray and with both pools busy. Only try an active list if it preserves update order, replacement, random draws and blending.
2. **The other boards.** `snow.ts` is used on resorts. It gathers each eligible board and its previous position, samples the ground and calls `resort/src/snow.blood`. It copies track pieces and passes spray to the ride. Batch those inputs, history and results. Keep the acknowledgements for accepted cuts, the remaining spray after a rider leaves and resets on a move to a new place.
3. **Falling snow and the lens.** `picture.blood` computes wind and motion relative to the camera. `shaders.ts` uses the instance number to place flakes and shades powder, crystals, shadows and snow on the lens. Keep these parallel operations on the GPU. On a device, measure pixels shaded more than once by spray, the close snow shading and the shadow passes separately. Use the same camera and detail for each comparison.
4. **Dynamic textures.** `render.ts` already updates small trail rectangles. A full 1,024 by 1,024 RG float refresh sends 8 MiB. Count resets, rectangles and wraps before merging regions. The 32 by 64 RGBA float patch costs 32 KiB each frame. Check if its contents really repeat before caching. Test a new origin, a cut under the board, turning around and a new run.
5. **Ground and skyline.** The main strips already share a vertex buffer. Each still needs a vertex array and an offset uniform. Test drawing strips of the same detail together with indexed offsets if submission is slow. The resorts drew about ten skyline sectors. Join consecutive visible index ranges, keeping the wrap at the end of the circle and the separate peak. Check for seams and compare the number of triangles actually drawn.
6. **Static meshes and textures.** Blood builds ground textures in strips and skyline geometry in sectors. `land.ts` assembles about 5.4 MB of vertices and 4.5 MB of indices before uploading. Try streaming each sector into its final buffer if peak memory is the issue. Weigh that against extra calls. `lift.ts`, `houses.ts` and `shape.ts` still assemble geometry, including scanning pixels for lettering. Measure those loops before porting them. Retain browser font drawing. Check the copies in `simple.ts` when generating three rider models. The logo and clothing marks are startup work.

## Work outside the draw loop

- **Sound.** `sound.blood` and `mix.blood` already supply samples and mix controls. In `audio.ts` the 2.2 second reverb tail looks up the same channel for each sample. Read the channel once, then compare a Blood buffer fill if startup still stalls. Keep permissions, playback, scheduling, filters and device changes in Web Audio.
- **Recordings and ranking.** Blood captures controls and `jp_replay` advances the same ride without drawing. `recording.ts` rearranges and differences up to 90,000 moves for compression. Consider a bulk byte transform only if finishing a long run stalls. Keep byte limits and compare every byte in both directions. Server storage, tickets and the leaderboard stay outside the frame. Never skip random calls on replay to save drawing time.
- **Live play.** `together.ts`, `live.ts` and `wire.ts` handle browser transport. Keep the 80 byte pose, freshness, reconnects and chair identity consistent with [the protocol](../live/PROTOCOL.md). Measure burst parsing and the queue separately from playback before moving more. Rust already runs the live server natively. No server rewrite follows from the browser counts.
- **Screens and storage.** Mode selection, names, records, the board, online status and playtest results depend on browser or server APIs. Keep these in TypeScript. Preserve name rules on both sides. Use aggregate test counters without names, network addresses or player positions.
- **Baking.** `tools/resort/` prepares surveys, canopy, distance fields and the horizon offline. Profile those jobs separately. A native Blood tool may help long raster loops if it reproduces the existing files. That would improve build time only.

## Safari on the iPhone simulator

Tested an isolated local development copy on an iPhone 14 with iOS 27.3. Safari left 390 by 699 CSS pixels in portrait and 844 by 280 with the tab bar visible in landscape. Chrome also passed all 27 checks in `tools/browser/engine.mjs` at 390 by 844, 844 by 390 and 1440 by 900. A viewport the size of the whole phone misses what happens when Safari takes some of that space.

- An Xcode UI test tapped Drop in, dragged on the left, tapped on the right, paused and resumed. The game received the two touch presses and the drag. Steering and air time both registered.
- A separate page script ran the main game in each orientation. It entered, left and reopened each resort, dropped in, drew a second rider from a local pose and steered into a lift. It checked the seated state, used Skip to the top, got off and returned to the resort list. The frame checks found finite data, visible ground and no WebGL errors or lost contexts. These checks used no live connection.
- Safari also ran the two map comparisons and both versions of the two Blood GPU test programs. The browser exposed `navigator.gpu` but gave the test no WebGPU adapter. Only the desktop browser ran the separate compute pass. Japow drew with WebGL2 throughout.
- The [layout checks](refactoring.md#fit-the-phone-with-safari-open) found overlaps in both orientations. After the fixes, the expanded Chrome suite passed all 45 views with touch enabled. The simulator passed eight views in each orientation.

The simulator runs on the Mac. It cannot establish 60 frames a second, sustained heat, memory pressure or battery use on an iPhone. Sound quality, simultaneous fingers and live network behaviour were outside this test.

## Acceptance checks

Measure the time to the first usable title and map separately from steady riding. On physical phones use a production build, the same route, camera, detail level and crowd, and a long enough ride to see thermal slowdown. Track p50, p99, frames over 16.7 ms, load time and peak memory. Separate CPU step, packing and submission from GPU work where timers are available. Record a missing GPU timer as unknown. Compare with the automatic detail control on as well. A lower detail level can conceal a regression.

Run the ride tests and byte comparisons before claiming a speedup. For any change in `game/`, rebuild and compare the old and new modules with `tools/parity.ts`. Check the browser at 390 by 844, 844 by 390 and wide, then on a phone. Keep a change only if its intended measure improves without a loss of replay agreement, visible quality or stability.
