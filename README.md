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

At the title, press Enter to drop in. P opens Practice, A opens About, U opens Updates, T opens the top 10, D starts the daily mountain and R opens Real resorts. On the leaderboard, press 1 for Today, 2 for this season or 3 for earlier scores. In Real resorts, press 1 for Rusutsu or 2 for Grand Hirafu. Esc goes back. At a resort, press N to enter your name. Shortcuts wait while you type or choose an option. In Practice, O selects where to start, E opens board setup and U saves it. Pause with P or Esc. On a device that can vibrate, turn vibration on or off there with V. It starts off. M controls sound separately. R starts Practice over from pause. After a run, S shares it and D switches between the daily mountain and a new one.

Use Tab and Shift+Tab to reach every button, link and option. Enter follows a link or presses a button. Space presses a button too. Use the arrows to change a selection, including the two lists on the leaderboard. Esc closes a dialog and returns to the button that opened it.

Choose **Practice** on the title or open `/?practice` to [ride the same line again](docs/practice.md). Choose Full mountain, Side bank or Rail. Tap the board beside it to choose Twin or Powder, your lead foot and a duck or forward stance. You keep the setup on a retry. Try the bank to the right of the piste, then turn back through the gate. The middle stays open. For a 50-50, ride straight onto the rail. For a boardslide, start leaning once on the rail and let go halfway along. Tap to jump off early. The same mountain starts again after a fall or with Start over on pause. Your score stays off the leaderboard and your records stay as they were.

