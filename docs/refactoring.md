# Engine refactoring queue

The target is 60 frames a second on a phone. Keep resort code out of the main run. See the [engine review](engine-review.md) for all parts of the game and the [Blood package review](blood-packages.md) for the GPU options.

## Done in the second phase

- The survey now restores both 16 bit planes, the sparse sky and all the trees in Blood. Reading a map leaves the file intact. The checked layers and trees matched the previous reader on both resorts.
- Other riders share one playback call and two calls to work out the snow under all their boards and the tracks and spray. The ride accepts bursts in the same order as before. Its own random draws stay separate.
- A rider's name and model share the bones for this frame and camera origin. Blood chooses the visible names, nearest first. It also projects the dots and names above the mountain, giving the chosen one priority.
- Blood checks all lifts in one call. The page packs just the active chairs and hoods for WebGL. Each step reads the full HUD once.

| With 36 named riders | Calls into Blood before | After | Buffer bytes before |   After |
| -------------------- | ----------------------: | ----: | ------------------: | ------: |
| Rusutsu              |                     306 |    73 |             139,199 |  51,883 |
| Hirafu               |                     295 |    72 |             156,901 | 126,274 |

The draw counts were unchanged. In a separate local Bun test, five reads of each decompressed map took a median of 500 then 395 ms for Rusutsu and 152 then 115 ms for Hirafu. This includes the survey and shadows. It excludes fetch, gzip and drawing. The numbers are from a Mac.

## Done in the third phase

- Blood visits the live snow slots in order. Each pool still holds 1,100. Reused slots, expired bursts and new starts matched the old module. Trees and props keep their order too. Only props with a draw or a shadow reach the second pass. Distant trees get a test for the whole crown after the test for their square.
- The ride skips groups of eight walls at a time. It checks each new group against the position after any collision. The page reuses the space for track and spray transfers and the empty list of events.
- The ride agreed over 106,311 replay frames. A separate comparison of 5,400 frames on the run and both resorts matched uniforms, draw counts, instances and snow byte for byte. It included starts by houses and bursts filling all 1,100 slots.

A local Bun loop compared the two builds in alternating order after warmup. With no other riders' snow, drifting and placing it took about 0.05 microseconds per step, down from 1.16. With a burst every 25 steps it took 1.15, down from 2.59. With a burst every step it stayed near 5. These times exclude rendering.

## Shorten a frame

On a phone, compare the cost of the shadows, ground, powder and flakes at fixed detail. The near patch still uploads 32,768 bytes per frame at full detail. Measure a smaller update against the cost of more calls. Check the edges of the patch after a jump and a new start.

## Fit the phone with Safari open

- [x] Keep the lift button clear of the jump hint. Hide the hints while the player can skip the lift.
- [x] At 844 by 280, keep the choices, instructions and best score visible on the title. Make room for the name field below the mountain summary.
- [x] Keep the small map and buttons clear of the rings. On very short resort screens the title teaches the gestures and the rings have no captions. The browser check needs a Playwright page with touch enabled to see the rings.

## Done in the fourth phase

- The GLSL lives in [shaders/](../src/engine/shaders/). The map, roads and distant terrain load with the resort. Explicit variants select the patch, sky, shadows and riders. The page no longer searches the source text to change a shader.
- Blood joins consecutive sectors of the skyline. A test compared every degree of heading with the original mask. Looking down now takes one draw for the 24 sectors. The summit has its own mesh.
- In the same opening view, Rusutsu went from 25.4 to 16.4 draws per frame alone and from 59.5 to 50.5 with 36 named riders. Hirafu went from 24.9 to 15.9 and from 59.6 to 50.6. For one fixed frame on each mountain and one on the main run, all pixels matched the previous shaders and separate draws at 844 by 390 in Chrome. The comparison restored the wind and snow between draws.
- The [WebGPU experiment](../tools/browser/compute.mjs) stays outside the game. It compares a sample of 4,096 trees with Blood and checks 1,100 snow samples. See the [package review](blood-packages.md).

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
