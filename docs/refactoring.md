# Engine refactoring queue

The target is 60 frames a second on a phone. Keep resort code out of the main run. See the [engine review](engine-review.md) for all parts of the game and the [Blood package review](blood-packages.md) for the GPU options.

## Fit the phone with Safari open

- [x] Keep the lift button clear of the jump hint. Hide the hints while the player can skip the lift.
- [x] At 844 by 280, keep the choices, instructions and best score visible on the title. Make room for the name field below the mountain summary.
- [x] Keep the small map and buttons clear of the rings. On very short resort screens the title teaches the gestures and the rings have no captions. The browser check needs a Playwright page with touch enabled to see the rings.

## Done in the second phase

- The survey now restores both 16 bit planes, the sparse sky and all the trees in Blood. Reading a map leaves the file intact. The checked layers and trees matched the previous reader on both resorts.
- Other riders share one playback call and two calls to work out the snow under all their boards and the tracks and spray. The ride accepts bursts in the same order as before. Its own random draws stay separate.
- A rider's name and model share the bones for this frame and camera origin. Blood chooses the visible names, nearest first. It also projects the dots and names above the mountain, giving the chosen one priority.
- Blood checks all lifts in one call. The page packs just the active chairs and hoods for WebGL. Each step reads the full HUD once.

| With 36 named riders | Calls into Blood before | After | Buffer bytes before |   After |
| -------------------- | ----------------------: | ----: | ------------------: | ------: |
| Rusutsu              |                     306 |    73 |             139,199 |  51,883 |
| Hirafu               |                     295 |    72 |             156,901 | 126,274 |

Draw counts stayed within 0.1 per frame. In a separate local Bun test, five reads of each decompressed map took a median of 500 then 395 ms for Rusutsu and 152 then 115 ms for Hirafu. This includes the survey and shadows. It excludes fetch, gzip and drawing. The numbers are from a Mac.

## Done in the third phase

- Blood visits the live snow slots in order. Each pool still holds 1,100. Reused slots, expired bursts and new starts matched the old module. Trees and props keep their order too. Only props with a draw or a shadow reach the second pass. Distant trees get a test for the whole crown after the test for their square.
- The ride skips groups of eight walls at a time. It checks each new group against the position after any collision. The page reuses the space for track and spray transfers and the empty list of events.
- The ride agreed over 106,311 replay frames. A separate comparison of 5,400 frames on the run and both resorts matched uniforms, draw counts, instances and snow byte for byte. It included starts by houses and bursts filling all 1,100 slots.

A local Bun loop compared the two builds in alternating order after warmup. With no other riders' snow, drifting and placing it took about 0.05 microseconds per step, down from 1.16. With a burst every 25 steps it took 1.15, down from 2.59. With a burst every step it stayed near 5. These times exclude rendering.

## Done in the fourth phase

- The GLSL lives in [shaders/](../src/engine/shaders/). The map, roads and distant terrain load with the resort. Explicit variants select the patch, sky, shadows and riders. The page no longer searches the source text to change a shader.
- Blood joins consecutive sectors of the skyline. A test compared every degree of heading with the original mask. Looking down now takes one draw for the 24 sectors. The summit has its own mesh.
- In the same opening view, Rusutsu went from 25.4 to 16.4 draws per frame alone and from 59.5 to 50.5 with 36 named riders. Hirafu went from 24.9 to 15.9 and from 59.6 to 50.6. For one fixed frame on each mountain and one on the main run, all pixels matched the previous shaders and separate draws at 844 by 390 in Chrome. The comparison restored the wind and snow between draws.
- The [WebGPU experiment](../tools/browser/compute.mjs) stays outside the game. It compares a sample of 4,096 trees with Blood, passes the visible indices to an indirect draw and checks 1,100 snow samples. See the [package review](blood-packages.md).

## Final checks

The reader used a separate loop for the summit at Hirafu. It now uses the same Blood decoder as the larger layers. All 53,361 signed heights matched the old reader byte for byte. The map can be read twice from the same buffer.

