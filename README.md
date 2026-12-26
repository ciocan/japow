# Japow

A snowboarding game for phones, set in deep Hokkaido powder. Japow is what riders call the snow in Japan. Play it at [japow.run](https://japow.run).

The game is written in [Blood](https://github.com/anomalyco/blood) and compiled to a 288 KB WebAssembly module. The page around it is TypeScript, React and Tailwind on [TanStack Start](https://tanstack.com/start), and WebGL2 draws the mountain.

## Run it

You need [Bun](https://bun.com) 1.5 and Node 22.19 or later. Node runs Vite and `cf`.

```sh
bun install
bun dev             # http://localhost:4173
bun dev --host      # also for phones on your network
```

## Play

One crash ends the run, and one tap starts the next. Torii gates come every two or three seconds with a fence on each side. Go through the gap, or jump the fence for twice the points. The gaps narrow over the first 1.3 km. Your result is the number of gates you passed.

Hold the phone in both hands. The left thumb has the snow and the right thumb has the air.

|              | Touch                                                        | Keys                          |
| ------------ | ------------------------------------------------------------ | ----------------------------- |
| Carve        | Slide the left thumb                                         | Arrows or A, D                |
| Jump         | Touch with the right thumb                                   | Up, W or space                |
| Flip         | Flick the right thumb up or down                             | Up or down in the air         |
| Spin         | Flick the right thumb left or right                          | Left or right in the air      |
| Grab         | Keep the right thumb down in the air                         | Hold shift or up              |
| Press        | Pull the left thumb down and hold                            | Hold down or S                |
| Butter       | Slide the left thumb while you press                         | Left or right while you press |
| Slide a rail | Ride up its ramp, then slide the left thumb to turn sideways | Left or right on the rail     |

Every mountain is new. A lap is 4.5 km through nine zones, in one of six orders, and each lap runs a little faster.

| Zone          | Length | What is there                                                                                     |
| ------------- | ------ | ------------------------------------------------------------------------------------------------- |
| Powder bowl   | 340 m  | Rollers and kickers                                                                               |
| Birch glade   | 420 m  | Close trees                                                                                       |
| Pillow storm  | 400 m  | Snow-capped boulders in a blizzard                                                                |
| Golden gully  | 440 m  | A natural half-pipe at sunset                                                                     |
| Lantern night | 480 m  | Stone lanterns and huts                                                                           |
| Fun park      | 780 m  | Pressed snow with jumps, rails and boxes. Tricks score double. Every second lap it opens at night |
| Carving piste | 860 m  | Pressed snow 62 m wide with no trees                                                              |
| Snow monsters | 440 m  | Firs buried in rime, and cornices to drop off                                                     |
| Twilight pipe | 320 m  | A cut half-pipe with walls 4 m high                                                               |

On pressed snow at speed the rider lays a carve right down on the snow, in the duck-stance style of [Miratori](https://www.youtube.com/watch?v=9vZfW5lICMc). On the toe edge the chest lies along the snow and the back hand slides ahead. On the heel edge the rider sits just off the snow with the front hand planted. Between edges they stand tall. Swap edges within 2.6 seconds to link carves, and each link is worth more than the last. Butter or spin half a turn on the piste and the rider stays switch, and carves the mirror image for half as many points again. Tricks landed within 4 seconds of each other build a combo worth up to three times the points.

## How it rides

The physics are forces, checked by `tests/physics.test.ts`:

- The snow pushes square to its surface. That one force pulls the board down the hill, slows it up a kicker and turns a drop onto a steep landing into speed.
- The edge pushes sideways only as hard as the lean can balance, so a turn at 60 km/h is wider than one at 30. In powder the board drifts a little, and the drift costs speed. At full lock you slow to about 9 m/s.
- In the air there is only gravity and wind. A flick makes the jump higher and throws a whole flip or spin. In the air it only works if there is time to bring it round. The rider tucks or opens up so that it ends as the snow comes. You cannot steer in the air, so line up the next gate before you jump.
- The legs carry the body. They straighten to jump, reach for the snow before it comes, and fold by about 30 cm on landing. A jump from bent legs goes higher.
- Rails and boxes are solid, and so are the sides of the jumps in the park. Get on from the ramp or from above. Running into the side is a fall.

White birds multiply your points. You start with three and can gather twelve. Ride near the fox until its paw prints fill up and it brings you three more.

## Check, build and deploy

Bun does the checking, with no ESLint, Prettier or tsc. The rules are in `bunfig.toml`.

```sh
bun check             # types
bun lint              # lint, with the rules that need types
bun fmt               # format
bun test --parallel   # ride the module without a browser, about 25 s
bun run verify        # all four, changing nothing

bun run preview       # the production build on http://localhost:4173
bun run deploy        # build, then put it on japow.run by hand
```

The site is one Cloudflare Worker, set up in `cloudflare.config.ts`. The page is the same for everyone, so the build prerenders it and Cloudflare serves it as a file. Sign in once with `bunx cf auth login` before you deploy by hand.

Cloudflare Builds deploys every push to `main`. It runs `bun check && bun lint --max-warnings=0`, and if both pass, `bun run deploy`. It does not run the tests, so run `bun run verify` before you push. Those two commands are kept in the Cloudflare dashboard, under the Worker's Settings, Builds.

The compiled module is in the repository, so you only need Blood to change the game itself. That takes Blood 0.0.23, and LLVM and LLD with the wasm32 target (`brew install llvm lld`).

```sh
bun run wasm          # check, test, build src/engine/japow.wasm
bun run wasm fast     # skip the Blood tests
```

## Where things are

- `game/` is the game, in Blood. `ride.blood` has the physics, `world.blood` the course and time of day, `ground.blood` the terrain, `trail.blood` the tracks, `flora.blood` and `body.blood` the models, `sound.blood` the instruments, and `frame.blood` everything exported to the page.
- `src/engine/` runs it in the browser. `module.ts` loads it and names its buffers, `render.ts` and `shaders.ts` draw, `game.ts` is the main loop, and the rest is input, sound and the readout. Offsets in `module.ts` must match `frame.blood`.
- `src/components/` has the screens. React draws those, and `engine/hud.ts` writes the numbers that change every frame straight to the page.
- `src/routes/` has the page and its head, and `src/styles.css` the Tailwind theme.

If a phone cannot hold 60 frames a second, the page lowers resolution first, then tree distance and detail. The steps are `LEVELS` in `render.ts`.

## Tests

Tests that need long rides use `PRACTICE` mode, where fences do not stop the rider and falls get back up. The game itself never does.

- `blood test` covers the terrain, course, tracks, models and sounds.
- `tests/soak.test.ts` rides with nine kinds of player for 12 simulated minutes each. It fails on traps, NaNs, a rider who stops making progress, a flock count that does not match the birds in the air, a park player who never slides a rail, or a carver who cannot link four carves.
- `tests/contact.test.ts` measures the gap between each part of the rider and the drawn snow through hard carves: from the start, right after a flip, and riding switch. It fails if the board, hand, hips or chest is not where it should be, or if the rider leaves the pressed snow for over 2% of the time.
- `tests/physics.test.ts` measures how the rider moves and works back to the forces: turning against lean, gravity, flight path, energy, landings, spins, flips and leg travel.
- `tests/gates.test.ts` plays 40 whole runs with each of seven kinds of player. It fails if a rider who holds the line cannot pass 50 gates in half of them, which would make the course unfair, or if a beginner gets past 10.
- `tests/park.test.ts` steers at rails, boxes and jumps from the side. It fails if the board ever passes through one, or if riding up a ramp no longer slides.
- `tests/edge.test.ts` rides the greybox mountain from `docs/greybox.md`, which `?edge` in the address turns on. It fails if the edge gives out too soon or too late, or if a skid does not end the way the thumb says.
- `tests/course.test.ts` rides step 2 of the same greybox, `?edge=course`, with careful, clumsy and brave players. It fails if daring does not pay, or if any chunk's risky line is never finished or always is.
- `tests/run.test.ts` rides step 3, `?edge=run`, which has jumps. It fails if a flip thrown in time does not land, if a late one does, or if the safe line ever needs a jump.
- `tools/browser/` holds functions that take a Playwright `page`, for a build served on port 4173. They cover two thumbs on the glass at once, the crash and the retry, menus, a picture of every zone and new move, 20,000 frames in a row, GPU cost, and close-ups of both carves from three sides.

Fonts are Mochiy Pop One and Zen Maru Gothic, under the SIL Open Font License in `src/fonts`.
