# Japow

A snowboarding game for phones, set in deep Hokkaido powder. Japow is what riders call the snow in Japan. The game is written in [Blood](https://github.com/anomalyco/blood) and compiled to a 288 KB WebAssembly module. A small WebGL2 page draws it.

## Play

```sh
node tools/serve.mjs          # http://localhost:4173, this machine only
node tools/serve.mjs --lan    # also prints an address for phones on your network
```

One crash ends the run, and one tap starts the next. Torii gates come every two or three seconds with a fence on each side. Go through the gap, or jump the fence for twice the points. The gaps narrow over the first 1.3 km. Your result is the number of gates you passed.

Hold the phone in both hands. The left thumb has the snow and the right thumb has the air.

| | Touch | Keys |
|---|---|---|
| Carve | Slide the left thumb | Arrows or A, D |
| Jump | Touch with the right thumb | Up, W or space |
| Flip | Flick the right thumb up or down | Up or down in the air |
| Spin | Flick the right thumb left or right | Left or right in the air |
| Grab | Keep the right thumb down in the air | Hold shift or up |
| Press | Pull the left thumb down and hold | Hold down or S |
| Butter | Slide the left thumb while you press | Left or right while you press |
| Slide a rail | Ride up its ramp, then slide the left thumb to turn sideways | Left or right on the rail |

Every mountain is new. A lap is 4.5 km through nine zones, in one of six orders, and each lap runs a little faster.

| Zone | Length | What is there |
|---|---|---|
| Powder bowl | 340 m | Rollers and kickers |
| Birch glade | 420 m | Close trees |
| Pillow storm | 400 m | Snow-capped boulders in a blizzard |
| Golden gully | 440 m | A natural half-pipe at sunset |
| Lantern night | 480 m | Stone lanterns and huts |
| Fun park | 780 m | Pressed snow with jumps, rails and boxes. Tricks score double. Every second lap it opens at night |
| Carving piste | 860 m | Pressed snow 62 m wide with no trees |
| Snow monsters | 440 m | Firs buried in rime, and cornices to drop off |
| Twilight pipe | 320 m | A cut half-pipe with walls 4 m high |

On pressed snow at speed the rider lays a carve right down on the snow, in the duck-stance style of [Miratori](https://www.youtube.com/watch?v=9vZfW5lICMc). On the toe edge the chest lies along the snow and the back hand slides ahead. On the heel edge the rider sits just off the snow with the front hand planted. Between edges they stand tall. Swap edges within 2.6 seconds to link carves, and each link is worth more than the last. Butter or spin half a turn on the piste and the rider stays switch, and carves the mirror image for half as many points again. Tricks landed within 4 seconds of each other build a combo worth up to three times the points.

## How it rides

The physics are forces, checked by `tools/physics.mjs`:

- The snow pushes square to its surface. That one force pulls the board down the hill, slows it up a kicker and turns a drop onto a steep landing into speed.
- The edge pushes sideways only as hard as the lean can balance, so a turn at 60 km/h is wider than one at 30. In powder the board drifts a little, and the drift costs speed. At full lock you slow to about 9 m/s.
- In the air there is only gravity and wind. A flick makes the jump higher and throws a whole flip or spin. In the air it only works if there is time to bring it round. The rider tucks or opens up so that it ends as the snow comes. You cannot steer in the air, so line up the next gate before you jump.
- The legs carry the body. They straighten to jump, reach for the snow before it comes, and fold by about 30 cm on landing. A jump from bent legs goes higher.
- Rails and boxes are solid, and so are the sides of the jumps in the park. Get on from the ramp or from above. Running into the side is a fall.

White birds multiply your points. You start with three and can gather twelve. Ride near the fox until its paw prints fill up and it brings you three more.

## Build

You need Blood 0.0.23, and LLVM and LLD with the wasm32 target (`brew install llvm lld`).

```sh
tools/build.sh         # check, test, build web/japow.wasm
tools/build.sh fast    # skip the tests
```

## Where things are

- `game/` is the game. `ride.blood` has the physics, `world.blood` the course and time of day, `ground.blood` the terrain, `trail.blood` the tracks, `flora.blood` and `body.blood` the models, `sound.blood` the instruments, and `frame.blood` everything exported to the page.
- `web/` is the page. `render.js` and `shaders.js` draw, `module.js` names the buffers, and the rest is input, sound and the readout. Offsets in `module.js` must match `frame.blood`.

If a phone cannot hold 60 frames a second, the page lowers resolution first, then tree distance and detail. The steps are `LEVELS` in `render.js`.

## Tests

Tests that need long rides use `PRACTICE` mode, where fences do not stop the rider and falls get back up. The game itself never does.

- `blood test` covers the terrain, course, tracks, models and sounds.
- `node tools/soak.mjs 12` rides the compiled module without a browser: nine kinds of player, 12 simulated minutes each. It fails on traps, NaNs, a rider who stops making progress, a flock count that does not match the birds in the air, a park player who never slides a rail, or a carver who cannot link four carves.
- `node tools/contact.mjs` measures the gap between each part of the rider and the drawn snow through hard carves: from the start, right after a flip, and riding switch. It fails if the board, hand, hips or chest is not where it should be, or if the rider leaves the pressed snow for over 2% of the time.
- `node tools/physics.mjs` measures how the rider moves and works back to the forces: turning against lean, gravity, flight path, energy, landings, spins, flips and leg travel.
- `node tools/gates.mjs` plays 40 whole runs with each of seven kinds of player. It fails if a rider who holds the line cannot pass 50 gates in half of them, which would make the course unfair, or if a beginner gets past 10.
- `node tools/park.mjs` steers at rails, boxes and jumps from the side. It fails if the board ever passes through one, or if riding up a ramp no longer slides.
- `tools/play.mjs`, `tour.mjs`, `long.mjs`, `gpu.mjs` and `pose.mjs` are functions that take a Playwright `page`. They cover two thumbs on the glass at once, the crash and the retry, menus, a picture of every zone and new move, 20,000 frames in a row, GPU cost, and close-ups of both carves from three sides.

Fonts are Mochiy Pop One and Zen Maru Gothic, under the SIL Open Font License in `web/fonts`.