The [production check](../tools/browser/production.mjs) used a fresh browser page against the local preview. All nine views passed. The test opened each mountain, started a ride, paused and resumed with a working WebGL canvas. The main run loaded only the ride module. The local leaderboard accepted a recorded ride and rejected a false score. It kept the saved name after a reload and the game still ran with the server out of reach.

Two local pages joined and left each resort. The iPhone 14 simulator ran eight views in each orientation on iOS 27.3. Safari had 390 by 699 pixels and 844 by 280 pixels with the tabs showing. A separate touch test steered, jumped, paused and resumed. These checks cover behaviour and layout. Sustained 60 frames a second on a physical phone remains unverified.

### What changed on the Mac

The samples below use 60 steps at full detail in Chrome, with 36 named riders at each resort. The first column of each pair is from before the batching and culling work. Times are milliseconds for the CPU step, excluding drawing. The last column is the reserved memory of the ride module, unchanged between samples. The survey, graphics buffers and page have their own memory.

| Ride     | Draws before | Draws after | Median before | Median after | 99th before | 99th after | Ride MiB |
| -------- | -----------: | ----------: | ------------: | -----------: | ----------: | ---------: | -------: |
| Main run |         46.2 |        46.2 |           0.3 |          0.2 |         1.0 |        1.3 |    22.56 |
| Rusutsu  |         60.2 |        50.5 |           0.8 |          0.5 |         2.2 |        1.2 |    67.13 |
| Hirafu   |         59.8 |        50.6 |           0.8 |          0.8 |         1.8 |        1.8 |    35.75 |

The ride binary shrank from 448,289 to 443,902 bytes. The separately loaded resort binary grew from 151,230 to 160,253 bytes. Those sizes are before compression.

The final sample sent 35,145 buffer bytes per frame at Rusutsu and 122,686 at Hirafu. Those figures exclude the trail and patch textures. The main run's slowest step rose by 0.3 ms in this sample. Hirafu's step times stayed flat. One short sample can show a difference in work more reliably than a difference in elapsed time. The 99th percentile here is a single step.

## Snow and shadows

The near patch keeps a copy of the last texture in 32 KiB of Blood memory. Blood compares the part needed for interpolation on both layers, including the far edge. A match needs only a pair of offsets. A miss still takes one upload. As the track texture wraps, Blood skips empty strips and sends the bounds of the tracks that left the window.

Average bytes per frame in the 60 step solo check, before and after this change, excluding the first upload.

| Ride     | Patch before | Patch after | Tracks before | Tracks after |
| -------- | -----------: | ----------: | ------------: | -----------: |
| Main run |       32,768 |       2,731 |        58,624 |        8,243 |
| Rusutsu  |       32,768 |       1,092 |        14,673 |        7,436 |
| Hirafu   |       32,768 |       2,185 |        15,932 |        7,467 |

Blood skips spray outside the picture, with room for its motion during the exposure. The shaders skip invisible flakes, shadow lookups past the fade and the rider's shadow where the snow or clothes are already fully shaded. The cost of the separate passes still needs measuring on a phone.

In 78 comparisons at 844 by 390, reusing the patch matched a full upload pixel for pixel. Restoring the previous shaders changed 13 individual colour channels across the sample, by at most 3 of 255. In 1,800 main run frames with turns and jumps, the number of spray particles sent fell from 169,663 to 135,880.

## How to compare

Run [work.mjs](../tools/browser/work.mjs) with a Playwright page against `bun dev`. It counts calls from the page to Blood during 60 steps and draws at full detail in a 390 by 844 window. The main run uses seed 4242. The crowd uses a single pose for each of 36 nearby riders, with no live connection. These are rounded averages from Chrome on 29 December 2026.

| Calls per frame | Alone | 36 without names | 36 with names |
| --------------- | ----: | ---------------: | ------------: |
| Main run        |    13 |              N/A |           N/A |
| Rusutsu         |    52 |              191 |           306 |
| Hirafu          |    40 |              180 |           295 |

