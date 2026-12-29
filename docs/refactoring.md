# Engine refactoring queue

The target is 60 frames a second on a phone. Keep resort code out of the main run. See the [engine review](engine-review.md) for all parts of the game and the [Blood package review](blood-packages.md) for the GPU options.

## Shorten the wait for a mountain

- [ ] Decode the two grid layers and expand the sky in Blood, directly into the survey. Compare all values on both maps and test damaged files. The [prototype](engine-review.md#opening-a-resort) saved 55.2 ms at Rusutsu and 21.4 ms at Hirafu in those loops on a desktop. Measure the full load and peak memory on a phone.
- [ ] Unpack trees into the same survey. Keep their order. Measure the extra copies for the skyline and the three rider models before changing how they are built.

## Shorten a frame

1. **Build each rider's pose once.** `tags.ts` asks `pose.ts` for the top of the helmet. `crowd.ts` asks for the same bones again to draw the rider. Have Blood return the helmet position with the bones. Sort, project and check names for overlap in one pass. Keep the names and page elements in TypeScript. Check that the nearest name still wins and that a ridge still hides a rider's name.
2. **Pass all the boards to Blood together.** `others.ts` plays back one rider at a time. `snow.ts` passes each board to `jp_under` and then `jp_follow`. With 36 boards that takes 108 calls including playback. Give each stage a list. Pass the resulting tracks and spray to the ride in batches. Keep the player's particles and random numbers separate. Check tracks after a drop, a lift ride and a rider leaving.
3. **Send only the chairs in view.** `hill.ts` sends the full `scenery.hooks` buffer to WebGL each frame. Have Blood test lift visibility in one pass and pack the building, seat and hood lists together. Send just the occupied part. Check the view from above, an empty lift and a shared chair. The player's hood must stay open.
4. **Read the frame once.** `Game.hud` builds a new object on every read. The page read it seven times per resort frame and twice on a run. Keep the few values needed before the step separate. Pass the same readout to the rest of the page after the step. Check that jumping, boarding and the end screen still respond on the right frame.
5. **Project the view from above in batches.** `overview.ts` copies the same camera matrix for every name and dot. Give Blood the matrix once, the points and the measured text widths. Return visible positions and keep keyboard focus and drawing on the page. Check that the chosen name keeps priority.
6. **Check the cost of the picture.** On a phone, compare the cost of the shadows, ground, powder and flakes at fixed detail. Try drawing consecutive skyline sectors together. Count the bytes and calls for the trail and the near patch. Check the edges of the patch after a jump and a new start.
7. **Measure loops already in Blood.** Compare busy and empty particle pools and check the wall scan near buildings. Keep the order of collisions and random draws. Replay the same recorded rides before and after.

## Fit the phone with Safari open

- [x] Keep the lift button clear of the jump hint. Hide the hints while the player can skip the lift.
- [x] At 844 by 280, keep the choices, instructions and best score visible on the title. Make room for the name field below the mountain summary.
- [x] Keep the small map and buttons clear of the rings. On very short resort screens the title teaches the gestures and the rings have no captions. The browser check needs a Playwright page with touch enabled to see the rings.

## Shader maintenance

- [ ] Move the GPU programs in `shaders.ts` into `.glsl` files. Replace the text substitutions in `hill.ts` with explicit variants for the resort sky and snow. Check all variants on a run and both resorts. Moving the source files alone leaves the GPU work unchanged.

## How to compare

Run [work.mjs](../tools/browser/work.mjs) with a Playwright page against `bun dev`. It counts calls from the page to Blood during 60 steps and draws at full detail in a 390 by 844 window. The main run uses seed 4242. The crowd uses a single pose for each of 36 nearby riders, with no live connection. These are rounded averages from Chrome on 29 December 2026.

| Calls per frame | Alone | 36 without names | 36 with names |
| --------------- | ----: | ---------------: | ------------: |
| Main run        |    13 |              N/A |           N/A |
| Rusutsu         |    52 |              191 |           306 |
| Hirafu          |    40 |              180 |           295 |

With names, Blood built 67 to 68 sets of bones per frame. The lift buffers held 87,648 bytes at Rusutsu and 30,816 at Hirafu. In the opening view of the ride, fewer than 400 bytes were in use on average at either resort. The view and lift clock affect these counts.

The counters change how long a frame takes. Time a production build on a phone with the counters off. Compare the same route, detail and rider count before and after each change. Record the median and 99th percentile frame times, frames over 16.7 ms and time spent on the CPU and GPU separately where available. If drawing dominates, measure shadows, snow and spray before moving more code to Blood.

Set `globalThis.JAPOW_TIMING = true` in the Playwright runner for a separate pass without call counters. It reports page readiness, CPU step and draw submission time, intervals between animation callbacks and the count above 16.7 ms. The two percentiles cover 60 frames. The 99th is the slowest sample. Draw submission includes any wait for the driver. This does not measure GPU execution. Unrecognized or software rendering can leave the display measurements empty. Memory covers the ride's reserved Wasm bytes and the browser's JS heap estimate where available. Neither represents total memory on the device.
