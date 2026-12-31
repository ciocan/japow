# Japow

A snowboarding game for phones, set in deep Hokkaido powder. Japow is what riders call the snow in Japan. Play it at [japow.run](https://japow.run).

The game is written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly. A second module loads only on a real mountain. The page around it is TypeScript, React and Tailwind on [TanStack Start](https://tanstack.com/start), and WebGL2 draws the mountain.

## Run it

You need [Bun](https://bun.com) 1.5 and Node 22.19 or later. Node runs Vite and `cf`.

```sh
bun install
bun run db          # once, makes the leaderboard's database on your machine
bun dev             # http://localhost:4173
bun dev --host      # also for phones on your network
```

If the ride changes while `bun dev` is running, the server restarts with a matching judge. Wait for the page to reconnect before starting another run.

## Play

Lean to carve. The deeper you lean and the longer you hold it, the more the edge wears, and a worn edge chatters, sprays and then lets go. Ease off in time and you save it. Hold on, or yank to the other edge, and you fall. One fall ends the run, and one tap starts the next.

Clean carves build speed. The course comes in pieces of 60 m, each with a safe line and a brave one. White birds wait on the brave line, and each one in your flock multiplies every point you score. A skid scares off half of them. The mountain gets steeper and faster up to the great gate at 1,200 m, about a minute down, and faster still after it.

Hold the phone in both hands. The left thumb has the snow and the right thumb has the air.

| Move               | Touch                               | Keys                      |
| ------------------ | ----------------------------------- | ------------------------- |
| Lean               | Slide the left thumb                | Left, right or A, D       |
| Press nose or tail | Slide the left thumb up or down     | Up, down or W, S          |
| Butter             | Slide sideways during a press       | Lean during a press       |
| Brake              | Pull farther down on the left       | Hold B                    |
| Jump               | Tap with the right thumb            | Space                     |
| Flip               | Flick the right thumb up or down    | I or K                    |
| Spin               | Flick the right thumb left or right | J or L                    |
| Grab               | Hold the right thumb in the air     | Hold Shift                |
| Japan grab         | Swipe up on the right in the air    | Hold Shift, then press Up |
| Pause              | The button in the corner            | Escape or P               |

The controls are the same in every mode. Let the board come flat after a carve or a stop. A jump or flick during the turn is lost. Tap again to jump. Start a spin or flip before takeoff and leave time to finish it. Flips need a kicker or a drop.

To stop, hold B or pull farther down on the left. Steer as you start to choose which way to turn across the hill. Stay on the brake to hold the edge. Let go to ride on with the same foot forward.

At the title, press Enter to drop in. P opens Practice, A opens About, T opens the top 10, D starts the daily mountain and R opens Real resorts. On the leaderboard, press 1 for Today or 2 for All-time. In Real resorts, press 1 for Rusutsu or 2 for Grand Hirafu. Esc goes back. At a resort, press N to enter your name. Shortcuts wait while you type or choose an option. In Practice, O selects where to start, E opens board setup and U saves it. Pause with P or Esc. On a device that can vibrate, turn vibration on or off there with V. It starts off. M controls sound separately. R starts Practice over from pause. After a run, S shares it and D switches between the daily mountain and a new one.

Use Tab and Shift+Tab to reach every button, link and option. Enter follows a link or presses a button. Space presses a button too. Use the arrows to change a selection, including the two lists on the leaderboard. Esc closes a dialog and returns to the button that opened it.

Choose **Practice** on the title or open `/?practice` to [ride the same line again](docs/practice.md). Choose Full mountain, Side bank or Rail. Tap the board beside it to choose Twin or Powder, your lead foot and a duck or forward stance. You keep the setup on a retry. Try the bank to the right of the piste, then turn back through the gate. The middle stays open. For a 50-50, ride straight onto the rail. For a boardslide, start leaning once on the rail and let go halfway along. Tap to jump off early. The same mountain starts again after a fall or with Start over on pause. Your score stays off the leaderboard and your records stay as they were.

To see frame times, open `/?practice&dev` or pause Practice and choose **Dev mode**. G switches the counter on or off. Press T while paused or after a fall to see the report and C to copy it. Compare the average with the slowest 30 frames. The copy also separates deep snow. These are browser frame intervals. See [what the report measures](docs/practice.md#dev-mode).

The left thumb can keep steering through a jump. Tap with the right thumb or press Space to jump straight. Flick left or right for a 180, up or down for a flip. A flick includes the jump. In the air, steer after a straight jump to twist the board under the shoulders. It comes back in line to land. On a keyboard use J and L to spin, I and K to flip. Hold the right thumb or Shift to grab, then let go before landing. For a Japan grab, start a new touch in the air and swipe up on the right, or hold Shift and press Up. Keep holding until the front hand hooks the toe edge. Slide the left thumb up to press the nose, down to press the tail. The up and down keys do the same. Jump while you hold a nose press for a nollie or a tail press for an ollie. While pressing, slide sideways to butter. Let go as the board comes round. Half a turn puts you in switch. Pause to see the controls.

Every ranked mountain is new, except the daily one. That is the same for everyone who shares the date, and keeps its own best.

A run that makes the top 10 asks for a nickname. "Today" ranks the daily mountain and starts empty each day. "All-time" ranks every run.

The rules and the reasons for them are in [docs/game-design.md](docs/game-design.md), the course in [docs/run-design.md](docs/run-design.md), the playtest builds in [docs/greybox.md](docs/greybox.md) and every decision in [docs/decisions.md](docs/decisions.md).

### The gates game

[japow.run/?old](https://japow.run/?old) still plays the game this one replaced. Torii gates come every two or three seconds with a fence on each side, and the result is the number you passed. A lap is 4.5 km through nine zones, with a fun park, a carving piste, a gully and a half-pipe. Tricks landed within 4 seconds of each other build a combo, and riding near the fox earns three birds. Use the same presses to butter and ride switch.

### Real mountains

`/rusutsu` is a real place: all three mountains of [Rusutsu](docs/resorts/rusutsu.md), with their fourteen chairlifts and four gondolas to take you back up. `/hirafu` is [Grand Hirafu](docs/resorts/hirafu.md) in Niseko, with seven chairlifts and two gondolas. Each opens on the resort from above. Click any place or name to ride from there, and press O to come back to it. The home page leads to both through `/resorts`. Pull the left thumb farther down or hold B to brake. There is no score, and falls get back up. Pick a lift name in the view from above to start at its queue. To reach a lift on the board, ride slowly into the queue at the bottom, facing the way the chairs leave. The rider frees the back boot, pushes to the line and looks back for a chair. For a gondola the rider steps off the board and carries it through the door. At the top the rider clears the ramp and stops to strap in. Steer or brake to join another queue.

The small map in the corner shows where you are, with north up. Tab changes its size and selects the map button. Press Space to keep going from 300 m across to 620 m, to the whole mountain, and then off. Tab again moves on to the next button. The mountain button or O stops the ride and shows the mountain from above, with the names of the pistes. The arrows turn it, + and - zoom, W, A, S and D move across it, and Esc goes back. Enter rides from the ring. To choose a name, press Tab for the first one or Shift+Tab for the last. Up and Down step through them. Home and End take you to the ends. Press Enter to ride, or Tab to reach the other controls.

To take a lift, choose its name on the map or ride slowly towards the green arrows at the base. Follow the blue marks. The rider frees the back boot to push to the chair. For a gondola the rider takes the board off and carries it. Hold the brake to wait in the queue. Let go to move up. Once a chair is on its way, the rider goes ahead to meet it. At the top, clear the ramp before turning back.

Enter skips the rest of a lift ride, M turns the sound on and off, and P pauses and lists the keys.

### Full screen

On an Android phone the game fills the screen when a ride starts. The button in the top corner, or F on a keyboard, turns that on and off. Leaving it with a swipe or Esc pauses the ride, and later rides stay in the window.

An iPhone has no full screen for web pages, in any browser. The button there explains how to put Japow on the home screen, and from that icon it opens without the browser around it.

The maps are in `public/resorts`. These scripts download the survey data and make them again:

```sh
for step in map heights canopy horizon bake; do bun tools/resort/$step.ts; done
for step in map heights canopy horizon country bake; do RESORT=hirafu bun tools/resort/$step.ts; done
```

## How it rides

The physics are forces, checked by `tests/physics.test.ts`:

- The snow pushes square to its surface. That one force pulls the board down the hill, slows it up a kicker and turns a drop onto a steep landing into speed.
- The edge pushes sideways only as hard as the lean can balance, so a turn at 60 km/h is wider than one at 30. In powder the board drifts a little, and the drift costs speed. At full lock you slow to about 9 m/s.
- In the air there is only gravity and wind. The rider starts a half turn or a full flip while the board can still push against the snow. Tucking speeds up the turn. Opening up slows it. A short jump can leave too little time to finish. A twist in the air changes where the board points. It cannot change where the rider lands.
- The legs carry the body. They straighten to jump, reach for the snow before it comes, and fold by about 30 cm on landing. A jump from bent legs goes higher.
- Rails and boxes are solid, and so are the sides of the jumps in the park. Get on from the ramp or from above. Running into the side is a fall.

The edge limit, the skid, the landings and the powder of the redesign sit on top of those forces, in `wear_edge`, `lose_edge` and `touch_down` in `game/ride.blood`.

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

The site is one Cloudflare Worker, set up in `cloudflare.config.ts`. The page is the same for everyone, so the build prerenders it and Cloudflare serves it as a file. To deploy by hand, sign in once with `bunx cf auth login` and copy `.env.example` to `.env`. It takes the ID of your Cloudflare account and of your D1 database, which are not in the code.

Cloudflare Builds deploys every push to `main`, in about a minute. It only runs `npx cf build` and `npx cf deploy --prebuilt`, without the types, the lint or the tests, so run `bun run verify` before you push. Those two commands are kept in the Cloudflare dashboard, under the Worker's Settings, Builds. The two variables of `.env.example` are there too.

[release-please](https://github.com/googleapis/release-please) keeps a pull request open with the next version and its changelog, made from commit subjects like `feat: add East Mountain`. Merging it makes the tag and the GitHub release. The site does not wait for a release. Every push to `main` is online at once.

Both compiled modules are in the repository, so you only need Blood to change the game itself. That takes Blood 0.0.25, and LLVM and LLD with the wasm32 target (`brew install llvm lld`).

```sh
bun run wasm          # check, test, build japow.wasm and resort.wasm, and write layout.gen.ts
bun run wasm fast     # skip the Blood tests
```

## The leaderboard

The page records the time step, steering and buttons of every frame, and the server rides the recording again on the same module to find the score. It never uses the score that the page sends. The rules are in [the design](docs/superpowers/specs/2026-12-26-leaderboard-design.md).

- Names and scores are in the D1 database `japow`. Recordings are in the R2 bucket `japow-runs`, about 3 to 6 KB for each minute, next to every module they were ridden on.
- `bun run board` counts the games played on japow.run, and lists the entries with the server's marks. `slow` means that far more time passed than the run lasted, and `jitter` that the steering turned back faster than a thumb does. Honest players can earn both.
- `bun run board hide <id>` takes an entry off, and `show` puts it back.
- After a change to the ride or the points, raise `SEASON` in `src/server/board.ts`. Both lists start again. Give local bests the same season number in `src/engine/records.ts`. Earlier rows and local bests stay in place.
- A new file in `migrations/` has to be applied before the code that needs it is pushed: `bun run db:live`.

## Where things are

The [engine review](docs/engine-review.md) covers the ride, drawing and the [Blood packages](docs/blood-packages.md). The [refactoring queue](docs/refactoring.md) lists what to try next and how to measure it with `tools/browser/work.mjs`.

- `game/` is the game, in Blood. `ride.blood` has the physics, `chunks.blood` the course, `world.blood` the zones and time of day, `ground.blood` the terrain, `tiles.blood` the triangles of the strips and the patch of snow, `trail.blood` the tracks, `others.blood` the tracks and the spray of other riders, `flora.blood` and `body.blood` the models, `sound.blood` the instruments and the valley reverb, and `frame.blood` the buffers for each picture. `controls.blood` reads gestures and keys, records the moves, converts the bytes for compression and measures the recording. `session.blood` picks the daily mountain, decides when a run ends, compares scores, controls the readout and chooses the next lesson. `timing.blood` sets the step, slow motion, vibration and picture detail. `picture.blood` orders the models, checks when the patch needs another upload, aims the rider's shadow and moves the falling snow. `mix.blood` sets the sound levels and schedules the voices.
- `resort/src/` is the part of the Blood engine that only real mountains need. `view.blood` checks what the camera can see. `trees.blood` picks the trees for the ride and for the picture. `ground.blood` picks the squares of ground to draw. `country.blood` makes the distant ground, the roads and the textures for the snow. For the view from above, it also reads the ridges, light, forest and shoreline on the original grid. The view uses one extra 256 by 256 texture. `mesh.blood` makes triangles for buildings, towers and chairs from the model descriptions in `houses.ts`, `lift.ts`, `carrier.ts` and `cabin.ts`. The buildings at each end come from `station.ts` and `canopy.ts`. Close to the queue, `platform.ts` adds the glass, handrails and lamps. `station.blood` levels the snow at both ends of a lift and fits the cable to the platforms and towers. `game/lift.blood` places the rider and the chairs on the same cable. `resort/src/lift.blood` fits the wheels above or below the rope. It chooses which chairs, hoods and wheels to draw. `tower.ts` builds the steelwork around the same axles. `game/station.blood` keeps the rider and board clear of the padding. `pose.blood` turns the 80 bytes of a pose into bones and back. `sending.blood` chooses when to send a pose or a chair. `people.blood` plays back the other riders and seats them on lifts. `crowd.blood` chooses their models and shadows. `model.blood` makes the small models. `snow.blood` remembers two minutes of tracks and picks the pieces to cut. `overview.blood` fits the map to the screen and follows a tap down to the snow. `survey.blood` reads the snow, finds a clear place to drop, casts tree shadows and draws contours. `src/engine/survey.ts` gives the page views of the same map. `scenery.ts` passes draw lists to WebGL.
- `src/engine/` runs it in the browser. `module.ts` loads it and names its buffers, `render.ts` draws with the GLSL in `shaders/`, `shaders.ts` selects the variants, `game.ts` connects the animation clock and the screens to the ride, `mode.ts` reads the address, `run-hud.ts` and `coach.ts` are the readout and its lessons, `records.ts` keeps the best scores on the phone, and the rest is input and sound. On a resort `together.ts` runs riding together: `live.ts` is the connection, `wire.ts` reads and writes messages, `pose.ts` and `others.ts` pass them to Blood, `crowd.ts` draws them, `tags.ts` puts names over them, and `snow.ts` their tracks and spray. `hud.ts` is the readout of the gates game. `tools/layout.ts` reads buffer sizes and offsets from Blood and writes `src/engine/layout.gen.ts`.
- `src/server/` is the leaderboard's side of things. `functions.ts` is what the page can ask, `board.ts` has the rules, `tickets.ts` signs the tickets and `cloudflare.server.ts` connects them to Cloudflare. On the page, `online.ts` talks to it and `recording.ts` compresses the moves that Blood recorded.
- `src/components/` has the screens. React draws those, and the readouts in `engine/` write the numbers that change every frame straight to the page.
- `src/routes/` has the two pages and their heads: the game at `/` and [the About page](https://japow.run/about) at `/about`. `src/styles.css` has the Tailwind theme.
- `src/site.ts` has the words and the picture that a link to Japow shows in chats and on social sites. `public/sitemap.xml` lists the pages for search engines, so a new page has to be added there.

On `bun dev` a resort is ridden alone, so that nobody shows up on the real mountains by accident. Add `?live` to the address to join the real server, or `?live=ws://localhost:9410` for one of your own. [live/README.md](live/README.md) says how to run it.

If a phone cannot hold 60 frames a second, Blood lowers the resolution and detail, then draws fewer distant trees. The steps are in `QUALITY` in `game/timing.blood`. A single slow frame does not change the picture. Several seconds of steady riding can bring detail back.

## Tests

The [realism plan](docs/realism-plan.md) gives the order of work and the checks for movement, models, lighting and phone performance. With Playwright and local Chrome, `node tools/browser/smoke.mjs pose engine` runs the first browser checks against `bun dev`. Each run keeps its pictures and results in a new folder under `tools/shots/`.

Save an old build with `git show 6ca4f45:src/engine/japow.wasm > /tmp/original.wasm`. After `mkdir -p tools/shots`, run `bun tools/browser/turns.ts /tmp/original.wasm` and `bun tools/browser/lines.ts /tmp/original.wasm`. The first checks 54 turns. The second saves the rounded inputs and both poses through a jump, rail, skid, fall and the length of the mountain. With the dev server running, `node tools/browser/smoke.mjs look outfit` measures the visible rider in 18 views of the recorded turns. It also checks all 16 jackets by day and night, with fifteen close views of the kit. It reads both sides of the goggle strap against the lettering on the page. `bun test tests/clothing.test.ts` checks the width of the jacket, sleeves and trousers and the space between the gloves and knees in a turn. `bun test tests/grip.test.ts` checks that the thumb and fingers hold the board between them. `bun test tests/binding.test.ts` checks that the footbeds stay against the deck as it bends and the edges meet on every model. After recording the lines, `bun tools/browser/fit.ts` measures joint gaps, stretch at the seams, how far the cloth moves when detail changes and the error in a live pose on all four models. `node tools/browser/smoke.mjs crowd` checks 36 riders going through both changes in model on each resort. `JAPOW_BASE=6ca4f45 python3 tools/browser/rehearse.py` runs the full local checks in a private copy. See the [setup](docs/realism-plan.md) for what it needs.

Tests that need long rides use `PRACTICE` mode, where fences do not stop the rider and falls get back up. The game itself never does.

- `blood test` covers the terrain, course, tracks, models and sounds. Run it in `resort/` for the trees, ground and camera of a real mountain. `bun run wasm` runs both and gives the native terrain test 16 MiB of stack where the default is smaller.
- `tests/timber.test.ts` follows the grain along and across a board. It checks the slope on both sides of each join.
- `tests/crust.test.ts` measures the step in height at each join in the snow. It compares the ripples along the wind and across it. The slope used for light at each point must agree with the heights on both sides, even across a join.
- `tests/textures.test.ts` rebuilds both snow textures from the uploads during a ride, including turns, jumps and new starts.
- `tests/mesh.test.ts` checks the three densities of the strips and the edges of the patch under the board.
- `tests/layout.test.ts` checks that the page has the current buffer sizes and offsets. `tests/resort.test.ts` also checks the lists that pass between Blood and WebGL.
- `tests/soak.test.ts` rides with nine kinds of player for 12 simulated minutes each. It fails on traps, NaNs, a rider who stops making progress, a flock count that does not match the birds in the air, a park player who never slides a rail, or a carver who cannot link four carves.
- `tests/carving.test.ts` checks the knees and chest as the board passes under the rider in a [linked turn](docs/riding-reference.md#what-to-look-for-in-the-linked-turns). It checks how far the legs reach on each edge. It measures the bend above each boot and how fast the knees and neck move through short and long turns at 60 and 120 Hz, with either foot first and in switch. It follows both elbows and wrists from the reach toward the snow until the release. It checks a shallow traverse, a saved skid and where the board lands in two recorded falls.
- `node tools/browser/smoke.mjs carving` checks 192 pictures of those turns from beside the board and from the chase camera. It saves the position of each knee, ankle, shoulder, elbow and wrist in the picture. The view across the board stays fixed to the slope for comparisons.
- On a Mac with Xcode, run `bash tools/browser/ios/run.sh /path/to/isolated-copy` against `bun dev` in that copy. Safari on a fresh iPhone simulator checks 55 views. It measures the light on open snow, the knees on each edge change and the height of both gloves. It follows the queue, seat and exit on both hills. It uses two touches at once, rotates the phone, goes Home and returns. See [the full rehearsal](docs/realism-plan.md#how-to-verify-each-build).
- `tests/contact.test.ts` measures the gap between each part of the rider and the drawn snow through hard carves: from the start, right after a flip, and riding switch. It fails if the board, hand, hips or chest is not where it should be, or if the rider leaves the pressed snow for over 2% of the time.
- `node tools/browser/smoke.mjs shortcuts` tries the shortcut on each screen. It checks that names, dialogs, held keys and browser shortcuts do not start a ride.
- `node tools/browser/smoke.mjs keys` plays by keyboard alone. Check focus, the leaderboard, full screen, board setup, the two real mountains, a lift, both kinds of run, the question after a fall and all older modes. It checks Share with a private copy of the clipboard. The local production check `board` saves a nickname using the keyboard.
- `node tools/browser/smoke.mjs welcome` checks the moving rider behind the title, the three practice openings, touch targets and button positions in 448 views.
- `node tools/browser/smoke.mjs practice` goes from the title through a pause, a retry, a fall and another retry. It checks the mountain, the records, the network and the way back in 31 views.
- `node tools/browser/smoke.mjs setup` changes the board setup by touch and keyboard. It checks all eight setups against the ride and the drawn board, plus Cancel, Escape, pause and retry.
- `tests/moves.test.ts` checks when the rider can jump, spin, flip or start a press. `node tools/browser/smoke.mjs moves` tries taps, flicks, Space and a spin key on both edges. Each test then lets the board come flat and jumps again.
- `tests/thumb.test.ts` passes the thumb paths and keys through Blood. `bun tools/browser/gestures.ts [seed] [folder]` varies the sampling rate, drift and timing. `node tools/browser/smoke.mjs hands` rides the same moves with two fingers and a keyboard. `node tools/browser/smoke.mjs thumbs` drags from the middle of the left ring through two carves at 17 sizes. It measures the gap from both controls to the visible rider and checks the pull to a stop.
- `tests/flat.test.ts` switches the load from one foot to the other. `tests/contact.test.ts` compares both bent halves of the board with the snow. `joints.ts` saves the nose, tail, transfer and a short touch for `smoke.mjs stance`. For an ollie or nollie compare the jump with the takeoff and landing in `tools/shots/joints/*-board.csv`. The same tests follow a nollie through a butter into two linked switch carves. They also stop short, turn too far, save a skid and hold through one.
- `tests/bank.test.ts` rides the bank high and low, passes it by and misses the return at six input rates. Run `bun tools/browser/joints.ts` then `node tools/browser/smoke.mjs stance` for the marked frames and the gate.
- `tests/side-bank.test.ts` checks two continuous banks on the baked survey grids, with nearby trees and real clearance. `node tools/browser/smoke.mjs banks` saves 30 views and the inputs for each crossing.
- `tests/lineup.test.ts` checks the same keys against the board, pressure, brakes and rotation in all modes, the daily mountain and both real resorts.
- `tests/display.test.ts` feeds the display clock missed frames, a steady 30 Hz, a long stall and a recovery. Run `node tools/browser/smoke.mjs detail` to check the picture on the frame that changes size.
- `tests/paused.test.ts` turns a phone during a paused jump. It checks the projection and the exact next frames on a run and in practice. A direct `game.frame` with zero time redraws an existing frame. The recorder always supplies a positive time.
- `bun tools/browser/waves.ts /tmp/original.wasm` compares the whole readout and events at every ranked step, then scores the same recording on both builds. It checks every pair of chunks through twelve waves, both practice openings and all six orders of the old gates game. See [the long rides](docs/practice.md#long-rides).
- `tests/motion.test.ts` checks the optional [force readout](docs/practice.md) and keeps local practice recordings off the leaderboard. After `lines.ts`, run `bun tools/browser/forces.ts` for two sets of traces in `tools/shots/lines/`. Each uses the recorded inputs. The first uses the original rules of the line, the second adds `TRAINING`. A blank radius means a straight path. Heights at the nose and tail are taken before the ends bend.
- `tests/dynamics.test.ts` checks loading, energy, a save and the two ways out of a skid. `tests/flight.test.ts` checks the last loaded step and angular momentum at five frame rates. `tests/balance.test.ts` reconstructs the centre of mass from the matrices that draw the rider. Run `bun tools/browser/joints.ts` for recordings and joint traces, then `node tools/browser/smoke.mjs stance` to see them in the game.
- `tests/shape.test.ts` compares the leading end of each setup with the drawn snow. `bun tools/browser/boards.ts` writes matched powder lines and the outcomes at six input rates to `tools/shots/boards/`.
- `tests/stance.test.ts` compares binding angles, hips, knees, edge clearance and the path in practice. `tests/binding.test.ts` checks the pads on a bent board and the position of their shade on the top sheet. Run `bun tools/browser/joints.ts` first. `node tools/browser/smoke.mjs bindings` checks the vertices sent to WebGL and takes the same pictures from the chase view and up close.
- Run `bun tools/browser/air-view.ts` to record 60 approaches and measure the space around each grab and its landing at three sizes. Use `bun tools/browser/air-view.ts tools/shots tools/shots/air-lines.json` to check a second build on those same moves. After `joints.ts`, run `node tools/browser/smoke.mjs grasp` to count the pixels of the grabbing glove in play and in a close replay.
- Run `bun tools/browser/chase.ts` after `lines.ts` and `joints.ts`. It checks camera acceleration, turn rate, roll, bird flight and framing through the whole run at five sizes. `node tools/browser/smoke.mjs sight` counts how many pixels of the steel and its approach marks are visible over the rider's shoulder.
- Run `bun tools/browser/gaps.ts` after `waves.ts`. Check the view of both lines at 42 m, the way past posts and trunks, and the camera through falls. `node tools/browser/smoke.mjs approach` checks the same recordings with snow, birds, trees and gates in the picture. It follows one bird across the line frame by frame.
- After `joints.ts`, run `node tools/browser/smoke.mjs clear` to check the score, speed, trick, captions and edge warning against the rider. It saves 230 views with touch or keyboard controls, including two with room for a phone's camera.
- `tests/rail.test.ts` checks contact with the steel, slide distance, turning both ways, jumping off and landing. `tests/deck.ts` measures the underside of the actual board. `node tools/browser/smoke.mjs steel` checks both the pipe and the box on a bend, then a slide, a brush and a fall from the top of the full practice mountain. `node tools/browser/smoke.mjs rails` checks the same line from the title. Ride straight, drag across, jump off and hold through a fall.
- `tests/stops.test.ts` checks the edge under both feet. `tests/stop-entry.test.ts` follows a press and a butter into a stop. `tests/stop-controls.test.ts` compares a key with a long pull and replays the score.
- `bun tools/browser/stopping.ts` measures 92 stops on hard snow, in powder and on both mountains. `node tools/browser/smoke.mjs stops` checks both edges with the game camera and from the side.
- `tests/hill-force.test.ts` stops on surveyed slopes on both mountains, stays still for ten seconds and rides away. `node tools/browser/smoke.mjs brake` checks both the ordinary brake and the practice solver in twelve views.
- `tests/physics.test.ts` measures how the rider moves and works back to the forces: turning against lean, gravity, flight path, energy, landings, spins, flips and leg travel.
- `tests/gates.test.ts` plays 40 whole runs with each of seven kinds of player. It fails if a rider who holds the line cannot pass 50 gates in half of them, which would make the course unfair, or if a beginner gets past 10.
- `tests/fall.test.ts` crashes on purpose 98 times, at every speed and on both edges. It fails if the falling body comes apart, sinks through the mountain, leaves the picture, or will not lie still.
- `tests/smooth.test.ts` rides wildly for eight minutes and measures how far each bone turns in one frame. It fails if a hand, knee or head jumps, which a screenshot cannot show.
- `tests/park.test.ts` steers at rails, boxes and jumps from the side. It fails if the board ever passes through one, or if riding up a ramp no longer slides.
- `tests/edge.test.ts` rides the greybox mountain from `docs/greybox.md`, which `?edge` in the address turns on. It fails if the edge gives out too soon or too late, or if a skid does not end the way the thumb says.
- `tests/course.test.ts` rides step 2 of the same greybox, `?edge=course`, with careful, clumsy and brave players. It fails if daring does not pay, or if any chunk's risky line is never finished or always is.
- `tests/run.test.ts` rides the course of the game itself, with powder and jumps. It fails if a flip thrown in time does not land, if a late one does, or if the safe line ever needs a jump.
- `tests/records.test.ts` checks the best scores, the daily mountain, the words on the end screen and that the coach says one thing at a time.
- `tests/vibration.test.ts` checks that the motor starts off and stops on pause. `node tools/browser/smoke.mjs feel` plays the same run with sound and without it. It compares a long turn that wears the edge with a crooked press that skids at once. The test motor can also disappear or refuse a pulse. It checks the pause screen on a resort at 22 sizes.
- `tests/sound.test.ts` checks that the board goes quiet at a stop and compares the valley reverb with its original envelope at three sample rates. Run `node tools/browser/smoke.mjs audio` to listen through the browser's own graph without using the speakers. It checks both channels on the same stop, simultaneous hits, the output peak, mute, pause and recovery after an interruption.
- `tests/season.test.ts` puts the same board on the same line in Practice and on the new leaderboard. The judge must read the same score, distance, flock and fall. It refuses practice starts and board setups.
- `tests/replay.test.ts` plays 32 runs the way the page does, by thumb and by keys at four frame rates. It fails if riding a recording again gives another score.
- `tests/passengers.test.ts` checks the boots, boards and room on a shared lift. `tests/lift-kit.test.ts` checks which boots and bindings each model draws.
- `tests/platform.test.ts` measures the step onto and off each lift, the bends at the ends, the clearance of each side and the height of the wheels on every tower. It checks a transfer after the gondola and a ride past the same queue.
- `tests/queue.test.ts` takes each lift from the snow and from its name on the map. It checks each push, both boots, carrying the board, the speed of each step and the stop to put the board back on.
- `tests/turnaround.test.ts` tracks every empty seat through both turns. It checks the radius, height, speed, spacing and the rate of the turning wheel.
- `tests/station.test.ts` checks the queue, the brake, map starts, the return cable and the space around each gate.
- `bun tools/browser/stations.ts` tries to ride through walls, ropes and staff huts. It checks every vertex near an impact and at the pass readers. It tries both turns on each ramp and waits over a minute with the brake on before leaving.
- `bun tools/browser/walls.ts` measures the gap from the clothed rider and board to the wall panels, window frames and posts. It follows each route from the map and through the readers, including the two lifts that share a hall.
- `tests/transfer.test.ts` projects both cabins and their ski baskets through the angled opening in the shared hall.
- `tests/tower.test.ts` checks a tap on each post and a moving board beside it. `bun tools/browser/towers.ts` checks the board, clothing and limbs through a slide past a pad, a jump, a fall and getting back up.
- `tests/sheaves.test.ts` checks the grip and cabin roof against each tower. `tests/rollers.test.ts` checks the axles, contact with the rope, wheel speed and the width of the padding.
- `node tools/browser/smoke.mjs aerial` checks how the surveys meet from above. It points back at every label and starting place on both mountains at five sizes. It measures the change in colour at the rim and the contrast inside it.
- `node tools/browser/smoke.mjs pylon` checks the wheels, the full view up the line and the foot of the tower at three sizes. It compares two angles of the spokes and counts the triangles saved on distant towers.
- `tests/hut.test.ts` starts at nine points around each staff hut. Check the space on both sides, the first second of the glide and the turn out. Leave a start on open snow where the player chose it. Keep both tips in view in the turn into Across No.2 at 30, 60 and 120 Hz. Check the room beside the helmet in a fall near King Holiday.
- `tests/lens.test.ts` checks the way out from a wall and follows the rider around a corner. `node tools/browser/smoke.mjs lens` measures how much of the helmet and jacket stays in view beside a house, a lift hall and a staff hut on both mountains. Watch the neighbouring hut as the rider undoes the back binding at Rusutsu.
- `tests/foundations.test.ts` checks the lower edges of the halls and village walls against the snow every 25 cm on both mountains.
- `tests/station-roof.test.ts` fits both cables under the roof, checks the signs on the gables and looks for the floor under a raised platform.
- `tests/roofs.test.ts` follows the shade of a roof in four directions, across a bank and to the edge of a map. The plane under the survey can tilt without moving the shadow.
- `tests/windows.test.ts` checks that the corners of the glass line up with the opening in each wall on both mountains. It fits every triangle of a house in the sphere the camera tests. Check that the simpler walls for shadows have the same bounds and surface area.
- `tests/lift-light.test.ts` checks the reach of each shadow, the fit of each booth and the space between the wheel and its cover. Every edge of the snow on a booth must meet snow or timber.
- `node tools/browser/smoke.mjs sills` looks along the foot of the wall at a lift and a house on each mountain. Check the shade on the snow and on the wall separately. Clear it on the open piste and return from a different direction. Draw the whole village for the camera and the sun too. Require the same pixels.
- `node tools/browser/smoke.mjs cushions` sits on a chair and in a cabin at both resorts. Measure how much light the passenger keeps off the seat. Repeat with the same seat marked empty.
- `node tools/browser/smoke.mjs terminal` looks at each end of every cable at three sizes. It compares the shadows on and off and checks that the fine parts go away in the distance.
- `tests/cabin.test.ts` checks the floor, the gap at the seals, the glass and the faces on each gondola. It also measures how long the doors stay open and which side opens.
- `bun tools/browser/visors.ts` checks the room over the helmet on every covered chair at 30, 60 and 120 Hz. It follows the visor down and back up.
- `bun tools/browser/wheels.ts` checks the moving seats against every part of the rider and the board. It also checks the space a seat could cross while the rider waits at the bend or starts with the brake on.
- `bun tools/browser/doors.ts` checks the rider and the board at every step through both doors at 30, 60 and 120 Hz. It checks the grip, both benches and the gap under the tail.
- `tests/bench.test.ts` follows the rider onto the cushion of each chair or cabin. It checks where the hands, knees and hips come to rest, the length of the legs and the speed of the change.
- `node tools/browser/smoke.mjs resort` drops in from the map with Enter. It follows Heavenly View and Heavenly Ridge A without a fall. It checks the free foot at the side entrance to No.3 Quad, the lift and the height on getting off.
- `node tools/browser/smoke.mjs boarding` looks at eighteen points on every lift at five sizes. It repeats fifteen of them with other riders, from the first reach for the safety bar until the view has come all the way round. It takes twenty-five more views from the first reach for a binding until the board moves away from the ramp. It also checks nine views from outside the gate to the seat. It measures the rider and the helmet with and without the chair, checks the skip button and saves the views.
- `bun tools/browser/lift-views.ts` follows every lift at five sizes. It checks both tips, the helmet, the height of the camera and how fast the view turns and moves. It rides all the way at 30 Hz and skips at 60 and 120 Hz.
- `tests/resort.test.ts` checks the map of the real mountain against published figures, then rides it: braking on the steep, skating on the flat, the edge of the map and the lift. It skips itself without the map.
- `tests/wire.test.ts` reads every example out of `live/PROTOCOL.md`. It fails if the page and the live server no longer speak the same language.
- `tests/live.test.ts` runs the connection with a made-up socket and clock: every way it can end, the pings, the pauses and the server's time.
- `tests/pose.test.ts` sends poses of real rides there and back, and then random bytes. It fails if a bone moves by more than a few millimetres, or if anything is no longer a number.
- `tests/others.test.ts` checks how other riders glide, sit on chairs and stop. `tests/clock.test.ts` checks that two pages have the same chairs in the same places.
- Run `node tools/browser/smoke.mjs crest` to watch both sides of the nose break the surface in three deep cuts. Measure the rider’s contrast with and without the spray.
- Run `node tools/browser/smoke.mjs pillows` to compare the light on the lip of a deep track with the slope of the snow mesh. Follow it through a storm, a turn between two firs and a jump.
- Run `node tools/browser/smoke.mjs sparks` for the light at a gate and beside a bird or the fox. Cover the sparks and compare the rider, boots and board. Check that the light shows against bright snow.
- Run `node tools/browser/smoke.mjs groomer` for the parked piste basher. Check both tracks, the blade and the shadow from each side of the piste and at night.
- Run `node tools/browser/smoke.mjs scatter` for spray and falling snow in the dark. Check the back of each light, the windows and a grain against a floodlight.
- Run `node tools/browser/smoke.mjs beams` for the park at night. Check the comb, the shade under each boot and the space under the tips of the board.
- Run `node tools/browser/smoke.mjs masts` to check the four floodlights, the hoods and the padding below by day and at night.
- Run `node tools/browser/smoke.mjs park` to check the snow on a rock and the bands on a piste marker. Move the origin and check the grain again.
- Run `node tools/browser/smoke.mjs farm` to check the doors, windows and snow on a farmhouse. Cast the shadow of a fir onto the roof in the sun. Watch the edge of the shadow in moonlight.
- Run `node tools/browser/smoke.mjs pools` to compare the same snow with the lamps on and off, under a gate, around a lantern and in the floodlit park. Turn the light round on the coat to check that the bright shoulder changes with it.
- Run `node tools/browser/smoke.mjs lantern` to check the stone lantern from four sides through morning, dusk and night. Look for light leaking through the roof.
- Run `node tools/browser/smoke.mjs fence` to compare each bamboo panel at the two changes of detail. Count the uprights, look both ways across the slope and check both rails.
- Run `node tools/browser/smoke.mjs torii` to check the opening, the join between each post and the beam, the flags in a gust and the fall of light from the lanterns.
- Run `node tools/browser/smoke.mjs grove trees` to compare each pair of tree meshes at the change of distance. Watch the boughs move aside as a rider cuts between firs in a storm.
- Run `node tools/browser/smoke.mjs birds` to measure the difference between a bird and the snow behind it from 50 m to 12 m. Inspect the wings through the beat and glide from six other views.
- Run `node tools/browser/smoke.mjs horizon` to check the gullies and tree line, cloud drift and the handover from the sun to the moon. Keep the chase view next to each fixed camera.
- Run `node tools/browser/smoke.mjs sun` to break depth comparison the way it failed in simulator Safari. It compares 15 pairs of pictures. Check the sunny snow to the right of the rider and the long shadow to the left. The game tests one pixel on startup. It reads no pixels back during a ride.
- Run `node tools/browser/smoke.mjs linear` to compare snow drawn in layers with the same light in one layer. Check packed float, half float and the fallback with neither extension.
- Run `node tools/browser/smoke.mjs footprint` to follow the shadows of branches across the snow. Compare the picture and the change from frame to frame with a grid of sixteen samples per pixel. Check both ways of reading the shadow map.
- Run `node tools/browser/smoke.mjs shade` for the dark coat against trees and a ride out of shade. A grey card checks that the exposure holds.
- Run `node tools/browser/smoke.mjs grooves` to follow a thin cut, a deep rut and a bank across the edge of the fine snow. Compare both sides and the centre along each axis. Check that the mark fades at the end of the track. `tests/textures.test.ts` checks that the next strip still shows the mark.
- Run `node tools/browser/smoke.mjs lighting crystals` to check a patch of snow across changes of distance, angle, light and origin. Track each patch back into the last picture in motion, leaving out the rider’s moving shadow.
- Run `node tools/browser/smoke.mjs study` against `bun dev`. Give the folder it prints to `blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/browser/study.py -- FOLDER` with Blender 5.2. Compare the five WebGL pictures with the Cycles renders and `swatches.json`. The two share a lens, sun, pose, unlit paint and snow mesh. Cycles traces the light separately. It leaves out distant props, mist and snow in the air. Use `--compare` after the folder to read the saved EXRs again.
- `node tools/browser/smoke.mjs powder` measures how much of each 4 cm slice of the board shows between the boot and the tip. It follows both ends out of the powder at three sizes.
- `node tools/browser/smoke.mjs veil` draws thirty overlapping clouds between the camera and the rider, then moves them to the side. Check that the snow stays clear under the rider, that the fan shows beside the board and that the last wisps leave no tint.
- `tests/spray.test.ts` follows the first clumps through a change of edge. `node tools/browser/smoke.mjs wake` rides both edges on five seeds. It compares a glide, a slash and the switch to the next edge on pressed snow and powder. It checks the view of the rider and the line ahead with the spray on and off.
- `tests/snow.test.ts` plays a ride back as somebody else's. It fails if their track is not where the player's own was, if 36 riders take a particle from the player, or if a line cannot be followed two minutes later.
- `tests/jackets.test.ts` measures how far apart the 16 jackets are, also for people who are colour-blind.
- `tests/pages.test.ts` checks that the sitemap lists every page, and that the picture for links has the size its tags give and is small enough for WhatsApp.
- `tests/board.test.ts` runs the leaderboard on a real SQLite database. It fails if a made-up score, a used ticket, a changed recording or a rude name gets on, or if an honest run does not.
- `bun tools/parity.ts old.wasm new.wasm` runs the same inputs on two builds and reports the first difference on each ride. The default works with the first season. For two builds with the current controls also run `bun tools/parity.ts old.wasm new.wasm --current`. It brakes, grabs and rides both stances. It checks every measurement and event as well as the score.
- `bun tools/riders.ts` puts up to 36 riders on a resort, from poses of a real ride. `--lift 0` seats them on a lift and `--random` sends nonsense as poses. It only talks to a live server on your own machine.
- Run `tools/browser/production.mjs` on a fresh Playwright page against `bun run preview`. It checks the bundled ride, both resort maps, pause and resume, WebGL and when each Wasm file loads. It blocks all live sockets and requests outside the local preview. The [validation notes](docs/refactoring.md#final-checks) cover both browser builds and the simulator.
- `tools/browser/work.mjs` counts calls, triangles and uploads on a run and at both resorts. It checks the renderer against WebGL on every sampled frame, including an empty clearing and a view from above. `compute.mjs` compares WebGPU tree visibility with Blood, checks an indirect draw and tests snow in front of and behind the lens. `gpu.mjs` measures drawing throughput and skips software rendering. These use a local dev server. See the [refactoring queue](docs/refactoring.md) for results and settings.
- `tools/browser/` holds functions that take a Playwright `page`, for a build served on port 4173. `engine.mjs` checks the main run and both resorts in portrait, landscape and on a wide screen. Run it against the dev server. It draws a second rider from a local pose, boards a lift, and checks which modules load and what is left behind on leaving a resort. `together.mjs` needs the dev server and a local `cargo run` from `live/`. Two pages ride together on each resort, then one leaves. `play.mjs` sets the viewport to 390 by 844 and turns on touch in Chrome. `run.mjs` plays the game from the title to the end screen, both ways up. `board.mjs` puts a run on the leaderboard, lies about another and rides with the server out of reach. `about.mjs` reads the About page at five sizes and goes back and forth between it and the game. The others cover the gates game and the playtest builds: two thumbs on the glass at once, the crash and the retry, menus, a picture of every zone and new move, 20,000 frames in a row, GPU cost, and contact sheets of the rider in carves, powder, skids, grabs, flips and on a rail. Those sheets come from `studio.js`, which needs the dev server. So does `card.mjs`, which takes the picture for links, `src/assets/card.jpg`. Run it again when the rider, the mountain or the logo changes.

## Licence

Japow is free software under the [GNU Affero General Public License, version 3](LICENSE). You can use it, change it and share it. If you put a changed version online, its players must be able to get its source code.

The maps in `public/resorts` are not under that license. They are made from Japanese survey data, OpenStreetMap under the ODbL, and other sources that keep [their own terms](docs/resorts/rusutsu.md#sources-and-what-we-may-do-with-them).

Fonts are Mochiy Pop One and Zen Maru Gothic, under the SIL Open Font License in `src/fonts`.
