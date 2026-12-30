# Decisions

Why the redesign is the way it is, in the order we settled it. The rules themselves are in [game-design.md](game-design.md) and [run-design.md](run-design.md).

"Agreed" means Radu and Claude settled it in the design talks. "Claude" means Claude decided it alone while building, so those are the ones to check first.

## Agreed in the design talks, 25 and 26 December 2026

| Decision                                                | Why                                                                                          | Turned down                                                   |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Edge control is the main skill                          | Steering is the one thing the thumb does all run, so the risk sits where every second counts | Line choice or tricks as the main skill. Both feed it instead |
| A skid comes before a fall on the edge                  | Players learn the limit by touching it, not by dying at it                                   | Instant falls, and falls that only cost birds                 |
| Lean depth and hold time both wear the edge             | Depth alone needs a 10 pixel precision on glass, and keys are only on or off                 | A limit set by thumb distance alone or by time alone          |
| Four kinds of fall                                      | Each is a different mistake to learn from                                                    | More ways to tumble, which is art                             |
| An edge catch comes from yanking in a skid              | Swapping edges is how a rider clears wear, so fast swaps must stay safe                      | Punishing violent swaps                                       |
| Tricks always start, and grabs last until let go        | A trick that cannot fail is not a risk                                                       | The old safety net                                            |
| Clean carves build speed                                | The old game was faster for riders who did not carve                                         | A tuck or a brake button                                      |
| The run has no end and peaks at 1,200 m                 | One fall ending the run stays a threat to good players                                       | A finish line at 60 seconds                                   |
| One score with one multiplier, the flock                | A player can work out what a risk is worth                                                   | Combos, chains, the park's double points and the switch bonus |
| Chunks of 60 m with a safe and a risky line             | It fixes the repetition with few parts                                                       | Special chunks for each zone                                  |
| The mountain's speed is the main thing that gets harder | The same bend at 23 m/s needs twice the force it does at 17                                  | More obstacles                                                |
| A result screen, and later a daily mountain             | Knowing why you fell is the best reason to go again                                          | Unlocks, missions, leaderboards and new boards                |

## Made while building

### The greybox, steps 1 to 3

- **Wave 4 needs one hard pair, not two in a row.** Agreed after a script showed that two leave only 3 orders, all with a long bend.
- **The greybox lives behind `?edge` in the address.** Claude. The live game stays as it was, checked by comparing old and new modules frame by frame. To undo it, delete the parts that ask `g.lab()`.
- **`?edge=ask` asks before it tells.** Claude. If the screen names the fall first, asking a tester why they fell proves nothing.
- **Bird spacing comes from a search for the best possible ride.** Claude. The first slalom could not be finished above 18 m/s by anyone.
- **A bird has to be ridden to within 1.25 m.** Claude. The old 2.3 m let the safe line gather some.
- **A skid scares off half the flock, rounded up.** Claude chose the rounding, so a single bird always leaves.
- **A hop is lower in the run than in the old game.** Claude. It lasts about 0.45 seconds, too short for a flip, or flipping on the flat would beat every chunk.
- **A flick sideways is half a turn, not a whole one.** Claude. It gives more steps between safe and greedy.
- **Trick points are 250 for a flip, 25 for half a turn and 120 for each second of a grab.** Claude. A half turn off the flat is worth one clean carve, so hopping is never the best plan.
- **A hard landing wears up to 70% of the edge, which then clears slowly for 0.6 seconds.** Claude. That is what makes a kicker into a long bend a hard pair.
- **The gap in the trees is 6 m and begins at 32 m.** Claude. At 4.6 m it ended 18 of 24 bot runs.
- **A drop is a hollow, not a hill.** Claude. A hill hid the next chunk.
- **Nobody can jump a fence in the run.** Claude. A hop lifts the board about 0.4 m and a fence is 0.6 m high, so twin gates keep only two answers. This closes an open question from the design talks.

### Step 4, powder and zones

Radu asked for the remaining steps to be finished overnight, so Claude made these alone.

- **Powder is slower instead of having its own layouts.** The search showed that every layout still works in powder up to about 21 m/s. One set of chunks is easier to tune than two.
- **Powder wears an edge at 85% of the pressed rate.** At 60% a full lean lasted 2.4 seconds, so nobody would ever skid there.
- **Pressed snow and powder take turns, wave by wave.** The change of snow comes on the open slope, where there is room to feel it.
- **The half-pipe, gully and pillow shapes stay out.** The waves borrow their light, not their ground.
- **The mountain now looks steeper as it gets faster.** The slope goes from 0.38 to 0.47 by the great gate. The speed still comes from the settled speed, so the look can be changed without changing the difficulty.
- **The light of a wave holds until its last 70 m.** It used to start changing after 40 m, which left almost no night. Dawn now breaks on the way to the great gate.
- **The gap in the trees went from 6 m to 7 m.** Half the trees now stand in powder, where turns are wider, and they had become the main killer again.

### Step 5, the game itself

Radu asked for the branch to be finished to the standard of a released game and merged when it was. Claude made these alone.

- **The redesign is now the game at `/`.** Earlier the plan was to keep it behind `?edge` until people had tested it. Merging it to a live site only makes sense if players get it. No person has playtested it yet, so this is the first decision to check. To undo it, return `'old'` instead of `'play'` in `readMode` in `src/engine/mode.ts`.
- **The gates game stays at `?old`.** Its best scores stay on the phone untouched. The new game keeps its own under `japow-records`, because the two scores cannot be compared.
- **The mountain goes on getting faster after the great gate, by 1.5 m/s for each wave up to 8.** A careful bot used to ride for ever.
- **The narrow gate and the gap in the trees start wide and close up over three waves.** They were what ended beginners' first runs.
- **A bird that finds the flock full pays 50 points, times the flock.** Good riders filled it in 20 seconds and then had no reason to take the risky line.
- **The great gate is a moment and not a finish.** Three bells, a callout, sparks and a mark on the end screen. The run goes on.
- **The way to the great gate is drawn along the top, with a mark for the furthest you have been.** A goal that is 60 seconds away has to be seen to pull. It is not a meter for the edge.
- **The coach says one thing at a time and stops.** Each line shows on two to five runs. The edge warning is the only one that may interrupt.
- **The daily mountain follows the player's own calendar.** Friends in one place always share it. Friends far apart share it for most of the day.
- **The end screen leaves the middle clear.** The fallen rider is there, and seeing the fall is half of learning from it.
- **Share sends text and no picture.** It needs no server and works in every chat.
- **The flock flies 0.75 m higher in the run.** Twelve birds sat right on the horizon, where the player has to read the next chunk.
- **A fall plays at a third of the speed for a moment.** It adds about a quarter of a second, and shows what went wrong.
- **Beating your best is called out during the run.** Knowing it while you ride makes the rest of the run matter more.
- **The trick hint teaches the flick at the lip.** It used to say "In the air", but a flick on the snow jumps and tricks in one, and gives the trick more time.
- **On a small phone held sideways the title drops the three hints.** The two buttons need the room, and the coach teaches the same things during the run.

