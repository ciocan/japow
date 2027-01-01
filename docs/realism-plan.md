# Japow realism plan

Use this as the work order for the implementing agent. Radu wants the whole ride to look and feel as close as possible to real snowboarding in Japan, with the clarity of a snowboard film and sustained 60 fps on a phone. The agent builds, tests and revises each part until it meets the checks here. There is no deadline or review queue.

## How to run the work

1. Read [AGENTS.md](../AGENTS.md), [the language](../CONTEXT.md), [the design](game-design.md), [decisions](decisions.md), [the engine review](engine-review.md) and [the refactoring queue](refactoring.md). Use a feature branch. Save the original Git revision and both Wasm files. Preserve unrelated work. If the branch changes under you, recheck what changed before resuming.
2. Keep a local ledger under `tools/shots/`. One row per item below, with the build and file checksums, seed, recording, conditions, reference, hypothesis, test, before and after results, image paths, decision and next action. Use synthetic input and synthetic riders only. No identifying data. Keep evidence for both the original and the best accepted candidate. On resume, rerun stale checks and pick the first open dependency.
3. For each item build the smallest version that exercises it in the game. Change one variable, compare on identical input and inspect the actual frames. For a bug first write a failing test. Fix the cause, rerun the failing case, then rerun the affected suites. A timeout is inconclusive. Rerun its file alone. Keep the existing thresholds. Run the rides alone.
4. Advance only after showing the intended improvement and passing the checks below. Try another approach if the effect is invisible, wrong or too expensive. Keep the last good version when a candidate loses. A failed technique can be replaced. The outcome it served stays open. Do independent work while an input or a device is missing.
5. The agent makes the modeling, tuning and quality choices. No voting, manual sign-off or player panel is required for local development. Prove changes in Practice. Then promote the same controls and tricks to every ride. Radu chose a new season for the release with the new physics. Keep the two thumbs, the flock and exact replay on the new rules. Never use an experimental run for a real score. Follow repository permissions for Git, the season and going online. None of those operations is needed to build or test locally.

Track each requirement in one of four states. **Open** means work remains. **Retest** records a specific miss. **Blocked** names missing evidence and the next automatic check for it. **Verified** links the exact passing build and artifacts. A skipped case, software GPU, missing map or stale screenshot cannot prove a pass. Never declare the whole build verified with an open, blocked or failed requirement.

## Reference set