To see frame times, open `/?practice&dev` or pause Practice and choose **Dev mode**. G switches the counter on or off. Press T while paused or after a fall to see the report and C to copy it. Compare the average with the slowest 30 frames. The copy also separates deep snow. These are browser frame intervals. See [what the report measures](docs/practice.md#dev-mode).

The left thumb can keep steering through a jump. Tap with the right thumb or press Space to jump straight. Flick left or right for a 180, up or down for a flip. A flick includes the jump. In the air, steer after a straight jump to twist the board under the shoulders. It comes back in line to land. On a keyboard use J and L to spin, I and K to flip. Hold the right thumb or Shift to grab, then let go before landing. For a Japan grab, start a new touch in the air and swipe up on the right, or hold Shift and press Up. Keep holding until the front hand hooks the toe edge. Slide the left thumb up to press the nose, down to press the tail. The up and down keys do the same. Jump while you hold a nose press for a nollie or a tail press for an ollie. While pressing, slide sideways to butter. Let go as the board comes round. Half a turn puts you in switch. If the board skids, ease off the turn until the edge holds again. Then you can start another trick. Pause to see the controls.

Every ranked mountain is new, except the daily one. That is the same for everyone who shares the date, and keeps its own best.

A run that makes the top 10 asks for a nickname. "Today" ranks the daily mountain and starts empty each day. The season list ranks every scored mountain. Choose Season 1 for its final top 10 and pick a date for the daily standings. Your own best is there too if the browser still has it.

The rules and the reasons for them are in [docs/game-design.md](docs/game-design.md), the course in [docs/run-design.md](docs/run-design.md), the playtest builds in [docs/greybox.md](docs/greybox.md) and every decision in [docs/decisions.md](docs/decisions.md).

### The gates game

[japow.run/?old](https://japow.run/?old) still plays the game this one replaced. Torii gates come every two or three seconds with a fence on each side, and the result is the number you passed. A lap is 4.5 km through nine zones, with a fun park, a carving piste, a gully and a half-pipe. Tricks landed within 4 seconds of each other build a combo, and riding near the fox earns three birds. Use the same presses to butter and ride switch.

### Real mountains

`/rusutsu` is a real place: all three mountains of [Rusutsu](docs/resorts/rusutsu.md), with their fourteen chairlifts and four gondolas to take you back up. `/hirafu` is [Grand Hirafu](docs/resorts/hirafu.md) in Niseko, with seven chairlifts and two gondolas. Each opens on the resort from above. Click any place or name to ride from there, and press O to come back to it. The home page leads to both through `/resorts`. Pull the left thumb farther down or hold B to brake. There is no score, and falls get back up. Pick a lift name in the view from above to start at its queue. To reach a lift on the board, ride slowly into the queue at the bottom, facing the way the chairs leave. The rider frees the back boot, pushes to the line and looks back for a chair. For a gondola the rider steps off the board and carries it through the door. At the top the rider clears the ramp and stops to strap in. Steer or brake to join another queue.

The small map in the corner shows where you are, with north up. Tab changes its size and selects the map button. Press Space to keep going from 300 m across to 620 m, to the whole mountain, and then off. Tab again moves on to the next button. The mountain button or O stops the ride and shows the mountain from above, with the names of the pistes. The arrows turn it, + and - zoom, W, A, S and D move across it, and Esc goes back. Enter rides from the ring. To choose a name, press Tab for the first one or Shift+Tab for the last. Up and Down step through them. Home and End take you to the ends. Press Enter to ride, or Tab to reach the other controls.

To take a lift, choose its name on the map or ride slowly towards the green arrows at the base. Follow the blue marks. The rider frees the back boot to push to the chair. For a gondola the rider takes the board off and carries it. Hold the brake to wait in the queue. Let go to move up. Once a chair is on its way, the rider goes ahead to meet it. At the top, clear the ramp before turning back.

Enter skips the rest of a lift ride, M turns the sound on and off, and P pauses and lists the keys.

### Fox runs

Choose **Follow the fox** or press X to start beside the fox. The first two suggestions from the title show both resorts, one line in the trees and one in the open. Then take a few lines together on each mountain. Picking a line on a map keeps you at that resort. The fox starts on easier ground and favours lines you have tried least. **Drop in** still starts the ordinary ride.

Open [Rusutsu](http://localhost:4173/rusutsu?fox) or [Grand Hirafu](http://localhost:4173/hirafu?fox) and choose **Fox runs** or press L. Pick a line on the mountain or in the list. Use the arrows, Home and End, then Enter. Press R to change resorts. Esc goes back. All 17 lines at Rusutsu and 15 at Grand Hirafu are open from the start. Each has two ways down. Isola Woods has four. Follow the orange paw prints and cross the checkered line before the lift. The time does not matter.

On 11 lines at Rusutsu and 9 at Grand Hirafu, the fox spends 20 to 30% of the distance in the trees. The tree beside a name shows the percentage for the turns drawn on the map. Try [Bambi](http://localhost:4173/rusutsu?fox=go#line=bambi) or [King](http://localhost:4173/hirafu?fox=go#line=king) first. Both have room for wide turns. On [Birch Hollow](http://localhost:4173/rusutsu?fox=go#line=woods) the trees come closer.

The fox waits if you get behind. Aim for the prints halfway to the fox. Follow the bends to carry speed across flatter snow. The board starts to glide faster after four seconds of steady riding. It eases off before powder. Braking or falling gives you time to settle before the extra glide returns.

Each new metre along the line is worth a point. Stay within 2 m of the prints for three more. The paw turns gold there and clean carves and landed tricks score double. A 180 lands for 50 points on the prints. The extra points taper off over the next 3 m. Ride at least 6 m farther before the next move can score. A fall, a second pass over the same ground or riding more than 12 m away earns nothing.

Carve the same bend as the fox for 50 extra points. Hold your edge on the prints for at least a quarter second and come out of the turn within 3 m. Change edges within 4.5 seconds and follow the next bend for 75 extra, then 100 for each one after that. The gold paw doubles these points too. A clean first carve on the prints pays 150 points before birds.

Stay within 75 cm of the centre for three seconds. The ring around the paw fills as you ride. When it turns green a bell sounds and you get two extra points for every metre since the ring started filling. The bonus keeps going while you hold the centre. Slow below 4 m/s, double back, fall or leave the centre and the ring empties. **Tracks** includes this bonus. The scorecard lists **Centre** separately.

Pause and choose **Tricks & scoring** or press C for the controls and points. **Back** or Esc returns to pause.

Each ride has five rolls for tricks. Each way down has at least four sets of five. A fresh draw changes the jumps. **Start over** keeps them and **Ride with ghost** brings back the five from your best ride. The fox shows one in the air. Come off the brake early. Let go of the turn just before the two gold arrows, then flick left or right with your right thumb as the board reaches them. On the keyboard, press J or L. Staying on the snow works too.

At the arrows a short flick gives you a 180. Hold the end of the flick through takeoff for a 360. Flick up for a backflip or down for a front flip. A clear diagonal gives you a flip and a 180 together. On the keyboard hold Shift with J or L for a 360, or press I or K together with J or L to add a flip to a 180. Keep your thumb or Shift down to grab. Let go when you see the name of the grab, before landing. The glove has to hold the edge for more than 0.18 seconds.

Land two moves together for ×1.5 or all three for ×2. Land a different trick in the next eight seconds to add another half per move, up to ×3. The bar under the small map shows how long you have. Presses and butters count. A clean carve that earns points refills the bar. The fox calls when the rate goes up. Repeating the same trick starts a new chain. A crooked landing, a grab held into the snow or a fall breaks it.

At ten places, take one bird on the line or two off to the side. Pass within 1.25 m at riding speed. Aim between the two birds to take both. Each bird adds 2% to the points that come next. Three linked clean carves bring one more bird, even in powder. A fall costs 15% of your current score, rounded up, or 500 points if that is more. Your score cannot drop below zero. The charge goes against the section where you fell. A fall also breaks the chain and sends half your flock ahead, rounded up. You can pick those birds up again. Take a lift or go 250 m from the line and the free ride carries on without a score.

**Next line** or Enter starts the suggested line. Use **Ride again** or R to repeat the turns, jumps and birds. **Start over** on pause keeps them too. **Ride with ghost** or G uses the turns and jumps from your best ride. When the jumps match your best ride, press G on pause to hide or show the ghost. Choose **Scorecard** or C to compare sections with your previous best on the same path. **Choose a line** or L returns to the list. **Look around** or O opens the free ride map.

The list remembers which lines you have tried and finished. Earn a mark for a ride with no falls, 80% on the prints or a ×3 trick chain. Personal bests and marks stay in this browser. Ghosts use IndexedDB. If storage is blocked, the best lasts until you close the page. A fox run is a solo ride even with `?live`. On a phone on the same network, run `bun dev --host` and use the network address it prints.

Choose **Daily fox run** or press Y on the title. Everyone riding on the same local date has the same line, snow, five jumps and birds. The fox changes resorts each day. The best for this challenge is separate from other fox runs. Use T at the finish to see the top ten. If your ride places, press N to enter a nickname. On the title press T then 4. **Ride again** keeps the challenge. **Next line** returns to ordinary fox runs.

Only the Daily fox run sends a recording when you finish. The server chooses the course from the date and checks a placing ride against that survey. A finish must use the last step and match your score. The daily mountain, the season and earlier seasons keep their own scores. Apply migration 0002 before serving this build. The new column marks earlier scores as mountain runs.

### Ride with friends

Choose **Ride with friends** on the title or [Updates](http://localhost:4173/updates#ride-with-friends), or press W on either page. Pick one of the 32 lines and create a group. Share the link with up to five friends. Anyone with the link can join. A name is optional. No account is needed.

Everyone presses **Ready** after their mountain loads. With at least two ready and nobody still waiting, the host presses **Start together**. Use Enter for these buttons, L to pick a line, N to type a name, S to share on a phone and C to copy the link. Picking a different line clears the ready marks.

Each rider starts 600 ms behind the one ahead. You follow the same turns and jumps, with your own fox and birds. Your friends cannot knock you over. The two helmets show your place by points. Only finishers place on the final scorecard. You have a minute after the first rider finishes and eight minutes in all. Pausing stops only your board. **End my run** brings you to the group's scores. The host can leave and the others keep riding.

Choose **Ride again** or R to vote for the same ride, **New line** or N for a different one. The first vote gives everyone 15 seconds. A tie means a new line. Anyone who arrives during a run can see the scores and join the next one.

The live server keeps the group in memory and holds a place for 30 seconds if a connection drops. The last rider leaving closes the group. These scores come from each page, with no check for a public ranking. No group run changes a personal best, ghost, season score or other leaderboard.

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
bun test --parallel   # ride the module without a browser
bun run verify        # all four, with the longest rides first
bun run test:all      # both Blood packages, the Rust server and verify

bun run preview       # the production build on http://localhost:4173
bun run deploy        # build, then put it on japow.run by hand
```

Aim to finish `bun run test:all` in under 90 seconds on a development Mac with the dependencies built. It needs both published maps, the Blood tools below and Rust 1.95 or later. It runs the local server tests while Blood checks, tests and rebuilds both modules. Then the rides have the machine to themselves. The first build of the Rust dependencies can take longer. Browser and phone checks run separately.

`tools/test-times.json` gives Bun a duration in milliseconds for each file. It only sets the order. Every test runs again, including the native Blood tests in `test:all`. After adding or moving long rides, use `bun run verify --update-timings` to measure the files again.

The site is one Cloudflare Worker, set up in `cloudflare.config.ts`. The page is the same for everyone, so the build prerenders it and Cloudflare serves it as a file. To deploy by hand, sign in once with `bunx cf auth login` and copy `.env.example` to `.env`. It takes the ID of your Cloudflare account and of your D1 database, which are not in the code.

The Worker also needs the secret of a [Turnstile](https://developers.cloudflare.com/turnstile/) widget, as `TURNSTILE_SECRET`. A deploy without it fails. For a site of your own, make an invisible widget for your domain and put its site key and the domain in `src/engine/turnstile.ts`. On your own machine nothing is needed. The build warns that the secret is missing, and the page and the server use Turnstile's keys for tests.

Cloudflare Builds deploys every push to `main`, in about a minute. It only runs `npx cf build` and `npx cf deploy --prebuilt`, without the types, the lint or the tests, so run `bun run verify` before you push. Those two commands are kept in the Cloudflare dashboard, under the Worker's Settings, Builds. The two variables of `.env.example` are there too.

[release-please](https://github.com/googleapis/release-please) keeps a pull request open with the next version and its changelog, made from commit subjects like `feat: add East Mountain`. Merging it makes the tag and the GitHub release. The site does not wait for a release. Every push to `main` is online at once.

Both compiled modules are in the repository. You can play and run `bun run verify` as they are. Rebuilding the modules or running `bun run test:all` takes Blood 0.0.25, and LLVM and LLD with the wasm32 target (`brew install llvm lld`).

```sh
bun run wasm          # check, test, build japow.wasm and resort.wasm, and write layout.gen.ts
bun run wasm fast     # skip the Blood tests
```

## The leaderboard

The page records the time step, steering and buttons of every frame, and the server rides the recording again on the same module to find the score. It never uses the score that the page sends. The rules are in [the design](docs/superpowers/specs/2026-12-26-leaderboard-design.md).

- Names and scores are in the D1 database `japow`. Recordings are in the R2 bucket `japow-runs`, about 3 to 6 KB for each minute, next to every module they were ridden on.
- `bun run board` counts the games played on japow.run, and lists the entries with the server's marks. `slow` means that far more time passed than the run lasted, and `jitter` that the steering turned back faster than a thumb does. Honest players can earn both.
- `bun run board hide <id>` takes an entry off, and `show` puts it back.
- Apply new files in `migrations/` with `bun run db:live` before pushing the code that needs them.

### Starting a season

When a change to the ride or points makes old scores unfair, raise `SEASON` in `src/engine/board.ts` by one in the same release. The new ride already uses Season 2. A patch with the same rules keeps its number.

The switch happens when the new Worker goes live. There is no migration or reset to run. The server ranks new runs within that season and stops taking names for earlier seasons. Past daily and season lists read the original scores. Hiding an entry still takes it off both lists. The browser keeps each season's bests separately. Season 1 uses the original `japow-records` key.

### Writing an update

Open [Updates](https://japow.run/updates) beside About on the title or press U. Press T there to see the last season’s scores.

Add a short entry at the top of `UPDATES` in `src/updates.ts`. Give it a unique `id`, a publication `day` as YYYY-MM-DD, a `title` and the `text` players will read. Keep the ID so links like [Season 2](https://japow.run/updates#season-2) keep working. You can add a picture and a list of changes. Set `season` only on the entry that opens a season. That is where the button for earlier scores goes.

This page is for players. Release Please writes `CHANGELOG.md` from the commits.

## The stats

Practice counts starts, falls and frame rates when visits are on. It counts opening and saving the board setup. The choices, scores, distance, moves and Dev mode reports stay on the device. The leaderboard only counts which tab was opened. The date picked in an earlier season stays out of the stats.

The pages count what happens on them: a page opened, a run started, ended or quit, a button pressed, the frame rate of each run, and what went wrong. The last two come with the browser, its version and the kind of device. The Worker checks each event and writes it to the dataset `japow` in Cloudflare's [Analytics Engine](https://developers.cloudflare.com/analytics/analytics-engine/), which deletes it after three months.

- `bun run stats` prints the last 7 days from japow.run, and `bun run stats 30` the last 30. It shows how many visits get as far as a second run, new and returning players, pages opened, each mode, buttons, and the frame rates and failures of each browser and device.
- A random ID in the browser joins the visits of one player. A new one takes its place after a year. The switch on the About page deletes it and stops the counting.
- `RULES` in `src/engine/mode.ts` says what each mode counts. The old game and the `?edge` builds send no stats. Fox runs, solo or with friends, count starts and finishes without the line, position, score, distance or invitation.
- Presses count buttons and links, including shortcuts that click them. The keys used while riding stay out of the stats.
- D1 has the exact number of finished main runs, for `bun run board`. The stats miss the players who turned them off and the pages that lost their connection.
- Nothing is written on your own machine. The local Analytics Engine throws it away.

## What strangers can do

Everything the page can ask of the server, anybody can. `src/server/entry.ts` refuses a request that is larger than the longest recording. TanStack Start then refuses one that another website sent. It does that by itself only while there is no `src/start.ts`. The limits in `cloudflare.config.ts` count by address, or by the home network with IPv6. Cloudflare counts roughly and in each of its places apart, so they slow a flood down and do not stop one. The leaderboard rides every run again.

A run is only kept from a page with a pass. Once the title is on the screen, the page runs an invisible Cloudflare Turnstile check and swaps the answer for a pass that the server has signed. It is good for a day, and the limits count by pass as well as by address. The game does not wait for the check. A browser that fails it, or blocks Turnstile, can play but is not ranked. It stops programs that only send requests. A script that drives a real browser can still get a pass. Stats without a pass are kept apart, and `bun run stats` only says how many there were. Everybody without a pass shares the limit of one player there.

One rule is not in this repository. In the Cloudflare dashboard, under the domain's Security rules, a rate limiting rule blocks an address for 10 seconds after 30 calls to `/_serverFn/` in 10 seconds. That happens before the Worker runs. The live server is not behind any of this and has limits of its own.

## Where things are

The [engine review](docs/engine-review.md) covers the ride, drawing and the [Blood packages](docs/blood-packages.md). The [refactoring queue](docs/refactoring.md) lists what to try next and how to measure it with `tools/browser/work.mjs`.

- `game/` is the game, in Blood. `ride.blood` has the physics, `chunks.blood` the course, `world.blood` the zones and time of day, `ground.blood` the terrain, `tiles.blood` the triangles of the strips and the patch of snow, `trail.blood` the tracks, `others.blood` the tracks and the spray of other riders, `flora.blood` and `body.blood` the models, `sound.blood` the instruments and the valley reverb, and `frame.blood` the buffers for each picture. `controls.blood` reads gestures and keys, records the moves, converts the bytes for compression and measures the recording. `session.blood` picks the daily mountain, decides when a run ends, compares scores, controls the readout and chooses the next lesson. `timing.blood` sets the step, slow motion, vibration and picture detail. `picture.blood` orders the models, checks when the patch needs another upload, aims the rider's shadow and moves the falling snow. `mix.blood` sets the sound levels and schedules the voices.
- `resort/src/` is the part of the Blood engine that only real mountains need. `view.blood` checks what the camera can see. `trees.blood` picks the trees for the ride and for the picture. `ground.blood` picks the squares of ground to draw. `country.blood` makes the distant ground, the roads and the textures for the snow. Four bands of distance let it skip whole stretches of ground beyond the sides of the picture. For the view from above, it also reads the ridges, light, forest and shoreline on the original grid. The view uses one extra 256 by 256 texture. `mesh.blood` makes triangles for buildings, towers and chairs from the model descriptions in `houses.ts`, `lift.ts`, `carrier.ts` and `cabin.ts`. The buildings at each end come from `station.ts` and `canopy.ts`. Close to the queue, `platform.ts` adds the glass, handrails and lamps. `station.blood` levels the snow at both ends of a lift and fits the cable to the platforms and towers. `game/lift.blood` places the rider and the chairs on the same cable. `resort/src/lift.blood` fits the wheels above or below the rope. It chooses which chairs, hoods and wheels to draw. `tower.ts` builds the steelwork around the same axles. `game/station.blood` keeps the rider and board clear of the padding. `pose.blood` turns the 80 bytes of a pose into bones and back. `sending.blood` chooses when to send a pose or a chair. `people.blood` plays back the other riders and seats them on lifts. `crowd.blood` chooses their models and shadows. `model.blood` makes the small models. `snow.blood` remembers two minutes of tracks and picks the pieces to cut. `overview.blood` fits the map to the screen and follows a tap down to the snow. `survey.blood` reads the snow, finds a clear place to drop, casts tree shadows and draws contours. `src/engine/survey.ts` gives the page views of the same map. `scenery.ts` passes draw lists to WebGL.
- `src/engine/` runs it in the browser. `module.ts` loads it and names its buffers, `render.ts` draws with the GLSL in `shaders/`, `shaders.ts` selects the variants, `game.ts` connects the animation clock and the screens to the ride, `mode.ts` reads the address, `run-hud.ts` and `coach.ts` are the readout and its lessons, `records.ts` keeps the best scores on the phone, and the rest is input and sound. On a resort `together.ts` runs riding together: `live.ts` is the connection, `wire.ts` reads and writes messages, `pose.ts` and `others.ts` pass them to Blood, `crowd.ts` draws them, `tags.ts` puts names over them, and `snow.ts` their tracks and spray. `hud.ts` is the readout of the gates game. `tools/layout.ts` reads buffer sizes and offsets from Blood and writes `src/engine/layout.gen.ts`.
- `src/server/` is the leaderboard's side of things. `functions.ts` is what the page can ask, `board.ts` has the rules, `tickets.ts` signs the tickets, `pass.ts` asks Turnstile and signs the passes, `guard.ts` turns away what is too big and `cloudflare.server.ts` connects them to Cloudflare. On the page, `online.ts` talks to it, `pass.ts` gets the pass, `turnstile.ts` loads Turnstile and `recording.ts` compresses the moves that Blood recorded. For the stats, `src/engine/stats.ts` lists the events, `src/engine/counter.ts` counts them on the page, `src/engine/browser.ts` recognises the browser and `src/server/stats.ts` checks and writes them.
- `src/components/` has the screens. React draws those, and the readouts in `engine/` write the numbers that change every frame straight to the page.
- `src/routes/` holds the game, resorts, [About](https://japow.run/about) and [Updates](https://japow.run/updates) with their page titles and descriptions. `src/styles.css` has the Tailwind theme.
- `src/site.ts` has the words and the picture that a link to Japow shows in chats and on social sites. `public/sitemap.xml` lists the pages for search engines, so a new page has to be added there.

`game/way.blood` moves the fox and counts the birds. `game/leap.blood` sends the fox over the five rolls. `game/fox_score.blood` keeps the score. `game/paws.blood` lays the tracks and the finish on the snow. `src/engine/fox-book.ts` chooses the line. The title uses only the names and figures in `src/engine/fox-index.ts`. On the mountain `src/engine/fox-run.ts` loads the turns and perches from `fox-rusutsu.ts` and `isola.ts` or from `fox-hirafu.ts`.

The optional `glade` on a path marks two point indices and the room in metres on either side. `tools/resort/glades.ts` leaves gaps only in the trees added between measured crowns. After moving a glade or its turns, bake that resort again before checking the rides.

For a change to the turns, the surveys or the way the board rides, run `bun tools/fox-check.ts` on its own. It rides all 66 paths with each set of five jumps. It checks steering, late thumbs, both choices at every group of birds and two landing speeds. A rider who follows the fox or its prints without braking should stay above 30 km/h after the first six seconds. Following the prints should average at least 45 km/h between the opening 60 m and closing 30 m. At least four bends should pay, including a link. Following the prints should earn more carve points and a higher score than chasing the fox across the draws. Pass one or more path IDs to check a smaller set, as in `bun tools/fox-check.ts bambi bambi-2`.

To try a private group on `bun dev`, run `cargo run --bin japow-live` in `live/` and open `http://localhost:4173/friends`. The development Worker forwards that one socket to port 9410. Use the same origin for each page. The server checks the page origin, so include any additional development origin in `LIVE_ORIGINS`. With Playwright and local Chrome, `node tools/browser/smoke.mjs friends` runs six separate profiles, checks a seventh, simulates a reconnect and rides on both mountains. It checks that six riders can start and vote without scrolling on a 320 by 568 screen, and that presses near the top of a button work. A production build uses the public host for the live server and needs its new version first.

On `bun dev` a free ride is ridden alone, so that nobody shows up on the real mountains by accident. Add `?live` to the address to join the real server, or `?live=ws://localhost:9410` for one of your own. [live/README.md](live/README.md) says how to run it.

If a phone cannot hold 60 frames a second, Blood lowers the resolution and detail, then draws fewer distant trees. The steps are in `QUALITY` in `game/timing.blood`. A single slow frame does not change the picture. Several seconds of steady riding can bring detail back.

## Tests

The [realism plan](docs/realism-plan.md) gives the order of work and the checks for movement, models, lighting and phone performance. With Playwright and local Chrome, `node tools/browser/smoke.mjs pose engine` runs the first browser checks against `bun dev`. Each run keeps its pictures and results in a new folder under `tools/shots/`.

Save an old build with `git show 6ca4f45:src/engine/japow.wasm > /tmp/original.wasm`. After `mkdir -p tools/shots`, run `bun tools/browser/turns.ts /tmp/original.wasm` and `bun tools/browser/lines.ts /tmp/original.wasm`. The first checks 54 turns. The second saves the rounded inputs and both poses through a jump, rail, skid, fall and the length of the mountain. With the dev server running, `node tools/browser/smoke.mjs look outfit` measures the visible rider in 18 views of the recorded turns. It also checks all 16 jackets by day and night, with fifteen close views of the kit. It reads both sides of the goggle strap against the lettering on the page. `bun test tests/clothing.test.ts` checks the width of the jacket, sleeves and trousers and the space between the gloves and knees in a turn. `bun test tests/grip.test.ts` checks that the thumb and fingers hold the board between them. `bun test tests/binding.test.ts` checks that the footbeds stay against the deck as it bends and the edges meet on every model. After recording the lines, `bun tools/browser/fit.ts` measures joint gaps, stretch at the seams, how far the cloth moves when detail changes and the error in a live pose on all four models. `node tools/browser/smoke.mjs crowd` checks 36 riders going through both changes in model on each resort. `JAPOW_BASE=6ca4f45 python3 tools/browser/rehearse.py` runs the local checks in a private copy. It lists each browser check, records the time spent on each job and compares the stored scores with a replay on the local judge. See [the setup and optional checks](docs/realism-plan.md#how-to-verify-each-build).

Use `bun tools/browser/joints.ts` after `lines.ts` for current Practice moves. To review a change with the sides hidden, use Chrome, Playwright, Node with TypeScript support and FFmpeg with libx264. Allow a few GB outside the checkout for the pictures.

1. `node tools/browser/review.mjs capture OUTPUT` takes the recordings from `tools/shots` and makes a new directory. It compares with `6ca4f45` for the first season and `311fef7` for the current grabs and rails. For a smaller run, pass the recordings folder, both revisions and scene names after `OUTPUT`. Try `tools/shots 6ca4f45 311fef7 long matched indy rail-pop`.
2. View only `first/`. For each clip in `observations.json` set `prefer` to `left`, `right`, `same` or `neither`. Write what you saw in `observed`, put at least one named frame in `moments` such as `{"release":42}` and list any concerns. Count from frame zero.
3. `node tools/browser/review.mjs swap OUTPUT` saves those choices, swaps the sides and changes the order. Review `second/` the same way. `node tools/browser/review.mjs reveal OUTPUT` checks the identical pair before writing `result.json`. Inspect any reversal or concern with the input, camera, contact and joint positions under `.trace/`.

For the grabs and rails, each frame must match the recorded position, velocity and events. During a fall the board turns with the boots. The `fall` entry in `result.json` gives the largest distance between the two board centres in metres, the frame in the clip and the move in the recording. Both counts start at zero. A fixed camera comparison still requires the board centres to agree within one millimetre.

Long rides can use `PRACTICE`, where fences let the rider through and a fall ends with the rider back on their feet. Tests of the score use the rules of the run.

- `blood test` covers the terrain, course, tracks, models and sounds. Run it in `resort/` for the trees, ground and camera of a real mountain. `bun run wasm` runs both and gives the native terrain test 16 MiB of stack where the default is smaller.
- `tests/timber.test.ts` follows the grain along and across a board. It checks the slope on both sides of each join.
- `tests/crust.test.ts` measures the step in height at each join in the snow. It compares the ripples along the wind and across it. The slope used for light at each point must agree with the heights on both sides, even across a join.
- `tests/textures.test.ts` rebuilds both snow textures from the uploads during a ride, including turns, jumps and new starts.
- `tests/mesh.test.ts` checks the three densities of the strips and the edges of the patch under the board.
- `tests/layout.test.ts` checks that the page has the current buffer sizes and offsets. `tests/resort.test.ts` also checks the lists that pass between Blood and WebGL.
- `tests/soak.test.ts` rides with nine kinds of player for 12 simulated minutes each. It fails on traps, NaNs, a rider who stops making progress, a flock count that does not match the birds in the air, a park player who never slides a rail, or a carver who cannot link four carves.
- `tests/tumble.test.ts` follows the knees and sleeves through a wash or a failed flip, then checks the rider getting up in Practice and coming to rest after a scored run.
- `tests/impact.test.ts` finds the first part of the rider or board to touch snow after a missed flip. It checks the spray, the mark, snow on the lens and the vibration. `smoke.mjs feel` also checks the two sounds in the browser.
- `tests/carving.test.ts` checks the knees and chest as the board passes under the rider in a [linked turn](docs/riding-reference.md#what-to-look-for-in-the-linked-turns). It checks how far the legs reach on each edge. It measures the bend above each boot and how fast the knees and neck move through short and long turns at 60 and 120 Hz, with either foot first and in switch. It follows both elbows and wrists from the reach toward the snow until the release. It checks a shallow traverse, a saved skid and where the board lands in two recorded falls.
- `node tools/browser/smoke.mjs carving` checks 192 pictures of those turns from beside the board and from the chase camera. It saves the position of each knee, ankle, shoulder, elbow and wrist in the picture. The view across the board stays fixed to the slope for comparisons.
- On a Mac with Xcode, run `bash tools/browser/ios/run.sh /path/to/isolated-copy` against `bun dev` in that copy. Safari on a fresh iPhone simulator checks 55 views. It measures the light on open snow, the knees on each edge change and the height of both gloves. It follows the queue, seat and exit on both hills. It uses two touches at once, rotates the phone, goes Home and returns. See [the full rehearsal](docs/realism-plan.md#how-to-verify-each-build).
- `tests/sleeves.test.ts` cuts a loop through the jacket at each elbow. Its area must stay within 1% of the resting sleeve through deep turns with either foot first and either stance. `node tools/browser/smoke.mjs sleeves` checks the same points against both the rider and the shadow in twelve close views. Use `tools/browser/skin.ts` for the close rider. The smaller riders keep the plain weighted joints.
- `tests/contact.test.ts` measures the gap between each part of the rider and the drawn snow through hard carves: from the start, right after a flip, and riding switch. It fails if the board, hand, hips or chest is not where it should be, or if the rider leaves the pressed snow for over 2% of the time.
- `node tools/browser/smoke.mjs updates` checks five sizes, keyboard navigation, the offline retry and when the page loads the scores and the game. It opens Ride with friends by key and touch without creating a group.
- `node tools/browser/smoke.mjs shortcuts` tries the shortcut on each screen. It checks that names, dialogs, held keys and browser shortcuts do not start a ride.
- `node tools/browser/smoke.mjs keys` plays by keyboard alone. Check focus, the leaderboard, full screen, board setup, the two real mountains, a lift, both kinds of run, the question after a fall and all older modes. It checks Share with a private copy of the clipboard. The local production check `board` saves a nickname using the keyboard.
- `node tools/browser/smoke.mjs welcome` checks the moving rider behind the title, the three practice openings, touch targets and button positions in 448 views.
- `node tools/browser/smoke.mjs practice` goes from the title through a pause, a retry, a fall and another retry. It checks the mountain, the records, the network and the way back in 31 views.
- `node tools/browser/smoke.mjs setup` changes the board setup by touch and keyboard. It checks all eight setups against the ride and the drawn board, plus Cancel, Escape, pause and retry.
- `tests/moves.test.ts` checks when the rider can jump, spin, flip or start a press. `node tools/browser/smoke.mjs moves` tries taps, flicks, Space and a spin key on both edges. Each test then lets the board come flat and jumps again.
- `tests/thumb.test.ts` passes the thumb paths and keys through Blood. `bun tools/browser/gestures.ts [seed] [folder]` varies the sampling rate, drift and timing. `node tools/browser/smoke.mjs hands` rides the same moves with two fingers and a keyboard. `node tools/browser/smoke.mjs thumbs` drags from the middle of the left ring through two carves at 17 sizes. It measures the gap from both controls to the visible rider and checks the pull to a stop.
- `tests/resort-butter.test.ts` lets go partway through a nose or tail butter on a fox run and a free ride. It checks that the edge stops chattering and the next 180 lands. It also holds through a skid and checks a long carve.
- `tests/flat.test.ts` switches the load from one foot to the other. `tests/contact.test.ts` compares both bent halves of the board with the snow. `joints.ts` saves the nose, tail, transfer and a short touch for `smoke.mjs stance`. For an ollie or nollie compare the jump with the takeoff and landing in `tools/shots/joints/*-board.csv`. The same tests follow a nollie through a butter into two linked switch carves. They also stop short, turn too far, save a skid and hold through one.
- `tests/bank.test.ts` rides the bank high and low, passes it by and misses the return at six input rates. It measures the rebound when the board hits bamboo. Run `bun tools/browser/joints.ts` then `node tools/browser/smoke.mjs stance` for the marked frames and the gate.
- `tests/side-bank.test.ts` checks two continuous banks on the baked survey grids, with nearby trees and real clearance. `node tools/browser/smoke.mjs banks` saves 30 views and the inputs for each crossing.
- `tests/lineup.test.ts` checks the same keys against the board, pressure, brakes and rotation in all modes, the daily mountain and both real resorts.
- `tests/display.test.ts` feeds the display clock missed frames, a steady 30 Hz, a long stall and a recovery. Run `node tools/browser/smoke.mjs detail` to check the picture on the frame that changes size.
- `node tools/browser/smoke.mjs latency` sends 72 alternating turns in desktop Chrome. It follows touch moves and arrow keys from the event timestamp to delivery, the Blood step, draw submission and the next animation callback. Check `latency.json` for the clock readings in milliseconds and the change in board pose. These timings include the browser queue. They cannot measure the wait from a finger touching the glass to a picture appearing on it.
- After `lines.ts`, run `node tools/browser/meter.mjs OUTPUT` alone with hardware graphics. It makes a new directory and compares `6ca4f45` with this checkout in Chrome. Each of three rounds opens fresh browsers in alternating order. Test nine scenes on a run and four on each resort, in both phone orientations and on a wide screen. The 36 nearby riders and their names are made up locally.
- `node tools/browser/timings.mjs OUTPUT` writes `summary.json`. Check the moving frames for gaps between browser calls, update time and draw submission. A separate replay freezes one picture, omits each shader in turn and waits for a pixel. Compare that change with the spread across complete draws. Leave out the cost of the final display pass. Skipping it can let the pixel read return before the rest of the picture is ready. A negative saving can be noise. The GPU timer is blank if a reading is missing or longer than the wait. None of these times measure pictures reaching a phone screen.
- Open `/tools/browser/phone/first.html` on a private dev server to compare the first draw with a repeat. Practice throws snow and misses a flip. Rusutsu and Hirafu each take the camera up to a covered chair. The page measures from navigation to the first submission, then shows the cost of each update and draw and the gaps between callbacks. It runs the renderer alone at a fixed level. It cannot say when the display showed a frame. Repeat from a cold start on a phone in both positions before deciding to prepare a shader early. `node tools/browser/smoke.mjs first` checks all three paths at three sizes and saves `first.json` in the smoke folder.
- To offer a repeatable phone check, use a private preview copy. Run `mkdir public/turns`, `cp tools/browser/phone/index.html tools/browser/phone/screen.css public/turns/` and `bun build --minify-whitespace tools/browser/phone/ride.ts --outfile public/turns/ride.js` there. Run `bun fmt` and `bun run verify` on this copy too. Open `/turns/` in the same browser as the game. Start a 64-second ride and keep the tab open. Repeat in each orientation. Copy the report to keep it. The page measures browser callbacks in a full-size Practice frame. It can stop with Escape, the Stop button, a tab change or a resize. It sends no results.
- `tests/paused.test.ts` turns a phone during a paused jump. It checks the projection and the exact next frames on a run and in practice. A direct `game.frame` with zero time redraws an existing frame. The recorder always supplies a positive time.
- `bun tools/browser/waves.ts /tmp/original.wasm` compares the whole readout and events at every ranked step, then scores the same recording on both builds. It checks every pair of chunks through twelve waves, both practice openings and all six orders of the old gates game. See [the long rides](docs/practice.md#long-rides).
- `tests/motion.test.ts` checks the optional [force readout](docs/practice.md) and keeps local practice recordings off the leaderboard. After `lines.ts`, run `bun tools/browser/forces.ts` for two sets of traces in `tools/shots/lines/`. Each uses the recorded inputs. The first uses the original rules of the line, the second adds `TRAINING`. A blank radius means a straight path. Heights at the nose and tail are taken before the ends bend.
- `tests/dynamics.test.ts` checks loading, energy, a save and the two ways out of a skid. `tests/flight.test.ts` checks the last loaded step and angular momentum at five frame rates. `tests/balance.test.ts` reconstructs the centre of mass from the matrices that draw the rider. Run `bun tools/browser/joints.ts` for recordings and joint traces, then `node tools/browser/smoke.mjs stance` to see them in the game.
- `tests/shape.test.ts` compares the leading end of each setup with the drawn snow. `bun tools/browser/boards.ts` writes matched powder lines and the outcomes at six input rates to `tools/shots/boards/`.
- `tests/stance.test.ts` compares binding angles, hips, knees, edge clearance and the path in practice. `tests/binding.test.ts` checks the pads on a bent board and the position of their shade on the top sheet. Run `bun tools/browser/joints.ts` first. `node tools/browser/smoke.mjs bindings` checks the vertices sent to WebGL and takes the same pictures from the chase view and up close.
- Run `bun tools/browser/air-view.ts` to record 60 approaches and measure the space around each grab and its landing at three sizes. Use `bun tools/browser/air-view.ts tools/shots tools/shots/air-lines.json` to check a second build on those same moves. After `joints.ts`, run `node tools/browser/smoke.mjs grasp` to count the pixels of the grabbing glove in play and in a close replay.
- Run `bun tools/browser/chase.ts` after `lines.ts` and `joints.ts`. It checks camera acceleration, turn rate, roll, bird flight and framing through the whole run at five sizes. `node tools/browser/smoke.mjs sight` counts how many pixels of the steel and its approach marks are visible over the rider's shoulder.
- Run `bun tools/browser/gaps.ts` after `waves.ts`. Check the view of both lines at 42 m, the way past posts and trunks, and the camera through falls. `node tools/browser/smoke.mjs approach` checks the same recordings with snow, birds, trees and gates in the picture. It follows one bird across the line frame by frame.
- `game/chunks_tests.blood` counts the pairs of chunks before the great gate on all 997 ordinary layouts. `bun test tests/choices.test.ts` rides eleven starts under ranked rules to meet all 55 pairs in five waves. It rides seeds 46 and 986 twice, once on the safe line and once going for birds.
- `node tools/browser/smoke.mjs choices` rides the safe line to all 30 pairs of twin gates on those starts. At 42 m both openings must clear the snow and show through the foreground. The rider then aims for the narrow opening immediately or after 15, 30, 45 or 60 frames. Look in `choices/report.json` in the smoke folder for the first clear view, the recordings and the result of each turn. The local judge checks every attempt.
- After `joints.ts`, run `node tools/browser/smoke.mjs clear` to check the score, speed, trick, captions and edge warning against the rider. It saves 230 views with touch or keyboard controls, including two with room for a phone's camera.
- `tests/rail.test.ts` checks contact with the steel, slide distance, turning both ways, jumping off and landing. Hold the turn off the end and check the first mark on the snow. `tests/deck.ts` measures the underside of the actual board. `node tools/browser/smoke.mjs steel` checks both the pipe and the box on a bend, then a slide, a brush and a fall from the top of the full practice mountain. `node tools/browser/smoke.mjs rails` checks the same line from the title. Ride straight, drag across, jump off and hold through a fall.
- `tests/stops.test.ts` checks the edge under both feet. `tests/stop-entry.test.ts` follows a press and a butter into a stop. `tests/stop-controls.test.ts` compares a key with a long pull and replays the score.
- `bun tools/browser/stopping.ts` measures 92 stops on hard snow, in powder and on both mountains. `node tools/browser/smoke.mjs stops` checks both edges with the game camera and from the side.
- `tests/hill-force.test.ts` stops on surveyed slopes on both mountains, stays still for ten seconds and rides away. `node tools/browser/smoke.mjs brake` checks both the ordinary brake and the practice solver in twelve views.
- `tests/physics.test.ts` measures how the rider moves and works back to the forces: turning against lean, gravity, flight path, energy, landings, spins, flips and leg travel.
- `tests/gates.test.ts` plays 40 whole runs with each of seven kinds of player. It fails if a rider who holds the line cannot pass 50 gates in half of them, which would make the course unfair, or if a beginner gets past 10.
- `tests/fall.test.ts` crashes on purpose 98 times, at every speed and on both edges. It fails if the falling body comes apart, sinks through the mountain, leaves the picture, or will not lie still.
- `tests/smooth.test.ts` rides wildly for eight minutes and measures how far each bone turns in one frame. It fails if a hand, knee or head jumps, which a screenshot cannot show.
- `tests/park.test.ts` steers at rails, boxes and jumps from the side. It fails if the board ever passes through one, or if riding up a ramp no longer slides.
- `tests/edge.test.ts` rides the greybox mountain from `docs/greybox.md`, which `?edge` in the address turns on. It fails if the edge gives out too soon or too late, or if a skid does not end the way the thumb says.
- `tests/guard.test.ts` checks which requests are too big, which addresses count as one network, and that nothing has switched off the check against other websites.
- `tests/pass.test.ts` checks who gets a pass and which ones the server takes. It fails if a ticket, an old pass or an answer for another website gets through, or if a run leaves the page without one.
- `tests/stats.test.ts` counts whole visits and checks them against what the server takes. It fails if something is sent during a ride or after the player turned the stats off, if a mode is counted that the server does not know, or if a button is missing from the list.
- `tests/course.test.ts` rides step 2 of the same greybox, `?edge=course`, with careful, clumsy and brave players. It fails if daring does not pay, or if any chunk's risky line is never finished or always is.
- `tests/run.test.ts` rides the course of the game itself, with powder and jumps. It fails if a flip thrown in time does not land, if a late one does, or if the safe line ever needs a jump.
- `tests/records.test.ts` checks the best scores, the daily mountain, the words on the end screen and that the coach says one thing at a time.
- `tests/vibration.test.ts` checks that the motor starts off and stops on pause. `node tools/browser/smoke.mjs feel` plays the same run with sound and without it. It compares a long turn that wears the edge with a crooked press that skids at once. The test motor can also disappear or refuse a pulse. It checks the pause screen on a resort at 22 sizes.
- `tests/sound.test.ts` checks that the board goes quiet at a stop and compares the valley reverb with its original envelope at three sample rates. Run `node tools/browser/smoke.mjs audio` to listen through the browser's own graph without using the speakers. It checks both channels on the same stop, simultaneous hits, the output peak, mute, pause and recovery after an interruption.
- `tests/season.test.ts` puts the same board on the same line in Practice and on the new leaderboard. The judge must read the same score, distance, flock and fall. It refuses practice starts and board setups.
- `tests/replay.test.ts` plays 32 runs the way the page does, by thumb and by keys at four frame rates. It fails if riding a recording again gives another score.
- `tests/observe.test.ts` compares full frames with `Game.observe` in seven kinds of ride. Both step the same Blood code. Use `'tracks'` to keep the marks on the snow, or `'none'` when only the rider, camera, readout and events matter. Only `Game.frame` prepares the lights and draw lists.
- The same test follows a turn into powder at two levels of detail and without a picture. The judge has to match the run without keeping particles in the air. For a new spray, start a `SnowSeries` in `game/frame.blood` with its own number. Take one key per burst. Sample the grains by index with `at` as in `game/powder.blood`. Keep the old calls to `g.rand()` in order.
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
- `node tools/browser/smoke.mjs grips` looks at a chair from 37.99 m and 38.01 m on each side of the change in detail. It checks the size of the grip and the colour of the cover from three directions at both resorts. `tests/carrier.test.ts` measures the outline as the cable tilts.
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
- `tests/fox-judge.test.ts` records real inputs on both full maps and compares Blood's replay on the cropped surveys. It also checks incomplete rides and extra steps after a finish. `bun tools/fox-terrain.ts` makes the judge's files under `public/resorts/checks/`. Vite runs it on its own. If the new module arrives before its layout, the next change tries the bake again. Leave those copies out of git. After baking them, `JAPOW_FOX_ALL=1 bun test tests/fox-judge.test.ts` checks all 66 paths against the files.
- `tests/fox-jumps.test.ts` checks the rolls and airtime on all four lines. It lands spins and leaves time to let go of a grab on a short jump.
- `tests/fox-combo.test.ts` checks the flicks, the glove against the board, the points for linking tricks and what breaks the chain.
- `tests/fox-finish.test.ts` checks the centre bonus, the points by section and the comparison with the previous best.
- `tests/fox-ghost.test.ts` checks the pose, the clock, the best for each line and a private browser.
- `tests/fox-lines.test.ts` checks the shuffle and rides each alternate line at four speeds.
- `tests/fox-run.test.ts` follows the fox and tries for each pair at three speeds, with solid trees. It checks the slope, speed, a late thumb, the view from the board, the tracks, the points for carving and landing tricks, the flock after a fall, the finish above the lift and the local best.
- `node tools/browser/smoke.mjs foxplay foxboard` checks the built game on a local preview. It visits both maps, checks that the prints and the ghost reach WebGL, flicks a diagonal at the first roll and enters a nickname on the Daily fox run. Start with a local database with room on the board. The challenge runs on a real clock.
- `node tools/browser/smoke.mjs foxtour` follows the suggestions through all 32 lines on a phone screen. It opens both maps again, reads back every score and ghost and starts a race on each mountain.
- `node tools/browser/smoke.mjs foxreset` takes the graphics away on the title, during a fox run, on the line list, in Look around and while racing a ghost. It also turns the phone during a pause. The picture should come back with the same trees, score, turns and rolls.
- `node tools/browser/smoke.mjs fox` checks the yellow button and steers by the fox alone at three screen sizes. It checks the gold paw, the guide on pause, the grab cue, the ghost and the scorecard. **Next line** starts at zero on another line and the map starts a free ride. It saves the start, the trees and the finish in `tools/shots`.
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
- Run `node tools/browser/smoke.mjs masts` to check the four floodlights, the hoods and the padding below by day and at night. Check that the post stays darker than the lamps.
- Run `node tools/browser/smoke.mjs park` to check the snow on a rock and the bands on a piste marker. Move the origin and check the grain again.
- Run `node tools/browser/smoke.mjs farm` to check the doors, windows and snow on a farmhouse. Cast the shadow of a fir onto the roof in the sun. Watch the edge of the shadow in moonlight.
- Run `node tools/browser/smoke.mjs pools` to compare the same snow with the lamps on and off, under a gate, around a lantern and in the floodlit park. Turn the light round on the coat to check that the bright shoulder changes with it.
- Run `node tools/browser/smoke.mjs lantern` to check the stone lantern from four sides through morning, dusk and night. Look for light leaking through the roof.
- Run `node tools/browser/smoke.mjs fence` to compare each bamboo panel at the two changes of detail. Count the uprights, look both ways across the slope and check both rails.
- Run `node tools/browser/smoke.mjs torii` to check the opening, the join between each post and the beam, the flags in a gust and the fall of light from the lanterns. Replay three late turns in Practice. Check how much of the picture the gate covers at 0.45, one, two and three seconds after each fall. Check the helmet and both tips against the edges of the screen on every frame. Follow both tips of the board against the nearest fence panel throughout the slide. Leave the result open for fifteen seconds and check that the rider stays in sight and at rest.
- Run `node tools/browser/smoke.mjs grove trees` to compare each pair of tree meshes at the change of distance. Watch the boughs move aside as a rider cuts between firs in a storm.
- Run `node tools/browser/smoke.mjs birds` to measure the difference between a bird and the snow behind it from 50 m to 12 m. Inspect the wings through the beat and glide from six other views.
- Run `node tools/browser/smoke.mjs horizon` to check the gullies and tree line, cloud drift and the handover from the sun to the moon. Keep the chase view next to each fixed camera.
- Run `node tools/browser/smoke.mjs sun` to break depth comparison the way it failed in simulator Safari. It compares 15 pairs of pictures. Check the sunny snow to the right of the rider and the long shadow to the left. The game tests one pixel on startup. It reads no pixels back during a ride.
- Run `node tools/browser/smoke.mjs linear` to compare snow drawn in layers with the same light in one layer. Check packed float, half float and the fallback with neither extension.
- Run `node tools/browser/smoke.mjs footprint` to follow the shadows of branches across the snow. Compare the picture and the change from frame to frame with a grid of sixteen samples per pixel. Check both ways of reading the shadow map.
- Run `node tools/browser/smoke.mjs shade` for the dark coat against trees and a ride out of shade. A grey card checks that the exposure holds.
- Run `node tools/browser/smoke.mjs grooves` to follow a thin cut, a deep rut and a bank across the edge of the fine snow. Compare both sides and the centre along each axis. Check that the mark fades at the end of the track. `tests/textures.test.ts` checks that the next strip still shows the mark.
- Run `node tools/browser/smoke.mjs shine` to compare powder, packed snow and the polished cut of an edge. Move the camera across the reflection of the sun. Check the same three surfaces in shade.
- Run `node tools/browser/smoke.mjs hardware` to compare the broad highlight on a casting with the narrower one on a smooth rail. Move the sun through three angles. Check the same pieces in shade.
- Run `node tools/browser/smoke.mjs cloth` to compare the light on the jacket, trousers and a smooth finish. Turn the same piece towards and away from the beam under three lights. Check three dyes in shade too. Slide the grid of threads across a pixel at six scales. Check the dye stays the same as the grid disappears.
- Run `node tools/browser/smoke.mjs clouds` to compare the high streaks, low banks and their sunlit edges in 18 views. Check each layer in motion and both at rest. Look towards the sun and to either side.
- Run `node tools/browser/smoke.mjs penumbra` to move the same straight edge away from the snow. Measure both directions with direct depth comparisons and with the fallback.
- Run `node tools/browser/smoke.mjs branches` to measure how the edge of a shadow widens from the foot of a tree to a chair high above the snow. Repeat with the larger depth range of the resorts. Follow the shadow of an 11 cm rail at seven angles with both ways of reading the depth map.
- Run `node tools/browser/smoke.mjs transmission` to look through a fir and the lip of snow over a rock into the low sun. Compare the same views without the light passing through. Check the lit face, shade, heavy cloud and night for leaks.
- Run `node tools/browser/smoke.mjs drift` to follow a gust through a change of edge. Measure the wind from the falling flakes and check how fast it catches the mist and chips from two riders.
- Run `node tools/browser/smoke.mjs shafts` to check mist in the gaps between four firs. Move the camera across the shadows. Test the normal shadows and the fallback. Compare eight steps with 48 and check that light stops at the first surface.
- Run `node tools/browser/smoke.mjs grade` to pass a strip of greys, the low sun and blue shade through the display curve. Check black, mid grey and four stops above white at each exposure.
- Run `node tools/browser/smoke.mjs lighting crystals` to check a patch of snow across changes of distance, angle, light and origin. Track each patch back into the last picture in motion, leaving out the rider’s moving shadow.
- Run `node tools/browser/smoke.mjs study` against `bun dev`. Give the folder it prints to `blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/browser/study.py -- FOLDER` with Blender 5.2. Compare the five WebGL pictures with the Cycles renders and `swatches.json`. The two share a lens, sun, pose, unlit paint and snow mesh. Cycles traces the light separately. It leaves out distant props, mist and snow in the air. Use `--compare` after the folder to read the saved EXRs again.
- Run `node tools/browser/stills.mjs lake OUTPUT` to photograph Lake Toya from four angles. Use a fresh folder and a clean copy of the engine at `HEAD`. It needs Chrome with a GPU and Playwright. It reads the [Rusutsu survey](docs/resorts/rusutsu.md) locally. The two low suns use less haze. File `light-390-0.png` uses the water from the game. `light-390-1.png` uses a second camera to catch the reflection. The three sizes and three passes check the waterline, the still water and the order of the shots. `runs.json` keeps the results. Pass `clear` after the folder to take just the still water.
- Run `node tools/browser/stills.mjs shutter OUTPUT` under the same conditions. Compare a sharp instant with 33 samples of the same turn in 1/48 of a second. Choose `gate`, `sparks` or `shadow` after the folder for a single shot. The middle row gives an independent check of the light collected over the exposure. Neither film effect runs in the game.
- `node tools/browser/smoke.mjs powder` measures how much of each 4 cm slice of the board shows between the boot and the tip. It follows both ends out of the powder at three sizes.
- `node tools/browser/smoke.mjs veil` draws thirty overlapping clouds between the camera and the rider, then moves them to the side. Check that the snow stays clear under the rider, that the fan shows beside the board and that the last wisps leave no tint.
- `tests/spray.test.ts` follows the first clumps through a change of edge. `node tools/browser/smoke.mjs wake` compares 428 views on five seeds with the spray on and off. Check the rider and the line ahead in each direction on pressed snow and powder. Keep watching after the change of edge, when the fan can pass the camera.
- `tests/snow.test.ts` plays a ride back as somebody else's. It checks which way the board points when it lands. It fails if their track is not where the player's own was, if 36 riders take a particle from the player, or if a line cannot be followed two minutes later.
- `tests/jackets.test.ts` measures how far apart the 16 jackets are, also for people who are colour-blind.
- `tests/pages.test.ts` checks that the sitemap lists every page, and that the picture for links has the size its tags give and is small enough for WhatsApp.
- `tests/board.test.ts` runs the leaderboard on a real SQLite database. It fails if a made-up score, a used ticket, a changed recording or a rude name gets on, or if an honest run does not.
- `bun tools/parity.ts old.wasm new.wasm` runs the same inputs on two builds and reports the first difference on each ride. The default works with the first season. For two builds with the current controls also run `bun tools/parity.ts old.wasm new.wasm --current`. It brakes, grabs and rides both stances. It checks every measurement and event as well as the score.
- `bun tools/riders.ts` puts up to 36 riders on a resort, from poses of a real ride. `--lift 0` seats them on a lift and `--random` sends nonsense as poses. It only talks to a live server on your own machine.
- Run `tools/browser/production.mjs` on a fresh Playwright page against `bun run preview`. It checks the bundled ride, both resort maps, pause and resume, WebGL and when each Wasm file loads. It blocks all live sockets and all requests outside the local preview but those to Turnstile. The [validation notes](docs/refactoring.md#final-checks) cover both browser builds and the simulator.
- `tools/browser/guard.mjs` tries what a stranger would on a build: requests from another website, far too big and far too often. It also sends a run without a pass and with made-up ones, and rides with Turnstile blocked. Run it last, because it uses up the limits for a minute. With a `.env`, build and serve with `D1_DATABASE_ID=00000000-0000-4000-8000-000000000000`, or the local database has no tables.
- `tools/browser/stats.mjs` rides, quits and turns the stats off and on. It checks that opening Updates counts one visit, and that past scores, board choices and Practice results stay out of the stats. Run `node tools/browser/smoke.mjs production board stats` against a local build. These checks and `node tools/browser/smoke.mjs ranked` on the dev server use Cloudflare's test site and a fresh local database. Use `run` on the dev server to check that the game still works if the browser check is blocked.
- `tools/browser/work.mjs` counts calls, triangles and uploads on a run and at both resorts. It checks that the title draws with both scenery shaders before the first turn. It compares the renderer with WebGL on every sampled frame, including an empty clearing and a view from above. `compute.mjs` compares WebGPU tree visibility with Blood, checks an indirect draw and tests snow in front of and behind the lens. `gpu.mjs` measures drawing throughput and skips software rendering. These use a local dev server. See the [refactoring queue](docs/refactoring.md) for results and settings.
- `tools/browser/` holds functions that take a Playwright `page`, for a build served on port 4173. `engine.mjs` checks the main run and both resorts in portrait, landscape and on a wide screen. Run it against the dev server. It draws a second rider from a local pose, boards a lift, and checks which modules load and what is left behind on leaving a resort. `together.mjs` needs the dev server and a local `cargo run` from `live/`. Two pages ride together on each resort, then one leaves. `play.mjs` sets the viewport to 390 by 844 and turns on touch in Chrome. `run.mjs` plays the game from the title to the end screen, both ways up. `board.mjs` puts a run on the leaderboard, lies about another and rides with the server out of reach. `about.mjs` reads the About page at five sizes and goes back and forth between it and the game. The others cover the gates game and the playtest builds: two thumbs on the glass at once, the crash and the retry, menus, a picture of every zone and new move, 20,000 frames in a row, GPU cost, and contact sheets of the rider in carves, powder, skids, grabs, flips and on a rail. Those sheets come from `studio.js`, which needs the dev server. So does `card.mjs`, which takes the picture for links, `src/assets/card.jpg`. Run it again when the rider, the mountain or the logo changes.

## Licence

Japow is free software under the [GNU Affero General Public License, version 3](LICENSE). You can use it, change it and share it. If you put a changed version online, its players must be able to get its source code.

The maps in `public/resorts` are not under that license. They are made from Japanese survey data, OpenStreetMap under the ODbL, and other sources that keep [their own terms](docs/resorts/rusutsu.md#sources-and-what-we-may-do-with-them).

Fonts are Mochiy Pop One and Zen Maru Gothic, under the SIL Open Font License in `src/fonts`.