### What two reviews found

Two reviewers who had not written the code went through the branch before the merge. These changed how the game rides.

- **A swap that is already on its way never ends the run.** The lean follows the thumb, so the edge could give out up to 45 ms after the thumb had crossed. The run then ended with no warning. A thumb that leaves the edge in the first 0.12 seconds of a skid now counts as a save, however slowly it crosses.
- **A skid from a landing has no side until the thumb picks one.** It used to be the right side whenever the thumb was in the middle.
- **A long bend after a kicker or a drop is on the side of the jump.** Past the great gate the jump comes down 28 m or more into the bend, and then nobody could cross to its other side.
- **The bend's opening is 0.6 m wider on the inside.** The safe line past a jump runs on the other side from the bend, and at late speeds it met the inner post too often. A straight line down the middle is still blocked. The safe line itself stayed where it was, because nearer the middle of the opening it gathered birds for free.
- **A jump off the lip still gathers the birds under it,** up to 5.5 m below. The design recommends that jump.
- **A clean carve in powder no longer slows down a rider who arrives fast.**
- **A flip off the end of a rail has to land like any other.**
- **A drop gives about 0.15 seconds more air.** A person needs 0.2 seconds to see that they have left the ground, and that left too little time for a flip.
- **The camera turns to the fallen rider.** After a fall to the left they could lie behind the "Ride again" button. The session working on the rider's looks found this one.
- **A rail clears any skid.** The board is on steel, so a skid from before it has nothing left to run on.

With these in, a bot with human flaws falls in all four ways. A slow one on keys ended 40 runs with 14 wash-outs, 10 edge catches, 3 bad landings and 13 hits.

## The rider and the picture, Claude, 26 December 2026

Claude decided these alone on the `real-rider` branch. None of them changes how the game rides. `tools/parity.ts` checks that.

- **The rider is a person, not a fox.** Radu asked for something that matches real footage. The fox companion of the old game stays.
- **The style is Japanese ground riding.** Duck stance, laid-out carves on both edges and a hand on the snow. [riding-reference.md](riding-reference.md) has the sources and the angles.
- **A fall is simulated, not animated.** The body falls from the pose it was in, so no two falls look alike.
- **The warning before a skid is in the body.** The board chatters, the tail steps out, the arms rise and the spray comes in bursts. There is still no meter.
- **The camera is about 0.8 m closer.** The rider was too small on a phone for the body to say anything.
- **White balance takes out most of each hour's colour.** Golden and pink light turned all the snow one colour, which no camera shows.
- **The birds look like real shima-enaga.** From 25 to 50 m they stand out 25 to 31% more than the old ones by day, and 7% more at night.
- **A frame costs more.** On a MacBook it went from 0.6 to 1.0 ms at phone size. Nobody has timed it on a phone yet.

### The leaderboard, 26 December 2026

The design is in [the leaderboard design](superpowers/specs/2026-12-26-leaderboard-design.md).

- **There is a leaderboard after all.** Radu asked for it. The first design turned leaderboards down so that the end screen would be about the fall, and it still is for every run that does not place.
- **Today's list and an all-time list.** Agreed. Today's gives a new player a chance, and all-time keeps the best.
- **The server rides every run that could place again.** Agreed. The ride gives the same score everywhere, so no other check is needed for made-up scores.
- **Every finished run is kept.** Agreed. It costs almost nothing, and makes watching runs or studying falls possible later.
- **Steering is rounded to 127 steps each way, and time to a tenth of a millisecond.** Claude. The ride and the recording then hold the same numbers. A step is at most half a pixel of thumb.
- **While the form for the name is open, a tap on the mountain does not ride again.** Claude. The buttons still do.
- **Slow motion and jumpy steering mark a run and do not refuse it.** Claude. Long pauses and nervous thumbs look the same.
- **One player can hold several places.** Claude. There are no accounts, and arcades did it too.

### The About page, 26 December 2026

- **It is a page of its own at `/about`.** Agreed. It can be linked to and searched for, and it scrolls. The link shows on the title only, so nobody leaves in the middle of a run.
- **The code is under the AGPL, version 3.** Radu's choice, over MIT. Anyone who puts a changed version online has to share its code.
- **The page links to the repository and names nobody.** Radu's choice.
- **It says what is kept.** Claude. The moves, the score and the nickname are on it. Request logs are not, because Radu had IP addresses taken out of them.

### Links and search, 26 December 2026

- **One picture for every link to the site.** Agreed. A card for each run, with its score, would need a page and a picture made on the server for every run. It can come later. Share still sends text, and chats that show previews add the picture themselves.
- **The picture is a shot of the real game.** Agreed. `tools/browser/card.mjs` takes it again when the game changes.
- **The title of the game's page is longer than its name.** Agreed. "Japow" alone tells a search engine nothing. On a phone's home screen it is still "Japow".
- **Search engines and AI assistants may read everything.** Radu asked for both. There is no `llms.txt`, because Claude knows of no big AI search engine that reads it.
- **The tags name Radu as the author, and 26 December 2026 as the date.** Radu asked for both, for LinkedIn. Nothing on the pages themselves shows a name.
- **The sitemap is written by hand.** Claude. TanStack can make one, but it would say that every page changed at each deploy.

## The real mountain, 27 December 2026

The design is in [the Rusutsu test design](superpowers/specs/2026-12-27-rusutsu-test-design.md), and what we know about the place is in [rusutsu.md](resorts/rusutsu.md).