Use [the riding notes](riding-reference.md) as hypotheses where they infer angles. The video times below are places to look in edited films. They cannot establish exact joint angles or forces. Review the rhythm across several turns, as in the [JSBA criteria](https://www.jsba.or.jp/ajstc_site/ajstc32/regulations.html). Use [the AASI movement guide](https://thesnowpros.org/2021/01/8840/) and [the Japanese edging study](https://www.jstage.jst.go.jp/article/jskisciences/7/1/7_27/_article/-char/en) to separate pressure along the board, pressure across it, tilt, twist and pivot. Keep different styles distinct. A forward stance, a compact duck-stance turn and a relaxed powder line have different shapes.

| Clip                                                                                                                                                                                                               | Check in Japow                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| [RAMA at Togakushi, 0:15](https://www.youtube.com/watch?v=X4a4oUGdNMM&t=15s) and [MIRATORI, 0:06](https://www.youtube.com/watch?v=9vZfW5lICMc&t=6s)                                                                | Track across the slope, arm release, return over the board, compact change and next edge. Check toe, heel and switch.             |
| [Sugaya, 0:07](https://www.youtube.com/watch?v=2Yen-eUYhn4&t=7s) and [his stance interview](https://yukiyama-web.com/industrynews/stance-lab-library-07/)                                                          | Compare the forward hips and rear knee of +27°/+18° with the current +15°/−15° duck stance. Neither defines every rider.          |
| [Annupuri, 0:34](https://www.youtube.com/watch?v=wkVAvxuv-mw&t=34s), [Hokkaido, 1:24](https://www.youtube.com/watch?v=u08B6dIy-Ao&t=84s) and [Hakuba 47, 1:45](https://www.youtube.com/watch?v=Yf_LLL6U3Y0&t=105s) | A burst at a lip, quiet traverse, trailing cloud and high return from a bank. Check where the rider looks before the board turns. |
| [Yamamoto, 0:19](https://www.youtube.com/watch?v=LHnEHjh_5AU&t=19s), [ATV Japan, 1:09](https://www.youtube.com/watch?v=QxU0c2yLiE0&t=69s) and [Iwabuchi, 0:52](https://www.youtube.com/watch?v=lpeEjxilFEo&t=52s)  | Nose rebound, board turning under the shoulders on a rail, opening up before landing, absorption and ride away.                   |
| [Gentemtrips, 2:12](https://www.youtube.com/watch?v=fxjh6z8L-no&t=132s)                                                                                                                                            | Check how floodlights separate a dark sleeve, a thin board edge and lingering spray from a dark tree line.                        |

## Ordered work

### 1. Capture the baseline and the hard cases

Start from a recorded ride on the original build. Store rounded inputs, seed, mode, build, detail, camera, sample times and light. Replay those inputs on each candidate. Once recorded, never let an adaptive bot choose a different line for the comparison.

- Include seed 4242, the turn after 30 m, powder after 262 m, a grab and landing at the first qualifying jump of type 4, a flip, rail, skid, save and wash-out. Use 0.30, 0.50, 0.75 and 0.95 s holds at 85% and full steering. Include short and long links, both lead feet and both edges. At revision `6ca4f45`, five seeds reached 0.99 on the laid-out pose control after 0.95 s at 85%. This measures a pose value, not hand contact.
- Reserve different seeds and terrain for a final check. Cover dawn, backlight, flat cloud, snowfall and night. Capture full-size chase views, the side, front and rear. Save a continuous sequence around each transition. Add fixed light and a still camera when diagnosing shape. Exercise all jackets, detail changes, both resorts, the empty mountain and 36 nearby riders.
- Establish the distribution of run-to-run noise with the exact same build before comparing another build. Reject a harness that passes a missing pose, a frozen view, a mismatched build or a render with no rider. Keep these negative checks separate from the real game.

The first pictures show three places to check. At 844 × 390 the speed readout is very close to the tail when the rider runs straight. In the wide view the repeated ridges of the groomer and angular snow on the trees are conspicuous. In the powder sheet the white rim behind the boots can obscure the board. Compare the same frames again after the camera, surface and spray work.

### 2. Make one linked turn convincing

Start in `game/rig.blood`. Keep the paths of the feet, board and ride fixed. Separate board roll, hip movement, chest, gaze and arms. Let the legs fold under a quiet torso through fast links. Show a fuller rise after a long arc. Let the inside wrist release naturally. Keep the lead hand on the heel side and the trailing hand on the toe side where the existing contact tests expect them.

Reproduce the 54 steering trials with `bun tools/browser/turns.ts "$OUT/original.wasm"` in the isolated copy. Create `tools/shots/` first. The runner saves inputs, traces and a reference table there. Use 14 sweeps at 60 Hz with seven steering strengths on two surfaces. Add 40 sweeps at 120 Hz with five seeds, two strengths and four hold lengths. At 85% after 0.95 s on the five 120 Hz lines, lean first changed sign 23 samples after reversal. Vertical pelvis height above the board ranged from 0.20 to 0.43 m at the end of the hold, even with the same pose control value. Check the effect of slope and direction before interpreting that spread. These are diagnostic inputs. Run exact recording parity separately.

Compare the same recording with the original rig. Follow the glove gap, elbow separation, pelvis height, head travel and joint speed across the whole turn. Check the original and held-out lines for floating, sliding boots, snapping wrists, forced hand contact and an obscured exit. Keep `r.laid`, `r.squat`, control response, edge limit and random draws unchanged. Require exact replay parity before moving on.

#### Recheck the Japanese carving position before the final comparisons

Radu asked for another pass after seeing the rider in the game. Keep this item open until the position reads correctly from the chase camera and from beside the board.

- Compare the first ten seconds of the [Japanese duck carving lesson](https://www.youtube.com/shorts/kCKRg9C8apQ) with the linked turns at [1:20 in the opening film](https://www.youtube.com/watch?v=JiyfWLDrad8&t=80s). Check the other films in the [Carvers Connection discussion](https://carversconnection.com/community/videos/japanese-style-carving/) for differences in stance and timing. Keep the duck stance distinct from a forward stance and a laid-out turn.
- Follow both knees, the path of the hips along and across the board, the chest, gaze and inside glove. Check entry, pressure through the arc, release and the next edge on the heel and toe sides. Use the [five elements](https://www.ykhokkaido.com/en/blog/carving-lab-09-carving-fundamentals-five-elements/) to separate pressure, edging, rotation, lean and angulation. A hand may brush the snow when the body is low enough.
- Show a failing case in the current rig. Compare the same input before and after in Blood. Include short and long turns, regular and switch, both bindings, a slow traverse and a skid. Keep the boots planted, the knees apart and the exit visible. Repeat the contact, joint, replay and phone checks in the final light.

### 3. Prove the modeling workflow

Pin [Bloodshot](https://github.com/anomalyco/bloodshot) in a separate workspace. Read its own skill and check its toolchain against `package.blood`. At review it pinned Blood 0.0.23 and Japow pinned 0.0.25. Keep the renderer and any high-resolution assets used as references out of game downloads.

1. Produce a lit turntable of one boot, highback and strap. Export a [static GLB](https://github.com/anomalyco/bloodshot/blob/dev/src/geometry/io/glb_export.blood). Convert offline. Set metres, positive Z toward the toes, origin at the footbed, 52 cm between centres and a single transform into each foot. Validate winding, normals, contact, shadow and painted strap placement in Japow. Compare with the original 3,309 vertices and 6,648 triangles per boot and binding.
2. Try a sleeve across the clavicle, arm and forearm. Transfer weights to the existing rig. Carry the part, sky, looseness and bend room. Check the side of each arm. Look for an elbow collapsing in a grab, a cuff opening at the wrist or a seam sliding over a fold. Rebuild twice and compare the resulting geometry. Test rigid and deforming parts separately.
3. Choose per part using equal-screen-size game views, load cost and phone measurements. If conversion loses the benefit, reproduce the useful shapes in `game/rider.blood` and use Bloodshot for look development. If a toolchain is unavailable, keep improving the native model and record the missing comparison.
4. For motion capture, use only suitable original or licensed fixed-camera footage with the whole body visible. The [capture rig](https://github.com/anomalyco/bloodshot/blob/dev/scripts/performance/README.md) has 21 joints by default. Compare joint timing after retargeting. Reject hidden feet and drift. The board controls foot placement. Without suitable input use the reference sequence and procedural joint constraints. Report which path was used.

### 4. Finish the rider and equipment

Complete the whole silhouette at chase distance. Match a helmet to the head, seat the goggles and strap, give the mitts a thumb and give the jacket and pants enough volume to fold. Build seam lines, pockets, cuffs, fabric grain and restrained wear into the material. Distinguish the board's edge, base and sidewall. Make the boots fill the bindings. Keep the nose, tail, contact shadow and track in agreement through flex. Check the original graphics and all 16 jackets against bright and dark snow.

Keep the 22 bones, three influences per vertex, 15 floats per vertex and 80-byte live pose compatible. Check the skin in deep flexion, tuck, extension, switch, grab, fall, rail and chair poses. Reject inverted joints, detached kit, changing limb lengths, mismatched shadows, gaps or repeated intersections. Use the same tests on the remote pose after encoding, interpolation and decoding. Test a crowd at each model transition, both ways. Pixel differences in a close crop alone cannot justify extra work on the phone.

| Existing model | Vertices | Triangles |
| -------------- | -------: | --------: |
| Player         |   33,150 |    65,902 |
| Nearby         |   11,642 |    23,297 |
| Middle         |    3,897 |     7,650 |
| Distant        |    1,872 |     3,544 |

Keep the player below 40,000 vertices and 80,000 triangles. Compare raw buffer size with the current 2,384,412 bytes and measure downloads separately. Preserve batching. Reallocate geometry from hidden surfaces before growing the mesh.

### 5. Couple the board, rider and snow

Keep the recorded ride authoritative. Build diagnostics first in a test harness. First try new dynamics in Blood on an unranked run. Require a second test with normal obstacles, wear and falls enabled. In the existing practice mode fences do not stop the rider and falls end in recovery. It cannot certify the new physics on its own.

| Work in order                                                                                                                                                | Test on a fixed course and on unseen lines                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resolve boot loads, centre of mass, inclination, angulation and edge roll separately. Sample the contact patch at the nose, feet and tail.                   | Log edge, load, slip, speed, radius and acceleration through entry, apex, release and the next edge. Mirror the course and inputs. Reverse the lead foot. Explain asymmetry before keeping it.                                |
| Fit a limited sidecut and flex model to the carved arc. Allow drift when the required lateral force exceeds grip. Model pressure release over a crest.       | Check a clean carve, feathered skid, save, wash-out and an edge catch. Test the same radius at several speeds. Check that the warning still precedes a recoverable loss of grip.                                              |
| Project gravity onto the slope. Account for drag, snow resistance, braking and work by the rider. Spread support in powder and move the load fore and aft.   | Coast, brake and ride a rut across hardpack, soft snow, a bank, a lip and a hollow. Account for changes in kinetic, potential and stored flex energy. No bounce from a flat seam or lift from an unloaded board.              |
| Apply takeoff impulse only at contact. Preserve angular momentum in flight as the rider tucks or opens. Absorb speed normal to the landing through the legs. | Compare equal jumps onto flat and sloped landings. Track the board and the centre of mass separately. Test early, clean and late release, incomplete rotation and an off-axis landing. No midair steering of the flight path. |
| Integrate the pose from step 2 with measured pressure.                                                                                                       | The rider looks toward the next line, compresses into load and extends into release. Check joint speed and acceleration across every state change, including a failed landing and getting up.                                 |

Retain the current [physics tests](../tests/physics.test.ts). For each turn group they require over 30 samples and a median of `speed × heading rate / (9.81 × tan(lean))` within 15% of one. This is a screening check. On a bank use the local normal, gravity and contact forces. Check the existing flight limits of 9.81 ± 0.7 m/s² for median downward acceleration and below 0.05 rad/s for median path bend. Keep unexplained energy gain below 3% in its existing test. Keep [contact](../tests/contact.test.ts) within its part-specific bands and time off snow below 2% in each carve test.

Add analytic cases for a flat glide, constant incline, circular arc and ballistic flight. Halve the step in a separate reference solver to check convergence. Compare that solver with the fixed game step, including near zero speed and a fast crossing of a narrow feature. Check finite state, bounded impulses and no tunnelling. Calibrate on one set of lines and freeze the tolerances before evaluating the held-out set. Derive new limits from geometry, sampling error or a documented source. Avoid treating a film frame as a force measurement.

### 6. Give each line a purpose

Keep edge control central. Test the full sequence from the title through a fall, retry and the next run. Reuse the two thumbs and keyboard. Resolve gesture conflicts before introducing another command.

1. Ride an isolated side bank low and high. Keep a safe bypass. Measure entry speed, height, time above the fall line, return direction and the next reachable gap. Include a missed return. Try the same line on real terrain only where the survey resolves it. Keep [Rusutsu](https://rusutsu.com/en/blog/032/) and Hirafu unscored.
2. Load the nose, rebound into a nollie, then connect a press, butter, switch carve and next edge. Add a grab with a distinct reach. Check entry, balance, board contact and release in a straight slide, boardslide and rail exit. Separate free-arm counterrotation from the board. Verify each success and each failure independently.
3. Compare the duck stance with the forward stance on the same 157 cm board. Then change nose, tail, setback and flex one at a time for a directional board. Test both lead feet, deep snow and switch. Recheck boot clearance and snow contact.
4. Save positive recordings for each move. Save nearby negative cases for neutral jumps, ordinary turns, the resort brake, lift controls and accidental drags. Vary timing by frames, input position, speed and touch sampling. Require all intentional fixtures to trigger the right move and all negative fixtures to stay clear. Report success and accidental activation rates on separate noisy inputs. A perfect scripted route cannot prove that people find the move intuitive.
5. Check every zone and transition with cautious, fast and erratic inputs. Record viable lines, falls by cause, speed and flock. Keep one multiplier, four distinct falls and a recoverable skid. Compare the original leaderboard path at every checkpoint. Prove an experimental recording cannot enter it.

### 7. Make the snow, light and camera agree

- **Snow.** Use contact, slip, speed, load, surface, edge swap and wind to drive the cut, displaced lip, clumps, airborne crystals and lingering mist. Packed snow takes a thin mark. A powder slash throws a fan from the loaded edge. A quiet traverse leaves a light wake. Link the track, shadow and spray to the same contact. Clear the next gap and let the cloud remain behind. Test a full pool, expired slots, wraparound, teleports, other riders and a paused frame.
- **Light and materials.** Render offline studies of the same original model, terrain, lens and sun. Compare them with actual WebGL2 frames. Separate direct light from soft sky fill, snow bounce, contact shadows and distance haze. Test grazing highlights, soft blue shade, snow grain that stays put, dark fabric, goggle reflections and wet hard surfaces. Preserve snow texture across bright and shadowed slopes. Keep exposure stable at a forest exit. Limit bloom to sources that warrant it. Work in linear light and apply the display transform once. Compare snow, sky, fabric, glass and steel swatches in the same frame before grading the whole scene. Check the darkest jacket against shaded trees and a white bird against sunlit snow.
- **Place.** Give the trees, snow pillows, banks, buildings, chairs and stations distinct scale and accumulation. Test an overcast glade, clear summit, backlit spray and floodlit park. Check signs, cables, occupancy, approach and exit from each lift on both mountains. Use the [resort source notes](resorts/) before editing a map. Keep resort assets out of the main run.
- **Ride a lift.** Shape the chairs, cabins, towers and stations in Baku. Use Bloodshot for lighting studies. Use the same shapes in the game and check their cost from far away. Compare [Isola](https://www.skiresort.info/ski-resort/rusutsu/ski-lifts/l96717/), [Ace](https://rhythmjapan.com/our-stories/grand-hirafu-renovations) and the [Family quad](https://www.nisekocentral.com/blog/new-ace-family-quad-lift-now-open). Check moving seats, restraints, doors and handholds with other riders on board. Follow the [skating lesson](https://www.orion-tour.co.jp/ski/navi/articles/howto/4538) and the [lift demonstration](https://www.orion-tour.co.jp/ski/news/skinavi/6263/). Match the [loading mark and the ramp](riding-reference.md#lifts). Approach slowly. Release the rear boot, push on snow, coast to the line and wait for an actual seat. Watch the arriving chair, sit, stand on the exit and clear the ramp before strapping in. On a gondola free both boots and put the board away. Test missed chairs, downhill trips, passes by the queue, transfers and skips.
- **Passenger area.** Mark a route for skating to the chairs and walking to a gondola. Keep a free rider outside the station walls, staff rooms and return line. Try the sides, the back, a fast diagonal approach and a jump. Check the queue, the ramp and the way back onto the snow at both ends of each lift.
- **Baggy kit.** Follow the three [clothing clips](riding-reference.md#baggy-fit). Redraw the sleeves, jacket, trousers, pockets and folds around the boot. Inspect the shape standing, pushing, sitting on each kind of lift, carving low and holding a grab. Repeat the checks for joints, cuffs, distant models and all jacket colours.
- **Braking.** Watch a [stop on each edge](riding-reference.md#stops). Turn the board across the track. Check the change of pressure, the two stances, which edge throws snow, the distance to a stop and the first turn away. Test the B key, a long pull, both lead feet, packed snow and powder.
- **Conflicting moves.** Test both edges on every mountain. Reject a jump, spin or flip from a carve, even if the board comes flat again in the next frame. Try opposing inputs, braking, skids, falls, pressing, rails, seats and ramps. A new tap after release has to work. A lip may still send the rider into the air.
- **Menu keys.** Exercise each visible shortcut, Back, a name in progress, selection, a held key and a dialog over the title. Check a touch screen both with a keyboard and without one.
- **Every way to ride.** Use one set of keys and gestures on the regular and daily mountains, in Practice, at both resorts and on the earlier courses. Test presses and braking separately. Match scored grabs and switch landings to the server replay. Keep the optional starts and board setups in Practice. Verify that neither Practice nor a resort submits a score. Start season two with the release and keep old scores separate.
- **Keyboard.** Ride through every route with the mouse out of reach. Include the leaderboard, name entry, jacket, board setup, help, links, sound, pause, restart, the resort view, selecting a name or a point on the mountain, reading the small map, skipping the lift and leaving the mountain. Check focus, return from dialogs, scrolling on short screens, held keys, typed letters and browser shortcuts.
- **Camera and design.** Compare a stable chase view with restrained anticipation of the line and landing. Measure horizon roll, camera acceleration, obstruction and first visibility of the next gap. Keep the camera out of the ground, trees and rider. Inspect text, contrast, safe areas, orientation changes, thumb clearance, warnings and retry. Keep cinematic framing for playback where it would hide a hazard in play.
- **Sound and touch.** Match cut, chatter, scrub, powder, wind, rail, takeoff, impact and recovery to the same events. Test levels, peaks, panning, abrupt repeats, mute, pause, resume and unavailable haptics. Keep any feedback optional. Preserve the edge warning and failure cues in silence.

Revisit the earlier rider and physics fixtures in the final lighting with all effects active. Reject glitter, popping detail, ghost trails, clipped whites, detached shadows, camera kicks and a spray wall hiding the line. Never substitute an offline render for the game frame under test.

### 8. Prove image quality and performance together

Use a playback script to render the approved inputs with score and diagnostics hidden. Save clips, frame numbers, contact sheets and the matching physics trace. Have the script shuffle clip order and withhold the build labels until the agent has recorded its observations. Repeat in reverse order. Include a pair of identical clips. If the agent reports a meaningful difference on that pair, discard the comparison and diagnose the capture or review method.

| Test                        | Evidence needed                                                                                                                                                                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Readability at normal speed | Identify next edge, load and release, skid or carve, grab contact, landing readiness and next rideable gap before revealing the trace. Record the first frame where each is clear. Fail on any lost warning or hidden decision.                                                                      |
| Motion at reduced speed     | Follow joints, board, shadow and snow through the frames on both sides of each event. Plot path, contact gap, joint velocities and camera motion. Reject a single impossible frame even if the average improves.                                                                                     |
| Shape and lighting          | Match camera, scale and light to the reference study. Compare silhouette, projected board length, highlight clipping, shadow separation and contrast at the next obstacle. Check consecutive frames with the camera fixed and moving. Isolate geometry, material, light and camera to locate a miss. |
| Perceptual improvement      | Name the specific defect before each trial. Keep the change only when it resolves that defect in the chase view and on unseen lines, without a new one. If the choice reverses on a swap, inspect the discrepancy. Prefer the simpler version on a genuine tie.                                      |

Use an identical recording and camera for visual comparisons. For changed dynamics also compare at the same event, speed and terrain. Keep both versions of that comparison. Automated inspection can detect many defects. It cannot certify indistinguishability from film or how real players will feel.

**Run on hardware.** On each supported phone class, including the slowest supported iPhone, use a physical device with Safari in portrait and landscape. Record model, OS, browser, pixel dimensions, detail level and thermal conditions without identifiers. Use a connected local test device when available. Run baseline and candidate in alternating order from cold load to a stable warm state. Repeat each case at least three times. Continue while the frame distribution, detail or device heat is still changing. Include loading, the worst powder and tree views, a jump, a rail, night, each summit, lifts and 36 riders with and without names.

- Target 60 presented frames per second on a 60 Hz display, about 16.67 ms per frame. Count missed refreshes, longest stalls and consecutive misses as well as median, p95 and p99. Keep a separate trace for the warmest interval and each expensive scene. Measure presentation with device tooling where available. Animation callback intervals and desktop draw throughput are diagnostics only.
- Check command-to-picture delay, memory growth, Wasm size, bytes fetched, build time on entry, draw calls, triangles, upload bytes and CPU and GPU cost by pass. Track the selected detail and resolution with every sample. Require no sustained loss of cadence, recurring hitch, runaway memory, context loss or reduction in image quality to hide cost. Compare changes against repeated baseline noise. A baseline that misses the target must improve before the phone passes.
- Diagnose the limiting step with one pass disabled at a time. Batch draws, cull whole groups, reduce overdraw, reuse buffers and simplify distant geometry before taking detail from the rider. Recheck contact, readability, shadows, motion and silhouettes after each saving. Keep the highest verified quality at each device level.
- Put repeated simulation and geometry work in Blood. Keep event delivery, WebGL2 submission and browser interfaces in the page. Keep React off the frame path. Follow the [Blood package review](blood-packages.md). Compare a WebGPU proposal only on an identified bottleneck. Require correct visibility, blending, depth, indirect counts, device-loss recovery and a full-scene gain on the same phone, without a blocking readback. Keep the WebGL2 path working.
- If hardware is unavailable, complete the simulator and desktop checks. Label physical cadence, thermals, touch latency and haptics **blocked** until measured. Do not treat skipped tests as evidence.

#### Compare the light one change at a time

Radu asked for a page with a before and after for each of the twelve effects. Match the camera, light, pose and moment. Keep the numbers from the list. Let a thumb or the keyboard move between the two pictures and inspect the same detail. Keep the pictures and clips out of the game's download. Mark the two shots made for film.

1. Break up flat snow and timber with grain and wind marks at more than one scale.
2. Light the small ridges across the snow. Let the detail fade with distance before it flickers.
3. Give packed snow, ice, steel and cloth different highlights. Read the surface in shade too.
4. Darken the places hidden from the sky under bindings, around the seat and at the base of walls.
5. Light two layers of cloud. Carry the time of day through to the surfaces below.
6. Keep the shadow tight at a point of contact. Soften it as the gap grows.
7. For film, reflect the hills in the lake from a second camera. Break the reflection with ripples.
8. Let sunlight through thin snow and the tips of the branches.
9. Carry the fine spray in the wind. Keep the heavy chips close to the track.
10. Look for shafts of low sun where the trees break up the mist. Test their cost on the phone view.
11. For film, take several samples through a moving shot. Keep the rider legible. Leave the landing sharp in play.
12. Hold detail in bright snow and in the cool side of a turn as the light warms.

Time each change against its parent on the same scenes. Check the effect in motion. Keep the cost of the two film shots off the riding path. Recheck the full ride with the changes together.

## How to verify each build

Run `python3 tools/browser/rehearse.py` from a checkout with dependencies installed. Set `JAPOW_BASE` to the original Git revision before the first change. It defaults to `HEAD` for the first run. Install Playwright where Node can resolve it, or set `NODE_PATH` to an external `node_modules` folder. Use a current Chrome, Rust 1.95 or newer, and Xcode with an iPhone 14 simulator runtime for Safari. The runner takes a private snapshot, skips ignored files, keeps results outside the checkout and never publishes. Run only on a trusted checkout. Its report covers local tests only. Use the following sequence for targeted checks or when working directly in the repository. The agent must also build the new physics fixtures, synchronized clips, comparison metrics and device traces above.

For a second season check, set `JAPOW_PREVIOUS` to an accepted second season revision with the same ride and events. Set `JAPOW_GEAR` to the GLB for the [equipment comparison](../tools/model/README.md). The converter reads the original rider from revision `6ca4f45` even when `JAPOW_BASE` is newer. Set `JAPOW_BLENDER` to the Blender executable for the five Cycles renders. Use `JAPOW_PROFILE=1` for the extra three rounds of the [Chrome comparison](../README.md#tests). Run that comparison alone on a Mac with hardware acceleration. Set `JAPOW_BASE=6ca4f45` to compare with the original ride and recordings.

The local report gives seconds for each job and separate results for every browser check. It includes the lake and shutter pictures, the cue for each thumb or key, the stops by each lift and the score from each local judge. The score check reads only the rehearsal's own temporary storage. It checks every packed recording and reports counts. A missing recording, a second score correction, or a judge that keeps the false score fails the rehearsal.

1. Work locally in an isolated copy with disposable storage. Keep the reference revision in `BASE` and an evidence directory outside the copy in `OUT`. Set both once. Use the pinned tools. Run `blood guide` before editing Blood. Keep the generated Wasm with the source that built it. Compare each candidate with the original and the last accepted build.

   ```sh
   git show "$BASE:src/engine/japow.wasm" > "$OUT/original.wasm"
   git show "$BASE:src/engine/resort.wasm" > "$OUT/original-resort.wasm"
   bun run wasm
   bun tools/parity.ts "$OUT/original.wasm" src/engine/japow.wasm
   bun fmt
   bun run verify
   ```

   Use exact parity for unchanged rides. Preserve a replay of the first season and verify the new season against its own judge. Add repeatability tests for any new unranked route. Recheck frame offsets, chair positions, random consumption and browser versus server replay. Use a separate deterministic source for visual variation. Never spend an extra `g.rand()` on detail. Check [the protocol](../live/PROTOCOL.md) before touching either end of the live link. If changing Rust, run `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` in `live/`. Regenerate and check the examples for a message change.

2. Use Node with Playwright and local Chrome. An existing external install works via `NODE_PATH`. Record the versions. Use `bun run db` for the **local** database. Start `bun dev` on port 4173 and `cargo run --locked` from `live/` on loopback. Set `LIVE_ORIGINS=http://localhost:4173` on that local server. Run one suite at a time. Keep public services out of the test.

   ```sh
   node tools/browser/smoke.mjs pose engine work together run ranked
   node tools/browser/smoke.mjs about updates long
   node tools/browser/smoke.mjs gpu compute
   node tools/browser/smoke.mjs play edge course resort tour
   ```

   `pose` requires six sheets, five moments and three cameras. It rejects blank and adjacent duplicate frames. `engine` checks 45 views at 390 × 844, 844 × 390, 390 × 699, 844 × 280 and 1440 × 900. `work` checks rendering counters alone and in a crowd. `together` needs two local clients on both resorts. `run` covers an end screen when the browser check is blocked. `ranked` repeats it with Cloudflare's test site and a fresh local database. `updates` opens the last season, retries a lost connection and returns to the game. `long` draws 20,000 frames. The last group uses two thumbs, deliberately loses an edge, plays the greybox and main course, closes a lap by lift and takes a picture of each required move and zone. A missing adapter or software renderer cannot pass a hardware check. Inspect the screenshots under the reported `tools/shots/smoke-*` directory. Every invocation keeps its own `results.json`.

3. On macOS, use a fresh iPhone simulator. Run `bash tools/browser/ios/run.sh /path/to/isolated-copy` against the same private dev server. It temporarily adds two local probes to `public/` and removes them before the preview. Check Safari with the bars open, including its shorter landscape viewport. Test portrait, landscape and actual simulator touch input. Check title, run, pause, resume, both edges of a carve and both changes between them, both overviews, rides, another rider, boarding and leaving a lift. Reject page errors, overlaps, missing geometry and WebGL loss. Exercise two thumbs together, backgrounding, resume and rotation during a ride as additional tests. Keep screenshots. Remove only the test device created by this run.

4. Stop the dev server before using port 4173 for `bun run preview --host 127.0.0.1`. Run the following against the production bundle with local bindings. Verify the archived module matches the exact ride bytes. Check lazy loading on entry and release of resources on exit.

   ```sh
   node tools/browser/smoke.mjs production board stats
   ```

   Allow Cloudflare's test site for these checks. Verify saving, reloading, a false score, a missing server and retry. Check that stats stop when the player turns them off. Keep earlier scores and Practice results out of the stats. Never write to the real leaderboard. Stop local services when done. Keep a report with all failures, retries, differences from the original and untested hardware.

## Definition of done

Repeat the complete suite from a clean build with unseen recordings. Verify the final files match the evidence. Revisit any earlier result invalidated by a later change. Resolve every open defect in the agreed scope. A green build alone cannot close a visual or physics requirement. Leave the branch ready for review with matched game clips, measurements, the exact commands, the chosen alternatives and remaining uncertainties.

Publishing is separate. Radu approved a new season when this work goes live. Committing, pushing, merging and deploying require their own instructions. Keep local work moving without any of those actions.