Before batching, with names, Blood built 67 to 68 sets of bones per frame. The lift buffers held 87,648 bytes at Rusutsu and 30,816 at Hirafu. In the opening view of the ride, fewer than 400 bytes were in use on average at either resort. The view and lift clock affect these counts.

The counters change how long a frame takes. Time a production build on a phone with the counters off. Compare the same route, detail and rider count before and after each change. Record the median and 99th percentile frame times, frames over 16.7 ms and time spent on the CPU and GPU separately where available. If drawing dominates, measure shadows, snow and spray before moving more code to Blood.

Set `globalThis.JAPOW_TIMING = true` in the Playwright runner for a separate pass without call counters. It reports page readiness, CPU step and draw submission time, intervals between animation callbacks and the count above 16.7 ms. The two percentiles cover 60 frames. The 99th is the slowest sample. Draw submission includes any wait for the driver. This does not measure GPU execution. Unrecognized or software rendering can leave the display measurements empty. Memory covers the ride's reserved Wasm bytes and the browser's JS heap estimate where available. Neither represents total memory on the device.

## Crowded resorts

Blood already orders the riders by distance and chooses the model and shadow. WebGL now draws consecutive riders of the same model together. The limit comes from the vertex uniforms on that device. The page still gives each rider their own pose, jacket colours and wind speed.

With 36 named riders in the same Chrome test, draws per frame fell from 50.5 to 21.7 at Rusutsu and from 50.6 to 21.2 at Hirafu. About four draws covered the riders and one covered their shadows. The solo counts stayed at 16.4 and 15.9.

The browser test compares the same picture with one, three and up to twelve riders per draw. Pixels and triangle counts matched across those group sizes. Against the previous shader, one 844 by 390 picture differed at 155 pixels at Rusutsu and 182 at Hirafu. The largest change was 22 of 255 in one channel. The comparison isolated the difference to shading the riders. The shadow pass matched.

## Recordings and reverb

Blood now converts moves to columns of differences and back. The two versions read each other's recordings at 1, 6,000 and 90,000 frames. The compressed bytes matched. Decoding the columns of the 90,000 frame sample took a median of 1.063 ms in TypeScript and 0.090 ms through Blood, including the copies. This excludes decompression and the ride.

The wind and reverb still share the same noise. The reverb matched the old samples at 44.1, 48 and 96 kHz. At 48 kHz the median time to make it fell from 0.832 ms to 0.128 ms. These are medians of 31 local Bun calls after five warmups. Neither job runs every frame.

## Drawing checks

[The WebGPU check](blood-packages.md#browser-compute-check) now tests both the list and the draw. Before considering a different renderer, run the same shaded scene on a physical phone and compare it with WebGL2. The check uses one point per tree, so its elapsed time cannot answer that question.

[The WebGL check](../tools/browser/gpu.mjs) draws the same frame repeatedly at five distances and three detail levels. At the final distance it skips each active program in turn, including instanced draws. The difference includes submission, the driver and waiting for the last pixel. It can be negative. A missing or software renderer skips the check. Set `globalThis.JAPOW_GPU_SAMPLES` to a small positive integer for a smoke test. Use the default counts for a measurement.

On the Mac, Chrome completed all 15 combinations. In the last view, skipping the rider saved 0.115 ms per draw of the scene. The differences for prop shadows, the rider's shadow, spray and flakes were all within 0.013 ms of zero. Two of those four differences were negative. This sample gives no reliable ranking of those passes. It does not show whether a phone can hold 60 frames a second.

The final build matched the ride at `8f0e2de` for 106,311 steps in five modes. All 45 Chrome views passed. On the iPhone 14 simulator the eight views passed in portrait and landscape, followed by steering, jumping, pausing and resuming with touch. The local two-page check joined and left each resort. The local production build passed nine views and the leaderboard check.