- **Rusutsu first, then Grand Hirafu.** Agreed. Radu has ridden Rusutsu and can tell whether it feels right.
- **The test is the Isola No.3 Quad and the pistes under it.** Agreed.
- **It has no score, and falls get back up.** Agreed.
- **Pulling the left thumb down brakes.** Agreed. In the gates game that presses the tail.
- **The real ground is a second kind of ground in the same game.** Agreed. `tools/parity.ts` shows that the main game rides as it did.
- **The sun stands where it does at half past ten on a February morning, on a clear day.** Claude. The shadows are worked out once, for that hour only.
- **Trees that touch on the canopy map are filled in at 4.5 to 7 m apart.** Claude, and a guess. Radu should judge it by riding between them.
- **Speed on a resort comes only from the slope, with a little more wind than in the main game.** Claude. Straight down Ridge A without turning stays under 110 km/h.
- **Getting off a lift steers itself unless the player does.** Claude. The way down from a top station often leads back under the chairs. The board goes straight out, past the side of the station and on to the nearest piste, until it is 45 m away.
- **A small map and a view from above.** Radu asked for both. The ride stands still while the view from above is open.
- **The small map has three sizes, and every button has a key, with Tab for the map.** Radu asked for both. The sizes are Claude's: 300 m, 620 m and the whole mountain, with north up. M is the sound in every mode.
- **The view from above starts at the lifts.** Claude. It looks west, from the lifts at the bottom towards the summit.
- **Station walls do not stop the rider.** Claude. It is a test, and nobody should get stuck in a shed.
- **All of Isola is one map, with every lift running.** Radu asked to go on after the test. The design is in [finished Isola](superpowers/specs/2026-12-27-finished-isola-design.md). Signs and restaurants are still missing.
- **East Mountain is on the same map as Isola, with its six lifts.** Radu asked to continue. The Across lifts join the two, so a seam between them would be in the way. The map is 3.1 by 3.9 km and 4.9 MB.
- **The home page has a button for real resorts, next to the daily mountain.** It leads to a page with a card for each resort. Radu wanted that page, with a description of each. Grand Hirafu in Niseko said "Coming soon" there until its map was done. The map only downloads once somebody opens the resort.
- **A resort opens on the view from above.** Claude. It shows at once that there is a whole resort to ride. "Drop in" starts on Heavenly View, and a click on any other place starts there.
- **Home is on the pause screen and on the end screen.** Radu missed a way back once a run had started. H does the same. After a daily mountain, "Drop in" on the title is a new mountain again.
- **The numbers on the cards are the resorts' own.** Claude. They are from [Rusutsu's blog](https://rusutsu.com/en/blog/032/) and [Grand Hirafu's site](https://en.grand-hirafu.jp/snow/). A test checks that Rusutsu's 37 runs and 18 lifts are on the map.
- **All three mountains are one map of 4.9 by 6.3 km.** Claude. The lifts across the road join them, the hotel tower is in sight from everywhere, and one map lets people start from any place in the resort. The download is 4.6 MB, less than Isola and East Mountain took before.
- **The page makes the shadows of the trees itself.** Claude. They were a quarter of the download, and take a fraction of a second to work out.
- **More than 260 m from every piste and lift the ground is measured every 4 m instead of every 2.** Claude. Nobody rides there by the usual ways. 95% of its slopes are still within 1.1 degrees of the survey, and within 0.8 degrees where people ride.
- **A click in the view from above starts a ride there.** Radu asked for a fast way to ride from each point of the map. It works on any place, on the name of a piste for its top, and on the name of a lift for its waiting line. Tab, Shift+Tab, W, A, S, D and Enter do the same from the keyboard.
- **Houses are solid.** Claude. The pistes end beside the hotel, and riding through its walls looked wrong. A slow rider turns along the wall and a fast one falls.
- **The gondola runs at 4.15 m/s, not the 5 m/s it may do.** Claude. That makes the ride last the 12 min 30 s that a rider timed.
- **Every lift looks as it does in videos of it.** Radu asked for the details in the pictures. The colours, towers, cabins and stations are matched by eye.
- **Station names and the name on the cabins are in plain letters, not the resort's logo.** Claude. The resort has not been asked yet.
- **Grand Hirafu ends where its own lifts end.** Agreed. Hanazono, Niseko Village and Annupuri share the mountain. Their ground shows as far as the map goes, without their lifts.
- **A map can lean.** Claude. It holds heights as whole centimetres in 16 bits, which is 655 m, and Hirafu climbs 1,106 m. Its heights lie above a tilted plane instead, so the steps stay 1 cm. Rusutsu has no such plane, and its file came out the same byte for byte.
- **Hirafu smooths its groomed snow less than Rusutsu.** Claude. Holiday and other runs are narrow tracks cut into the slope, and Rusutsu's smoothing rounded their edges off.
- **Mount Yotei has a model of its own, and the forest around Hirafu is measured.** Claude. A photo from the slopes showed that the guess from steepness was wrong there. Rusutsu keeps the guess for now.
- **The map of Rusutsu is published before the survey agency has answered.** Radu, on 27 December 2026. [What we may do with the sources](resorts/rusutsu.md#sources-and-what-we-may-do-with-them) says what is still open. To undo it, take `public/resorts/rusutsu.bin` out of git and set `to: null` for Rusutsu in `src/resorts.ts`, which turns the button into "Coming soon".
- **The map of Grand Hirafu is published on the same terms.** Radu, on 27 December 2026. Neither the survey agency nor the resort has been asked yet. To undo it, take `public/resorts/hirafu.bin` out of git and set `to: null` for Hirafu in `src/resorts.ts`.

## Full screen, 27 December 2026

- **The game can fill the screen, on phones and in Chrome.** Radu asked for it.
- **On a phone a ride starts in full screen, and on a computer it takes the button or F.** Claude. The bars of a browser take a good part of a phone's screen. Somebody who leaves the full screen is not sent back to it, until they press the button or load the page again.
- **Leaving it by a swipe or by Esc pauses the ride.** Claude. It happens by accident, and everything moves under the thumbs.
- **iPhones and iPads get an icon on the home screen instead.** Claude. [WebKit has no full screen for pages on an iPhone](https://bugs.webkit.org/show_bug.cgi?id=206854), and that goes for Chrome there too. On an iPad [a swipe down closes it](https://developer.mozilla.org/en-US/docs/Web/API/Element/requestFullscreen#browser_compatibility), which is the brake here.
- **Some iPhones may still leave a strip free.** Since iOS 26.1 [the status bar can stay on top of such an app](https://bugs.webkit.org/show_bug.cgi?id=301994) or [a band stays empty at the bottom](https://bugs.webkit.org/show_bug.cgi?id=313800). A page cannot change that.

## Riding together, 28 December 2026

The messages are in [the protocol](../live/PROTOCOL.md).

- **Riders on the same resort see each other.** Radu asked for it. The main game stays alone, and downloads 1.7 KB more than before. A resort loads another 10.5 KB.
- **They pass through each other, and there are no accounts and no chat.** Agreed.
- **The game never waits for the server.** Agreed. Without a connection a resort rides as before, and nothing on the screen says so.
- **Others leave tracks and throw spray.** Radu asked for it. The page works both out from the poses. In a test their line lay within 1 cm of the player's own on a groomed run and 3 cm in powder. Their sounds are for later.
- **A line stays for two minutes.** Agreed. Then somebody can follow a friend down. A place with more than ten lines through 8 m forgets the oldest, because a crowd going round in circles made frames of 30 ms.
- **A track of another rider goes to its full depth in one pass.** Claude. The player's own is cut several times in each place, once a frame. Theirs is cut once, in pieces of half a metre.
- **The view from above shows a dot for everybody on the mountain.** Radu asked for it. All have one colour there, because the server sends places only. On the small map they have the colour of the jacket.
- **Each page picks one of 16 jackets and keeps it.** Agreed. The colours are Claude's. They were chosen by measured distance, for normal sight and three kinds of colour blindness. The first is the jacket of the main game.
- **Names show within 60 m, over the head.** Agreed. When two names cover each other only the nearer one shows, and a slope in between hides them. Both are Claude's.
- **Three simpler models, up to 16 m, 45 m and 900 m from the camera.** Claude. The page makes them from the rider when a resort loads. Only the nearest three throw a shadow.
- **Spray goes first when a device is slow.** Agreed. The two lowest steps of `LEVELS` have none from others.
- **The lifts run by the server's clock.** Agreed. Without it they run by the clock of the device.
- **The player sits in the middle of a chair, and the others beside them.** Agreed. So two friends each see themselves in the middle.
- **`bun dev` only connects when the address asks for it.** Claude. A test should not put riders on the real mountain.
- **How much it costs.** Measured on a server without a graphics card, at 60 frames a second with 36 riders: 0.5 ms for a typical frame and 1.2 ms for one in a hundred, without drawing. The ride itself takes 0.2 and 0.7 ms there. Nobody has measured it on a phone yet. The aim is under 4 ms.
- **Blood 0.0.25 instead of 0.0.23.** Radu. The last digits of a ride change with it. Old recordings stay valid, because each is kept with the module it was ridden on.
- **`tools/env.sh` finds Clang and LLD on Linux too.** Claude.

## Releases, 28 December 2026

- **release-please makes the versions, the changelog and the GitHub releases.** Radu asked for it. The settings are the ones Radu's other repositories have.
- **Commit subjects start with a type, like `feat:` or `fix:`.** It follows from the first choice, because release-please reads nothing else. The 50 commits before it have no type, so the changelog starts after them.
- **The first release is 0.1.0, and it has one version for everything.** Claude. The live server is in the same repository and gets no number of its own.
- **A release does not put anything online by itself.** Claude. Every push to `main` still does that, and `live/deploy.sh` does it for the live server.

## Moving more of the engine into Blood, 29 December 2026

- **Move the engine into Blood in steps.** Radu asked to start the move and smoke test it. Claude chose the camera, trees and ground on real mountains first. The page still prepares the map and sends the lists to WebGL.
- **Load `resort.wasm` only on a real mountain.** Claude. The main run and the server that checks recordings have no use for those lists. The ride still gets nearby trees in the same order, because a different order can change a collision.
- **Read the buffer sizes and offsets from Blood at build time.** Claude. A test checks the copy that the page uses, even on a machine without Blood.
- **One cable for the rider and the picture.** Claude. `game/lift.blood` places every chair. Blood builds the meshes from the same shapes as before. The browser measures the letters on signs because it has the fonts.
- **Keep the same 80 bytes for a rider.** Claude. Blood packs and reads poses and keeps 24 samples per rider to play them back between messages. The page owns the connection and frees the samples when a rider leaves. The server and its messages stay the same.
- **Round each move once in Blood.** Claude. The ride gets the same time and steering as the recording. The page keeps the four bytes per frame and compresses them as before. The display clock, slow motion and changes of detail stay outside the state that the server replays.
- **Give WebGL and Web Audio lists from Blood.** Claude. Each picture has separate batches for shadows, close models and the rest. The browser owns the graphics and sound devices and supplies random numbers for the sound. Music never uses a random number from the ride.
- **Keep the snow history on the resort side.** Claude. Blood keeps at most 65,536 pieces for two minutes and sends up to four per frame to the ride. Only the latest 200 in a cell can be cut. The page supplies samples of height and pressed snow from the map it already holds.
- **Use one camera for drawing and picking from above.** Claude. The view and the ray through the snow use the same directions in Blood. The page keeps the labels, pointer events and keyboard focus.
- **Check riding together on a local server.** Claude. Two browser pages exchange real moves at both resorts. The test stops before opening a resort if the page was built for production. The two-thumb test sets the browser viewport as well as turning on touch, because navigation can put a desktop viewport back.
- **Use the same steps on the page and in the judge.** Claude. Blood now keeps the recording and builds the same rows before each move on both sides. A full recording stops qualifying for the board on the next move. The ride can go on.
- **Keep the session separate from the ride.** Claude. Blood chooses the daily seed, lessons and records. The browser supplies the date, pointer samples and saved scores. None of those can affect a replay.
- **Use one survey for the picture and the drop.** Claude. Blood reads the same grid for the view from above, the map in the corner, tree shadows and the snow under other riders. The page keeps views of the layers for WebGL. The ride still has its own copy so its memory can grow independently.
- **Pass the outlines of houses and the ends of lifts to the ride.** Claude. Blood closes each outline and works out where the rider clears a station wall. The map files and the positions of the walls stay the same.
- **Let Blood time the moves and seat the riders.** Claude. A change of seat keeps the time the rider got on. A move after a drop starts a new track. The browser still opens the socket and passes on the same bytes.
- **Give both readouts one score counter.** Claude. The counter rolls up on the screen. The exact score decides when the rider has beaten a record. Blood also decides what the player can do on each screen and how much detail fits the display.
- **Send the touches of a flick on time.** Claude. Waiting for the browser to answer each move could stretch a flick past the 110 ms window. The two-thumb check now waits for all the answers at the end of each slide.
- **Build the ground in Blood.** Claude. Both mountains use the strip buffer for the near patch before the first frame. The real mountains reuse the survey workspace to make the ground a few rows at a time and the skyline one sector at a time. The page passes the results to WebGL.
- **Keep the lift button clear of the speed.** Claude. On a short landscape screen the speed goes to the bottom, so the button sits above it. The browser check measures both boxes on each resort.
- **Queue the remaining snow work and separate the shaders.** Radu asked to put both in the [refactoring queue](refactoring.md). Claude added a local check for repeated work with 36 other riders. The check counts calls and buffer use. A phone still has to show whether a change makes a frame faster.
- **Leave room for Safari on its side.** Claude. With the tabs open an iPhone 14 has 280 pixels of height. The score and logo move to the left. The small map shrinks and the rings lose their captions on very short resort screens. The lift button takes the place of the hints while a player can skip to the top.
- **Batch the other riders and unpack maps in Blood.** Radu asked to move the heavy work out of the page. Claude kept the survey in its own memory and gave each rider one of the 36 playback slots. Clearing the slot on arrival keeps the old tracks and poses out. Names share the bones that draw the rider. The [queue](refactoring.md) has the counts from both builds.
- **Skip empty snow slots and distant walls.** Claude. Each pool keeps one bit per slot. The low bits go first, so even a burst that wraps still blends in order. A box covers eight consecutive walls. Test it where the last collision left the rider. Only the distant picture can drop a tree whose entire crown is outside the view.
- **Draw adjacent sectors together and keep WebGL2.** Claude. Blood lists the visible ranges in the existing index buffer. Shader variants use explicit switches for the map and the main run. The separate WebGPU check needs a readback for comparison. The ride has no such wait and needs no WebGPU adapter.
- **Use one decoder for all three height and distance layers.** Claude. The optional summit at Hirafu now uses the same Blood predictor and survey memory. Reading a file twice leaves its bytes intact. The production smoke test blocks external requests and all live sockets. The two rider check uses a separate local server.
- **Draw nearby riders of the same model together.** Claude. Each group fits the vertex uniforms of the device, with at most twelve riders. The shadow pass uses the same order. Passing the jacket colours with the pose gave the closest match to the old uniforms in the browser comparison.
- **Reuse snow already on the graphics card.** Claude. Keep both layers of the patch together. A renderer only reuses it when every sample the shader could read still matches. Leave room for a streak of spray to reach the edge of the picture, even when its centre is out of sight.
- **Keep the recording format and the sound of the valley.** Claude. Blood transforms the four bytes of each move in both directions. The browser and the server still compress and expand the data, with the same length limit. The echo uses the original wind sample. Its gain starts from the exact curve every 256 samples to limit rounding.
- **Check the draw as well as the list of trees.** Claude. The WebGPU experiment gives every tree a pixel so the check can see a missing or duplicated tree. The count and list go straight to the draw. WebGL2 remains the renderer until a full scene shows a gain on a phone.
- **Test the whole ride against real snowboarding.** Radu asked for a [plan](realism-plan.md) the agent can carry out and check on its own. Finish each part when the evidence holds up. Claude kept experiments with different rules out of ranked play and made phone performance a separate check on hardware.
- **Check the saved views and the source canvas.** Claude. A transparent hole in a sheet can show the moving game underneath. Inspect the tiles before accepting the picture. The tour polls for readiness because it holds the animation callbacks itself.
- **Preload the title font on the built site.** Claude. The development server reloaded the font after the title used it. That produced a warning in the two thumb checks. Keep the early load in production and test it there.
- **Measure the rider from the picture.** Claude. Draw each turn a second time without the rider's colour pass. Keep the shadow, camera and blowing snow identical. Use the same recorded inputs to check both bodies and the parts that touch the snow or the board.
- **Freeze falling snow on pause.** Claude. Follow the wind and the camera by elapsed time. Clear the previous streak on a cut. The streak length had changed by 30% of the remaining difference with every redraw, even at zero elapsed time.
- **A quick change stays low.** Claude. Let the knees fold under a quieter chest as the board changes edges. Give a long turn time to rise. Open the arms as the wrist leaves the snow. The board, boot placement and the load used to judge the ride stay the same.
- **Try the parts on the rider.** Claude. Use [Bloodshot](../tools/model/) for shape and light studies. The rigid boot saved triangles but barely changed the chase view. The weighted sleeve creased in rings. Keep the game model in Blood with a continuous shoulder and no extra download. Use procedural motion until there is suitable licensed footage of the whole movement.
- **Grasp the edge from outside.** Claude. Bring the knees up and turn the reaching shoulder toward the edge. The thumb stays on top and the fingers curl under the base. Open the grip as the arm straightens, even on a late hold. Keep the end of the glove under the sleeve. Test the actual glove against the sidecut in four grabs. The timing that earns points stays the same.
- **Bend the goggles around the face.** Claude. Fit a curved visor and its frame under the helmet, with room for the nose. The shell and lens get their smooth normals when Blood builds the model. The same lettering has to read from either side. Check it in the game by comparing both straps with the writing in the texture.
- **Let the hem follow both thighs.** Claude. Picking the nearest bones tore the jacket across its side and the pants across the seat. Share the centre between the legs. Follow the collar, shoulder and sleeve in turn. Taper the fabric under the jacket so it clears the snow without moving the hips. Use broader folds, a reinforced cuff and a woven shell. The small threads fade when a pixel covers more than half the spacing.
- **Keep the feet seated during flips.** Claude. A blend past one threw the hips 62 cm down the board on a backflip. Bound that blend. Between updates at a resort, turn the whole pose with the board first. Then bend each knee to reach its boot. Leave small errors from rounding alone. Turning alone left a 30 cm gap at 300 ms. The same 80 bytes still travel over the wire.
- **Seat the rubber pad on the bent board.** Claude. At rest the flat binding went 4.7 mm into the top sheet. In a press it went through 8.4 mm. Shape it to the camber and let the pad share the flex under it. The stiffer upper stays with the boot. Put a buckle on the outside of each strap. Taking the hidden top off the boot pays for the shape of the straps and the toe bumper.
- **Keep a closed edge at a distance.** Claude. A cell was deep enough to swallow both lips of a sidewall. On the distant board it left two triangles. Keep each lip apart and match the top and bottom at every bend. Three points across a flat rib give the same section as nine. That saves more triangles than the wall needs on all four models. The strip of steel and the wax on the base use distance from the edge.
- **Keep a place when a rider moves away.** Claude. Three people vanished when the first row crossed 16 m. Seven disappeared at 45 m. Give the closest people the available places first. Each can use a cheaper model without taking another person's place. The number of people, the triangle budget and the three shadows stay within the limits of the selected detail.
- **Let a smaller sleeve bend with the whole patch of cloth.** Claude. Keeping the first point's weights moved one patch by 10 cm when the arm turned. Average the light, looseness and bone weights as well as position. Keep the three strongest influences at seams. The largest error in the recorded poses is now under 6 mm. Build all three models in the same temporary memory and upload each before building the next.
- **Keep practice separate from a recorded run.** Claude. The TRAINING flag rounds the controls as usual and invalidates the entire recording. The judge will not replay that flag. Starting a fresh run clears it. Use RIDING with it to test the fences and real endings. PRACTICE alone lets a test ride on through falls. The force readout is optional and fits outside the picture buffers.
- **Measure support at the feet and ends.** Claude. Use four sections from the same height field the board crosses. Match both boot loads and their moment. Release any section that would have to pull down. In powder, spread the support toward the ends. The [practice notes](practice.md) separate the measurements from the tuning choices.
- **Measure support, turning and energy independently.** Claude. The practice solver limits the arc by sidecut and load at both ends. It can only spend stored compression energy once. Compare analytic cases and an independent half step before using it on a hill. See [Riding in practice](practice.md).
- **Use the four loads on local runs.** Claude. Practice uses the sidecut, grip and normal reaction on the actual terrain. Respond to pressure against a bank as well as a landing. The original course, its points and all existing recordings retain their motion. Test a save and the two ways to fall with recovery disabled.
- **Wind up while the board is loaded.** Claude. A practice jump or flick in the air cannot add lift or start a spin. The launch sets the angular momentum. The tuck changes the rate and the same combined limit applies to a flip with a spin. A grab held into the landing still risks a skid.
- **Keep the airborne mass on its path.** Claude. In practice the final joints give the launch centre. Let the board move around it as the body folds, then reach for the landing. Use the actual previous step in a tumble and read each joint once per step. Check a recovery as well as a clean landing.
- **Count contact in a practice grab.** Claude. A short attempt could earn an Indy with the glove 11.5 cm from the board. Time a hold only while the posed wrist and hand meet the fitted grip. Test the actual glove against the sidecut on each step. The ordinary run keeps its scoring rules.
- **Use one edge angle in practice.** Claude. The lean estimate could trail the actual edge by 24 degrees on a reversal. Send the solved angle to the model and the mark in the snow. Move the hips with the load between the bindings and bend each end with the load outside it.
- **Stop with both feet on the slope.** Claude. The resort brake shared the motion of a tail press. Releasing it could award a butter and 180 hidden points. Hold both bindings down, let the arms relax and keep the deck visible on firm snow. Neither resort scores. The practice solver holds the brake through the second half of gravity too. The ranked ride is unchanged.
- **Give practice its own way in and out.** Claude. Start from the same seed on every try. Keep fences, the flock and a fall that ends the run. Show advice for that fall and offer a retry from pause too. Skip records and tickets, even when starting over. A full link back to Japow starts a clean ranked session.
- **Reframe the pause.** Claude. Changing the size of the canvas clears it. Redraw at zero time with the new aspect, leaving the rider, camera springs, snow and recording where they were. A recorded move always lasts at least five ticks.
- **Put the bank beside the safe line.** Claude. Let the rider choose it in Practice. Leave the centre untouched. Blend into soft snow near the flags and ask for a return to the same gate from the low and high lines. Use normal birds and a real hit on a miss. Keep the special opening outside the ordinary seed range.
- **Load the board when the survey arrives.** Claude. At 120 Hz the first step of a practice descent could register as flight. Once the grid is ready, use the terrain under the four supports to start with weight on the board. Exercise a low turn, a high turn and the bypass on both real mountains. Include a near miss and a tree hit at Rusutsu. Leave the regular resort starts alone.
- **Separate a practice jump from a turn.** Claude. A tap with the right thumb or Space jumps straight even with the edge loaded. A short flick from the snow or I, J, K or L starts a jump with rotation. Holding keeps a hand on the board. Check the last point on release. A diagonal drag, a cancelled touch or a late flick cannot start a trick. After a retry, clear the old jump before taking the first key. Keep the normal run and the lifts as they were.
- **Let either binding carry a press.** Claude. The controls could ask for a press with either foot, yet the run threw it away. Use the same boot in switch. Give the load time to travel, lift the free end clear and compare the weight of the whole pose with the support. A press goes back through flat before the other end can take over. Keep the resort brake and ranked controls separate.
- **Return the energy of a press once.** Claude. A loaded nose can start a nollie and a loaded tail an ollie. Charge the bend to the rider. Spend it only with that foot still loaded. The spring cannot pay twice or work in the air. Ease into the recovery after landing. The first step used to move the knee by 4 cm in 8 ms.
- **Finish a butter on both feet.** Claude. Turning the shaft of the board around the path lifted the pivot. Roll about the board itself. On a press in practice let the thumb turn on one foot, then score when both boots settle. A crooked release starts a skid. Use the flock alone. The old combo had made a second press worth 64 points instead of 51.
- **Keep a knee clear through the switch carve.** Claude. A boot and a planted glove could both pass while the knee went 16 cm under. Stretch across the slope and turn the joint about the line from hip to ankle. Keep both bone lengths. Apply this to the picture without moving the board in a recorded fall.
- **Reach around the knee in the air.** Claude. The Japan grab in practice needs a new upward stroke after takeoff, or Up while holding Shift. This keeps a backflip on the snow separate. A hold can start on another grab. Let that hand come off before reaching around the knee. Count only the new grip and leave room to unfold.
- **Let the free arms balance a twist.** Claude. In practice the arms move before the legs and come back when the rider changes direction. A grab leaves less room to twist. Account for the turn of the board, shoulders and free arms together so a thumb in the air cannot add a spin. Check the actual joints separately.
- **Make room for the sleeve.** Claude. In a grab the glove goes around the leg before the fingers curl. Give the shoulders time to follow and the hand time to unhook. Check both legs throughout the reach and release, even when the rider misses the grab.
- **Ride onto a rail and hold the line.** Claude. In practice the rail can take the weight only under the base. Carry sideways speed, balance the hips over the pipe and let the legs turn under the trunk. Keep any yaw left at the end. Count the distance ridden only after a clean landing. Round the ramp on the rail opening and finish the end caps level with the pipe.
- **A first rail from the practice title.** Claude. Choose Rail to start in line for a 50-50. Show how to turn across and when to let go before the player starts. Keep the last support under the board through a jump. That way a fall on landing can give advice about the rail.
- **Turn the rider with the bindings.** Claude. Compare duck and forward on the same board in practice. Open the hips to the nose and turn the shoulders further on a loaded heel edge. Keep the angle of the painted straps with the boots. Shorten the toe of the sole by 8 mm and lift it clear of the snow at full roll in either stance.
- **Pay for the rise out of powder.** Claude. A loaded board reaching a firmer piste trades a little forward speed for the work of compressing the stiffer snow. Only a change of spring rate can do this. Check the return on both edges and in switch, then check the deck against the actual snow and the ends of the rail.
- **Get up around the boots.** Claude. After a fall in practice, finish the turn from the last pose. Let the seat follow an arc about the feet. Rest the weight on the lowest body part or board edge. A short bounce while getting up used to reach for a landing with the board still upside down.
- **Lead with either foot on the same board.** Claude. In practice the rider can lead with the right foot in either stance. Keep the nose, sidecut, graphics, scoring and line of travel. Turn the boots and let the other hand reach. Before a heel grab take the rear arm out behind the hip while it is still high enough to miss the thigh.
- **Shape the nose beyond the running edge.** Claude. Measure the added area that pushes powder down from the mesh. Use the extra support only when that end leads. Check the nose above a glide and below a deep carve. Keep the original cutting edge and the same tail.
- **Give the tail less kick.** Claude. Keep the waist, running contacts and angles. Change the part of the tail beyond the running edge. It sits lower on a glide and offers a little less support in soft snow when ridden switch.
- **Keep loose snow on the same board.** Claude. The right lead foot turns the mesh in the rider's frame. Read the top, normals and coordinates in the board's frame before shading. Compare both lead feet above the same patch of snow, with the boots out of the picture.
- **Move both boots back by 18 mm.** Claude. Use the same binding spacing on the directional board. Put the boots, knees, bend, pressure samples and pivot of a press at the new positions. The shift in support tips the nose up in soft snow even with the tail first. Keep the four contact points in physical board order when the rider changes lead foot.
- **Let the nose bend further and the tail push back harder.** Claude. Apply directional flex to the loaded edge, the drawn deck and the work of extending the legs. Use the same board at rest. Keep the physics tied to the physical ends in switch. Check landing at the actual contact frame for each setup.
- **Seat the whole board on a firm piste.** Claude. A flat board could disappear in the 18 mm of travel under the rider. The track ended behind the leading foot. Pass the three planes of the bent base to the near snow mesh and press it down to 9 mm below the top sheet. Keep the steel in the snow. Release that dent in powder, in the air, in a fall, on a chair and on a rail. Compare the board before and after the snow pass at the same camera.
- **Check that a close view contains the board.** Claude. Aim at the nose and tail while the base is flat before the first turn. Turning had lowered two study cameras into the snow. Require part of the blue top sheet at the centre of each picture.
- **Choose the board and both feet before dropping in.** Claude. Keep the twin, left foot and duck stance as the first setup in practice. Show both angles over the actual outline with the nose to the right. Keep the setup independent of the starting line. Carry it through a retry. Load the panel only in practice and leave saved records alone.
- **Check each transition separately from getting through it.** Claude. Cover every pair of chunks found through twelve waves. Keep a cautious line through all of them with fences and falls. Keep the extra runs with recovery apart. Compare the original score and the whole readout at every ranked step, then replay on both judges.
- **Keep the top of a rail on its contact line.** Claude. A bend makes a nine metre model longer and scales its height too. Lower the feet by that height. Make the narrow strips on a box flush with its top. Check both ends and compare the pictures with just that pipe or box taken out.
- **Pack the approach to each rail on the full practice mountain.** Claude. On mountain 4242 the base could be 38 cm through the pipe before it reached the top. Match the two slopes with a cubic and leave room for the snow to give. Fold the legs as the tail leaves the end without lifting the rider's centre of mass. Check the drawn base at both ends. Keep the ranked ground and the short opening rail as they were.
- **Let a glancing pass run off the side of the pipe.** Claude. A near miss in practice could move the rider 18 cm sideways in one frame. Check for contact with the tilted nose and tail, redirect some forward speed and fold the legs over the side. The feet still meet the steel during a fall. Measure the drawn base against the tube and check that speed and height add up.
- **Look past the shoulder on the way onto a rail.** Claude. The jacket hid the pipe even on a clean approach. Follow the chord of the rail. Rise above a roll in the slope and leave room below the board. Compare the same frames without the pipe and without the rider, including a short landscape window with room for the Safari bars.
- **Mark the snow before a rail.** Claude. Use blue dye like the lip of a jump. Put two broken lines along the approach. Let the snow show through and let an edge scuff them. The strokes use the actual start and direction of the steel. They add no objects, draws or random calls.
- **Let the camera carry on through a landing.** Claude. Follow the speed of the target and let the springs take up the gap. Look a third of a second up the next rise. Leave room for both ends of a sideways board and for the helmet in a fall. The camera, bones and shade share a single pose. Leave the picture out when the server rides a recording.
- **Give a passing bird room to turn.** Claude. Keep the point the rider must reach and the points it pays. As a bird joins it banks clear of the helmet and the ends of the board. It keeps its speed through the first wing beat when it leaves. Its shadow follows the same path. Ease out the extra size of a distant bird as it approaches the lens. Check the flock in the chase view and from below a Japan grab.
- **Keep the ride clear between the hands.** Claude. Put the score and flock beside the line and call the trick on the other side. Save the middle for the rider and the way ahead. A lesson replaces the captions while it is on screen. Show lost birds in orange against indigo. A retry clears the flock before counting any loss.
- **Leave the middle of the title open.** Claude. Keep the orbit. Put the hints to the left on a phone. Keep the buttons with the logo on a wide screen and across from it when the screen is short. Check the rider and board at seven moments in each opening. Give the small trophy the same room under a thumb as the other buttons.
- **See both lines at 42 metres.** Claude. Turn the narrow view into the bend. Sight over the next rise on three paths and ease back down after it. Pass below the crossbeam and follow the rider past a trunk. Look over one shoulder in a jump and limit the turn to one radian per second through the landing. Keep the tail clear of warnings in landscape. Hang a red skirt between the rail supports. Give each foot a bright sleeve for a rider who comes straight at it. When a landing fills the view with spray, thin the clumps closest to the line from the lens to the rider. Check the snow and both openings in the view matrix. Then count pixels in the game with the foreground in place and with it hidden.
- **Close a round prop with one vertex at each pole.** Claude. A whole ring there wasted half its triangles. The red sleeves around the rail supports took the model to 642 triangles. Joining the caps and little snow banks with fans brings it back to 578, inside the original limit of 600.
- **Start the wake at the loaded edge.** Claude. Give the track, bank and spray one point of contact. The board can be on the next edge before the rider has crossed it. Throw snow across the slope from that edge. Let load and slip widen the mark and lift more snow. Use the same wind as the falling flakes and the speed of the lens for the blur. Thin older clumps near the rider and let ice chips break away from fresh powder. Keep the order and number of random draws that the judge uses.
- **Push loose snow aside before the front boot reaches it.** Claude. In shallow powder the tip could look broken off. Let the moving end of the bent base press a narrow path through the snow. Let snow gather at the sides and close over the tail. Follow the leading end even in switch. Use the same profile to light the little ridge. Leave loose snow untouched when the board carries no weight.
- **Trace the light on the same board.** Claude. Capture WebGL vertices after bending the board and clothing. Match the shape of the slope, the sun, the sky and the camera in Cycles. Feed the materials no shading from the game. Compare cloth, lens, steel, snow and sky in the same picture. Keep the offline render separate from the game and use the game for play and timing checks.
- **Keep crystals in the snow.** Claude. Changing distance used to throw away the pattern of crystals at 4, 8, 16 and 32 m. Let each facet turn bright only as it catches the sun. Keep its place when the camera moves. Filter distant grains together. Tile the ripples in the corduroy on the same 32 m grid.
- **Let the snow light the rider.** Claude. Blood samples the slope, shade and sky over a disc with a radius of two metres. Use the same light for the coat and the ground reflected in the goggles. A rough surface spreads that reflection. The steel edge reflects its own colour. Keep a little shade below the bindings. Keep the hour in charge of the exposure as the rider leaves the trees.
- **Put the sun on the right face of each ridge.** Claude. The comb rises with a sine. Its surface normal points against the gradient. Filter the comb before the grooves fall below two pixels. Use the same sky dome as the rider. Soften the boundary between light and shade without lifting the whole slope.
- **Expose the picture once, after the last flake.** Claude. Add snow and smooth the edges in linear light. Store the picture in four bytes per sample where packed float works. With neither float extension, let the hardware store sRGB with two stops for highlights. Apply exposure, white balance and the display curve just once. Let the dense part of a fan shade itself. Spread its light over the length of the streak.
- **Give the run a volcano of its own.** Claude. Blood makes the relief once. The cloud moves over it. The ridges stay put and the gullies follow the light. The [view across the valley](https://commons.wikimedia.org/wiki/File:2010-02.mt_yotei.jpg) guided the proportions and tree line. Each resort keeps its own surveyed horizon. Let the moon fade out before the light changes direction.
- **Let daylight through the wing tips.** Claude. Separate the flight feathers and bend the wing at the shoulder and wrist. Keep the dark leading edge and the white face clear against snow. Use the [underside in flight](https://news.mynavi.jp/article/20230705-wadai/) and [the outstretched wing](https://limo.media/articles/photo/113659) as references. Keep the flight path and the point the rider must reach.
- **Climb before crossing the line.** Claude. A bird joining the far wing could blot out the next flag. Rise clear alongside the rider, then cross overhead. Slow the last part of the turn and keep the chosen side until it ends. Check the flag in every frame from 48 to 38 metres and check the whole flight for a sudden stop.
- **Keep the same tree on approach.** Claude. Use the bent limbs and heavy tips of [the winter forest in Shiretoko](https://www.rinya.maff.go.jp/hokkaido/siretoko/blog/blog1112.html) as a guide. Grow each tree in Blood. Take the smaller twigs back to the same branches when the camera moves away. Use the distance to the foot of the tree, so looking around keeps the same shape. A low branch gives way at the shoulder. Keep a little clear space along the line of sight to the rider. The trunks and their place in the ride stay put.
- **Push powder to the sides of the cut.** Claude. In deep snow each short step was building a dam across the path of the next. Let the moving board leave a broad trough. Keep round dents for impacts. Build clumps over several samples of the snow mesh and read the slope of a raised lip across 15 cm. Keep the fine grain and the narrow mark on firm snow.
- **Stop a landing at the edge of the snow window.** Claude. The centre of another rider’s landing can be inside the 32 m window while its far lip is outside. Clip both channels to the ground still in the window before finding the texture coordinates. Keep the dent and the near side of the lip.
- **Let a submerged nose split the powder.** Claude. The cut can lie well below the surface on a pillow. Split the snow beside the leading foot at the height of the actual slope. Give the loaded side more of the spray. Space it by the distance ridden and take its variations from the slots in the drawing pool. Keep the rider visible through the grains, even in a deep lean.
- **Keep the torii still in the wind.** Claude. Set the posts into the curved beam through a collar. Keep the same 790 triangles as the gate comes closer. Use the [parts of a torii](https://www.nagano-jinjacho.jp/column/jinjya-yogo/kami/jinjya-kentiku.html) and the [red gates in Sapporo](https://www.visit-hokkaido.jp/spot/detail_11200.html) as guides. Put a snow crystal on the tablet. Let each lamp light the post beside it. Only the paper and the free end of each flag should flutter. Leave the line between the posts and the test for passing through alone.
- **Keep every cane as the rider comes closer.** Claude. A flat board used to take the place of three canes, and one rail disappeared. Use nine round faces and both rails at all three distances. The snow on the upper rail reaches the height used for the crossing. Each cane turns its round face to the eye in the picture and to the sun in the shadow. Allow for the slope of each panel when testing the view.
- **Shade the snow on a stone lantern.** Claude. Use the [stone lanterns in the snow at Hokkaido Shrine](https://moula.jp/articles/life/entry-6479.html) as a guide. Light the crescent, the round opening and the grilles from inside. Let the stone above them keep the snow cap in the colour of the sky. Check the back of the cap too.
- **Light the snow from both hanging lanterns.** Claude. Spread light over the snow from each fixture at its own height. Keep the stone base in shade. Let floodlights reach into the next two strips without a seam. Walk each row once per lamp and skip the columns outside its reach.
- **Light the rider from the lamps they pass.** Claude. Take the direction of each lamp at the height of the jacket. Keep the warm and white light separate at the end of the park. Add the colour of the snow to the light from below. The fox takes its own sample. On the resort maps this channel carries distance across a piste, so leave those values out.
- **Stand a farmhouse on the bank.** Claude. Use the [farmhouses at the Historical Village of Hokkaido](https://www.kaitaku.or.jp/about/) as a guide to the eaves, beams, sliding doors and screens. Set the sill from the snow at both jambs. Keep branches out of the eaves and leave every trunk outside the solid core in sight. Leave the collision shapes where they are. Let light out of windows and keep tree shadows on the roof.
- **Keep snow above the stone.** Claude. Give the rock its own ledge and turn the snow cap back into it. Sample grain at a whole number of repeats per 32 metres so it stays still on a long descent. Put two bands on the orange sleeve of a piste marker. Keep the whole rock, the shaft of the marker and the tiller of the piste basher in view when the camera turns.
- **Aim the floodlights across the run.** Claude. Use the [night skiing photos at Rusutsu](https://rusutsu.com/blog/142/) as a guide to how the light falls off behind the lamps. Keep the park light white and steady. Tilt four heads on a braced arm towards the snow. Shade the back of each hood and keep the orange pad in sight.
- **Keep texture and contact in the brightest pool.** Claude. Let the marks in the snow and the shade under each boot affect the light from the lamps. Follow the three planes of the board where it blocks the sky. Soften the shade under the tips and clear it as the board takes off. Check the park at night on the second lap.
- **Carry lamplight into the falling snow.** Claude. Let the spray and the flakes catch the light that reaches them. Keep the lamp on the other side of a wall or hood out of the picture. Blood gathers the lights while it shades the coat. It fades the last lamps before dropping them from the list. Only the snow in the air needs the list.
- **Park the piste basher on both tracks.** Claude. Fit a plane to four points under the tracks when the strip grows. Tilt the machine and its shadow together. Leave its place and the hit alone. The curved blade, tiller and cab take their proportions from [this machine](https://www.pistenbully.com/en/snow-groomers/600-polar-parkpro). Keep the compact body that fits beside the gates. Put the wheels, wipers and steel bars on the surfaces to stay within 520 triangles.
- **Keep the sparks clear of the rider.** Claude. At a gate send the sparks out from the two shoulders. Turn them across the line of travel. At the great gate keep all 24 and start them further apart. Each one leaves a short amber streak as it turns in the light. The birds and the fox still light up where the rider found them. This leaves the score, the bells and the sequence of random draws alone.
- **Check the Japanese carving position again.** Radu asked. Compare the duck stance, the linked turns and the other examples in the [riding plan](realism-plan.md#recheck-the-japanese-carving-position-before-the-final-comparisons). Check the whole edge change on each side before accepting the pose.
