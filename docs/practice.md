# Riding in practice

The second season adds `CONTACT` to the ordinary run. The two ends of the board take the same load and the hands must reach the same grab on the page and in the judge. Replays without that flag still use the first season. A local ride adds `TRAINING` and uses `RIDING` for fences, wear and falls. The test harness can use `PRACTICE` for a long descent with recovery. Neither training path produces a leaderboard recording.

The page asks for no ticket in practice. Blood discards the recording from the first step. The judge rejects every practice flag, even one used alone. Raw thumb positions have no rules attached. If someone copies them, the server can only replay the ordinary ride on the assigned mountain. `tests/board.test.ts` copies the inputs from the practice rail to a local daily mountain and checks the score on both lists.

## Controls in every mode

The page sends the same keys and gestures on every mountain. The left thumb steers. Move it 34 pixels up or down to press. Pull down to 78 pixels to brake. A brake holds both bindings down. It cannot bank the spring of a press or earn butter points. At walking speed a rider can step the board around, up to the grip the snow will hold.

The fourth byte of a recording still has two bits for the hold and six for the buttons. Hold 2 alone is a tail press. With the grab bit it is a brake. Grabs always use hold 1. B has its own bit while the key is held. Only the combined brake goes into the recording. The same bytes must give the same board load and the same result in the judge.

## Dev mode

Pause Practice, open Dev mode, turn on Show FPS and go back. Or open `/?practice&dev` to start with it on. Press G to switch it on or off while riding. T opens the report on pause or after a fall. C copies it. The game sends nothing from this counter. The report starts over with the next attempt or when you turn the counter back on.

The corner shows the last second, four times a second. FPS is the number of animation intervals divided by their total duration in seconds. Use the actual clock between browser callbacks. A pause and a return from another app start a fresh interval. A slow draw during the run counts in full, even if Blood shortened the step for the ride.

The report averages the whole attempt. For a target of 60 frames a second a frame takes 16.67 ms. Count intervals longer than 25 ms separately. That catches a jump to 33 ms and leaves room for small variations in the clock. It does not tell how often the screen presented a picture.

The slowest 30 frames are the lowest frame rate over 30 intervals in a row. A pause breaks the sequence. The copy also gives the longest stretch over 25 ms and a separate rate in deep snow. Count deep snow when the board is on the snow and sinks more than 18 cm. This includes the moment between turns when the rider comes up through the spray. Count the interval against the picture that started it.

Draws, triangles, resolution and detail describe the last picture. The copy groups frame rates by detail setting, starting with 0 for the most detail. It includes average CPU times for the update and for sending the drawing commands. Neither measures how long the GPU took. Run `bun test tests/frame-meter.test.ts` for known clocks and `node tools/browser/smoke.mjs frames` to exercise the counter, keys, touch and copying.

## Read the trace

Run `bun tools/browser/lines.ts /tmp/original.wasm` with the original build, then `bun tools/browser/forces.ts`. Each CSV in `tools/shots/lines/standard/` has a companion under `practice/` with the same controls. `forces.json` identifies both builds and the frames to inspect. Use the same input time for a replay and the same feature and entry speed to compare a changed line. After the paths diverge, a frame number alone does not match the terrain.

Positions are in metres, time in seconds and angles in radians. A positive turn is to the right as seen from behind. Gravity acts along negative Y. The ground falls toward negative Z. The nose stays the nose in switch.

- `x,y,z` follow the centre of the running surface. The camera, legs and board can move around it. `nose,front,rear,tail` are centreline clearances before the two end bones add flex. The contact tests use the bent mesh.
- `speed` includes the vertical component. The number on screen uses horizontal speed. `slip` is velocity across the path on the local tangent. `yaw` and the signed radius come from successive horizontal velocities. A blank radius is straight.
- `push` is the signal used by the pose. In the original ride it can go negative to hold the board down on a roll. `normal` measures available compressive support. All loads are divided by mass, in m/s². Energy is in J/kg.
- The four `rise` columns give the relief at the contact points relative to a tangent. `load` gives the reaction at the same four points. `boot` gives the two loads at the bindings. The original ride does not solve for these loads. Its trace shows the distribution that would support the existing ride.

## Long rides

Run `bun tools/browser/waves.ts /tmp/original.wasm` with the original build. Start nine mountains and the two special openings. In the first twelve waves these include all 56 pairs of consecutive chunks found by Blood over the 997 ordinary layouts and those two openings. The run has ten changes of setting, including the return to the bowl. The old gates game has nine zones and 25 transitions over its six orders.

Look in `tools/shots/waves/`. Each binary holds four bytes per step with the same rounding as the recorder. `rides.json` gives the seed, mode, frame numbers, speed, flock, points, airtime and rail contact. The cautious rider follows the wider line. The fast rider goes for birds and reacts three frames late. The erratic rider lags twelve frames and sometimes holds through a skid, changes edges late or jumps for a flip. In every ranked comparison the original rider chooses the inputs once for both builds.

`summary.json` keeps results with real falls separate from longer checks. When a fall ends a practice run, the long check starts over with recovery on so every part of the mountain still gets exercised. Crossing a fence there proves nothing about reaching the next gate in play. A bird by the pipe counts toward the risky line. Only time on the steel shows a slide.

## Board setup

Tap the board beside the starting line. The sun marks the nose. The angle under each foot is measured from straight across the board. A positive angle turns the toes toward the nose. Pick the foot that goes at the front. Try a twin with a duck stance for riding both ways, then try the powder board with both feet angled forward. Tap Use setup to see the rider in the new stance. Close with the cross or Escape to keep the previous setup.

The opening stays the same when you change boards. You keep the setup through a fall, Start over or a return to the title. Leaving practice or reloading resets it.

### Binding angles

Use the same 157 cm deck and 52 cm between the bindings. The original duck stance points both feet out about 15°. `FORWARD_STANCE` points both toward the nose, 27° at the front and 9° at the rear. These are comparison settings for this rider. See the [riding notes](riding-reference.md#forward-stance-technical-carving), [Yukikaze on the back foot](https://www.ykhokkaido.com/en/blog/carving-lab-11-duck-or-forward-stance/) and [Burton on binding angles](https://www.burton.com/en-nz/blogs/the-burton-blog/snowboard-stance-angles).

Select the lead foot with `RIGHT_FOOT`. Both angles follow it. The model has the left foot at positive x. Keep the nose leading and turn the rider and boots relative to the deck. A switch turn puts the tail first with both feet still in place. Measure the physical nose for pressure and flex. Mirror the reach for a grab, including the hand going behind the thigh for a Stalefish. The red sun stays by the nose.

The ankle follows the binding. Turn the rear knee in and open the hips a little. On a long heel edge with the front foot leading, let the shoulders follow through toward the nose after setting the edge. Keep the free hand clear of the legs and let the other brush the snow diagonally forward. Limit that turn of the shoulders in switch. The setting does not change the edge limit or give the board a different path by itself.

The soft pad bends at its new position. Check each quarter of the pad against the top sheet, then take the lower hull of each boot against the actual edge. On a plane the steel must get to the maximum roll of 1.222 radians before a toe or heel touches down. Check how far the snow yields in a separate test.

## Directional board

Change one thing at a time. Keep the 157 cm length, 52 cm between the boots, 251 mm waist, binding angles, edge limit and inputs. Measure the mesh at rest and over the snow in play. The [Gentemstick XY 157](https://gentemstick.com/products/26-27-xy-157) is a scale reference. [Jones](https://www.jonessnowboards.com/pages/how-to-understand-snowboard-width-waist-width-flex-and-sidecut) explains the roles of the two ends. Japow has its own outline.

- `POWDER_NOSE` widens the nose from 301 to 320 mm and adds 21 mm of rise. Only change the part beyond the 55.5 cm running contact. The length of steel cutting a firm piste stays the same.
- `TAPERED_TAIL` brings the maximum tail width down to 297 mm and lowers the kick by 7.5 mm. The tip rides lower in either direction. Only a switch turn puts this smaller shovel first. Try it with the wide nose to compare 23 mm of taper with the same width at either end.
- `SET_BACK` moves both boots 18 mm toward the tail. Fit the boots and bend at the new positions, 242 mm ahead of the waist and 278 mm behind it. The running ends stay put. Sum moments about the waist. Even with both feet equally loaded, the tail carries more. On a soft surface estimate the extra pitch from the travel and spacing of the snow springs. The same end rides higher in both directions.
- `DIRECTIONAL_FLEX` changes the bend after the shape and stance are set. [CASI, appendix 9](https://www.instructor-academy.com/uploads/downloads/CASI_RefGuide.pdf#page=185) describes the softer nose and stiffer tail. Use 0.76 and 1.14 times the original bending stiffness as game settings. Divide the moment at each boot by that end’s stiffness. The less bent of the two ends limits the arc. Check the same board at rest, in a low speed turn and at speed.

Measure the change in area facing the oncoming snow by summing the height change times the mean width between successive ribs. Do this once per setup. In powder use half the density times the square of the speed along the board, multiplied by that extra area, as an estimate of the change in support. Tip the board and use the cosine of the roll twice, once for the exposed area and once for the upward share. Cap the change at 22% of the weight. Apply it to the spring travel and account for the work of stiffening in the same way as leaving powder.

Use 75 kg with equipment and 80 kg/m³ as game settings. [Judson and Doesken](https://climate.colostate.edu/pdfs/Judson_Doesken_DensityFreshFallenSnow_BAMS.pdf) report a range for fresh snow in the US Rockies. [Research on ski and snowboard lift](https://pubmed.ncbi.nlm.nih.gov/16775556/) describes contributions from compressed grains and trapped air. The game uses one effective spring. It does not resolve pore pressure or measure the snow on a particular mountain.

Run `bun tools/browser/boards.ts` for the matched inputs. Each pair follows a deep edge or releases into a glide. Compare at the same tick while both boards are loaded in powder. The 30 Hz input eases off earlier to meet the shoulder. Keep outcomes in the CSV, including when a rider goes straight into a tree. Check speed and energy separately from the height of the leading end. A tip can come out on a glide and go under again during a slash.

## Board and snow

Measure at the ends of the running length, 55.5 cm from the waist, and under the binding centres, 26 cm to either side of the midpoint between the boots. Read the actual height field under the edge. For each cross section, a short spring can push up. Solve for heave and pitch so that the four forces sum to the support and give the requested moment about the waist. Drop a spring that would have to pull and solve again. The desired centre stays between the feet so two stations suffice. The boot loads give the same total and moment. The checks allow 0.001 m/s² and 0.001 m²/s² for rounding, under one part in 9,000 of gravity and its moment at one metre.

A [binding measurement study](https://www.jstage.jst.go.jp/article/sposun/26/2/26_2_233/_article/-char/en) distinguishes the reaction at the two feet from bending and twisting the board. A [study of snowboard sidecut](https://link.springer.com/article/10.1007/s12283-022-00380-7) looks at how the edge carries load along its length. Those are reasons to measure the quantities separately. The four springs are a game approximation. The values below are tuning choices. They are not measurements of a rider in a film.

At rest a section near one tip takes 14% of the support on firm snow and 27% in soft snow. The effective spring travel at one gravity goes from 18 to 160 mm. The intent shifts forward on entry and aft in deep snow. A press can bring the centre over a binding. The opposite boot still stays in the binding when it carries no load.

The native checks vary four heights independently, then the balance point, support and firmness. They also add a constant and a slope to the readings and turn the board round. The pressure must mirror. Absolute elevation and uniform pitch cannot move the load from one foot to the other.

## One step of the practice solver

Use metres, seconds and one unit of combined mass. A step takes at most 1/120 s and covers at most a quarter of a 50 cm cell at entry speed. The ankle and body responses are separate damped rotations. The edge can lead the change while the body finishes the previous turn.

First integrate quadratic wind resistance, then half of gravity. Rotate the tangent velocity around the snow normal, preserving its length. Shorten it for snow resistance and braking. Add the other half of gravity after moving with the mean velocity through the impulse. Gravity then trades height for kinetic energy exactly, up to rounding.

- The running edge widens by 24.5 mm in 60 cm. Its curvature at the waist gives a sidecut radius of 7.35 m. Tip it and bend it under load, with a lower limit of 4.2 m from the original ride. A light boot or unloaded end opens the arc. Compare the lateral force requested by the lean with both grip and the force for that minimum radius. Excess demand builds drift.
- The normal spring uses the average velocity during the step. The damper takes energy away. The spring can only return energy it has already taken in, even on a sudden change of snow. When comparing a preloaded board with an independent solver, give both springs the same initial compression energy. A separate test starts empty.
- When the board reaches firmer snow, the spring gets stiffer. Charge half the increase in stiffness times compression squared to motion along the snow. Limit the transfer to the work of climbing one metre in four. Otherwise the board could stay buried at powder depth or bounce back up for free. `rise_work` counts this transfer within the energy account. Leave it out of the sum below. The first contact after flight starts a fresh spring.
- On landing the legs absorb the inward speed above 1.6 m/s. At the hard spring rate of 545 per second squared this leaves under 7 cm of travel even without damping. Speed along the slope survives. Soft snow yields further. These are choices for the game.

Native tests compare one second of motion on flat snow, an incline and a circle with their analytic solutions. Positions and speeds must agree within 1 mm and 1 mm/s. At 19 m/s the chord error of the midpoint rule on the 13 m circle is under 0.3 mm for a second. Test left and right at five entry speeds. Check two seconds in free flight against a parabola. Separately use an explicit midpoint reference at half the step, across a 12 mm rut or rise one cell wide. Vary the starting offset, from rest up to 45 m/s. Allow a quarter of the relief in height and one firm rest travel per quarter second in vertical speed. Flat seams must stay within 0.01 mm/s of still.

## On the slope

The local switch runs the solver against the actual height field. Use the same approach on two edges, compare support under both boots, then use a climb, a hollow and the next landing. The four loads in a practice trace are those that acted in the last step. The four heights at the end of that step may already be different.

- `roll` is the edge angle requested by the ankles. `tilt` measures the drawn board. `drift` is the signed yaw away from the track. `demand`, `grip` and `lateral` are the requested, available and applied lateral accelerations. `cut` is the sidecut limit in metres. The actual path can turn more sharply under gravity.
- `compression` is perpendicular depth. The board may load up against a bank without first jumping. The legs absorb the inward speed above the limit in both cases. `knees` is the remaining part of that speed for the pose to take up. It decays over a tenth of a second. The impact in the solver is instantaneous.
- Sum kinetic, potential and stored energy. Add the accumulated losses to wind, snow, damper, brake, landing or bank impact and brushing a tree. Subtract the accumulated work from jumping and skating. This balance should stay constant on a ride. A rail or chair constrains the track separately and a fall switches to the tumble simulation. Restart the comparison across these boundaries.
- The trace check allows 0.02 J/kg per recorded interval, ten times the height rounding allowance at 2 km. It also checks the board stays at least 5 cm above the old 85 cm hard stop. In the 4242 recording the approach to a steep bank used to reach that stop. Use the four loads to turn the board and let the knees take the impact.
- Test the warning against the rider's current speed. The same timed response can miss a faster skid. The save, hold and yank tests react twelve frames after the new skid signal, with actual falls enabled. Keep the unaltered recording as a separate comparison.

## Leaving the snow

A jump needs pressure both at the start and at the end of the leg extension. Both the board and the hips must be out of a carve. Check on the request and all the way through the push. The board may reach 30 degrees of roll before the body reaches the 0.60 radians of lean that count towards a link. A tap or flick during a carve, brake, skid, fall or lift ride is lost. A press can start once the edge is clear. A rail still gives the rider something to push off. A flick is remembered only on a loaded step. Once the board lets go, a second jump or flick has no purchase. The landing prediction samples the terrain with wind and gravity. It does not update the launch momentum if the prediction changes.

The model keeps two angular momenta per kg, one for spin and one for flip. It treats the axes independently. It does not solve a complete rotating inertia tensor. The open inertias are 0.110 and 0.240 m². The latter is close to a uniform 1.70 m rod about its middle. For a planned rotation the tuck follows a squared sine. Its mean is one half. Its effect on inverse inertia peaks at a factor of 1.52 for spin and 1.78 for flip. A grab can close the body further. Neither can add momentum.

Check `spin_i × spin_rate` and `flip_i × flip_rate` against `yaw_l` and `pitch_l`. The two rates together are capped at 10.2 rad/s on release at full tuck. A short hop cannot fit a full flip. Speed through the air remains independent of the requested rotation. Test a late flick while the board is still in the top layer with zero pressure, a half turn, a full flip on a longer feature, a grab held into the snow and a failed off-axis landing.

### Turning the board under the shoulders

In the air, steer after a straight takeoff for a [shifty](https://www.fis-ski.com/DB/v2/tricks?discipline=FS&event=SS). The arms and trunk turn against the legs, then come back in line to land. There is no extra spin or change of path. A grab leaves only one arm free. Its reach limits the movement of the board.

`twist` is the angle of the board relative to the whole rider. Subtract `waist` to get the trunk angle. Add `sweep` to the trunk angle for the free arms. All three are relative to the yaw set at takeoff. The model splits the open yaw inertia of 0.110 m² per kg between legs and board (0.039), each free arm (0.015) and the trunk (the rest). A hand coming onto the edge transfers its share to the trunk. The weighted sum of the three angles must stay zero to float precision. These are tuning values for a 157 cm deck and hands up to 65 cm out. They do not measure an individual rider.

Check `tests/counter.test.ts` separately. It measures the projected board, shoulders and wrists. A tilted body and lag at the joints can move them away from the angles of the model. Compare a free jump, Indy and Japan with a reversal on the same line. At each step the centre from the bones should follow the same path.

## Tracking the rider

The load centre along the deck and the centre of mass serve different purposes. `com_x,com_y,com_z` estimate the latter from the final joints. `deck_x,deck_y,deck_z` follow the drawn deck. During flight `x,y,z` follow a translating reference set at takeoff. The centre of mass keeps its launch offset from that reference while the limbs and board move around it. As the board approaches the landing the knees reach down again.

The estimate assigns 6% to the board and boots, 20% to the pelvis, 28% to the trunk, 8% to the head, 14% to each leg and 5% to each arm. These are game weights. Reconstruct the centre separately from the matrices given to the renderer. At speed, sample at 240 Hz so the picture before takeoff really is the last grounded step. Require both the reconstructed mass point and its airborne path to agree to 1 mm. That allows for the slightly different unposed and solved limb lengths. A 14 cm limit on one step of deck movement allows the binding centre to move on a one metre arm at 10.2 rad/s and the legs to extend.

`joints.ts` also follows twenty points at 120 Hz in a frame moving with the ride. Record the speed of each point and how quickly its velocity changes. Reject a jump of half a shin in a picture or a change that large in the displacement between successive pictures. Check both recovery after a failed rotation and getting back on the edge after a wash-out. These are checks on continuity. They cannot establish that a pose looks right.

## Holding the edge

In practice the wrist has to reach the fitted grip within 4 mm. Both hand axes have to be within about 0.03 radians of the grip. The fingers can then curl under the edge with the thumb on top. Count only those steps in `held`. The usual 0.18 seconds still earns the grab. Holding too long can spoil a landing even if the glove missed the deck. Check the proxy against all the vertices of each glove at 240 Hz and inspect the five actual holds separately from the short attempt. Check the outside of the moving glove and sleeve against both legs from takeoff to landing. Include an early release and a late reach in a spin.

For a Japan grab, start a fresh touch on the right in the air. Slide up 38 pixels and keep holding. On a keyboard hold Shift and press Up in the air. The front hand goes around the front knee to the toe edge between the bindings. The legs fold back. Compare the [Snowboarder description](https://www.snowboarder.com/snowboarders/how-to-do-a-japan-grab-on-a-snowboard), [TransWorld grab directory](https://www.youtube.com/watch?v=jH76540wSqU) and [Board Archive lesson](https://www.youtube.com/watch?v=CzDjM7h_Fwo). This is one grab. It does not describe how people ride in Japan.

A change of grab starts a new clock. Time stops on release or when the rider starts to open a Japan a quarter second before the expected landing. Holding through the landing still risks a skid. Check the elbow outside the knee, wrist inside the front foot and fingers under the edge. On the way out check the sleeve and fingertips against the shin. The length of the swipe sets no extra rotation.

## From pressure to the drawn turn

Drive the board and its mark from the same ankle roll. Yaw already includes drift. Under the rider the hips move toward the centre of pressure and the outside part of each end bends with the moment about the nearer binding. In the air the legs draw up with the tuck. The trace shows this in `fore`, `flex_nose`, `flex_tail` and `fold`.

Test the first approach with each foot leading. Compare the drawn board normal with the edge used for grip. On the smooth part of the approach keep the 90th percentile below one degree of error. One degree at half the waist width is about 2 mm. Check the same toe, heel and upright contact bands as on the original piste, and check that the legs fold under load.

## Stopping on the survey

On a resort the hold is a brake. It sets the whole edge down. It cannot earn a butter on release. Neither mountain awards points. The trial solver stops the tangent motion through both halves of a step. At rest the downhill pull is balanced for the full step, so the static brake does no work. When comparing the render with the ground, include the 4 mm of rise at the waist of the board.

On each survey find six sustained approaches on pressed snow inclined 21 to 30 degrees. Coast for two seconds, brake for six and stay on the brake for ten more. Use the existing resort limits of 0.3 m/s stopped and 20 cm of movement during the hold. Check the balance between the two boots, release, and check the board gets moving again. The test starts from generated positions. It records no player locations.

## Side bank

Choose Side bank on the practice title. Stay in the middle to pass it by. Start right about six metres in to climb the bank. As the first bird comes up, change edges. Let the board run back toward the opening. The upper snow is softer. The flags trace its edge. Every route meets the same gate at 56 m. There is no extra multiplier.

The bank blends into the piste at both ends. Its rise across the slope is 4.15 m over 10.4 m. These are design dimensions. For a run down it, `rise` is the difference between the snow under the board and the middle of the piste at that moment. Entry speed is measured at 19 m. Count time more than 25 cm above the middle separately from time actually travelling uphill. Measure the return direction at 38 m and the offset at the gate. See the four CSVs and `poses.json` in `tools/shots/joints`. The inputs include each rounded frame time in seconds.

### On the surveys

Use the baked 2 m grids. Look for an open approach and a continuous rise to one side over 12 m across and 18 m down. Reject a single steep step. The two profiles in `tests/side-bank.ts` fit with room for a low and high return and a straight line. The one at Rusutsu rises to the left, the one at Hirafu to the right. Neither map is changed. These measurements describe the game. A winter bank may differ from the survey.

Start at rest 37 m above the middle of the profile. Ride into it with the same steering controller for all three lines. Record the speed 11 m before the middle and the return direction 11 m after it. Check the offset at 25 m and clearance from the nearest trunk all the way through. On the high line at 60 Hz the board rises 2.50 m above the centre at Rusutsu and 2.87 m at Hirafu. Only at Hirafu is it actually travelling uphill, for 0.45 s. The straight line and both turns keep contact at 60 and 120 Hz. The separate wider approach at Rusutsu hits a tree.

## Controls

All rides read the two thumbs separately. The left thumb steers. The right thumb taps for a straight jump. Ease off a carve first. A flick on the snow jumps and sets the direction of a spin or flip at once. There is no second push in the air. Hold through takeoff or touch again in the air to reach for the board. Let go before landing.

A flick must travel 26 to 30 CSS pixels within 155 ms. The distance on its main axis must be at least 2.2 times that on the other. A tap can move 12 pixels, or stray to 15 and finish within 9. A hold can jump at 120 ms within 3 pixels, at 180 ms within 6.5, or at 240 ms within 9. A release checks the last position too. The browser may have sent no movement in between. Cancel and pause clear the pending gesture.

Space jumps. J and L start a 180. I and K start a flip. Shift grabs. Up and Down press the nose and tail. Hold B or pull the left thumb down 78 pixels to brake. A script can test the separation of these commands. It cannot say how quickly a new player understands them.

## Nose and tail

Slide up on the left or hold Up to load the nose. Slide down or hold Down to load the tail. Move the thumb back 28 pixels to let go. A light brush earns nothing. A sustained press earns points on release after 0.7 seconds. A change of ends has to go through flat. On the real mountains down still brakes.

Both bindings are 26 cm from the centre of the stance. With even flex the free half lifts through 0.30 radians at full load. Take its rise out of the relief under the free boot and far end before solving the four reactions. The board bends across the mesh weights between 22 and 74 cm. Its lowest part lies about 12 cm beyond the binding. Use that point to seat the board. Let the legs absorb four fifths of the angle so the weight of the torso balances the lifted leg.

Reconstruct the centre of mass along the tangent from the joints. At steady load it must fall within 2 cm of the loaded binding. On the packed opening the low half can sink as far as twice the static compression, about 4 cm. The free half must clear the snow by at least 4 cm. Measure each in regular and switch, including the command that comes right after a jump.

## Rebound

Hold the press and jump. The nose gives a nollie, the tail an ollie. The jump and flick controls work as before. Let go to level out. A release on the snow without a jump still counts as a press.

The model treats the bend as a spring. The travel is the distance from the binding to the end of the running length, 29.5 cm on the centred stance, times the sine of the bend. The force is the difference between the two boot loads, limited to one gravity. Work by the legs stores half the force times that travel. This gives a ceiling of 0.428 J/kg for the centred stance. With the feet set back, the nose has 31.3 cm to bend and the tail 27.7 cm. A press that ends without a jump or loses contact transfers the unused work into damping.

With directional flex, model the legs and the loaded end in series. The legs have three times the reference stiffness. With the same stroke a spring of relative stiffness `k` bends through `4 / (3 + k)` times the original angle. At the reference stiffness use 90% of the available boot load. Scale this share with angle and stiffness. The stiffer end may use up to the whole load. Check the work returned once, released early or lost because the board left the ground.

The centre of pressure must travel at least 85% of the way from the middle of the stance to the loaded binding when the legs start extending. At release it must still be at least 70% of the way to that same binding. Allow a small shift as the rider rises. Add the remaining energy once along the snow normal. The readout includes `coiled` in `stored`. The amount already delivered, `rebound`, is part of the rider's motion. Counting it again as work would hide an energy gain.

Compare the same flat hop with both loaded jumps, an early release, a short push and a second tap in the air. Include every step from the approach through landing. Compare peak height and time off the snow at six rates from 30 to 240 Hz. Check the first knee movement after contact at 120 Hz too.

## From a press to the next edge

During a press slide the left thumb sideways, or hold left or right. Wait until the board is nearly round to let go. A butter keeps the loaded end in the snow while the board turns. A half turn takes you into switch. Release across the slope and the board skids. Ease off to save it. Hold on and it washes out.

The steering changes from tipping the edge to turning on the loaded foot. Friction slows the rotation. Estimate how much is left using the current angular speed divided by the braking rate of 15 per second. A release further than 0.44 radians from the nearest half turn starts a skid. This is the same tolerance as a jump landing. Confirm a butter when the board is within 0.14 radians, turning slower than 0.9 radians per second and both boots carry at least a quarter of the load. A jump, new press, skid or loss of support cancels it. Only the flock multiplies the award.

The sequence saved as `link` goes from a nollie to a tail press, butter, switch carve and next edge. `reverse` mirrors the turn. Compare the release with `shortfall`, `overturn` and `rush`. In the first two, the rider eases off. In the last the rider keeps pushing.

On the toe edge, measure the clothing against the actual snow. Hold each ankle in its binding. The knee can move around a circle fixed by the hip, ankle and both bone lengths. Let the rider reach further across the slope, then turn the knee out just enough to clear the snow. The motion carries through the next frame. The old ride still begins a fall from the original joints so that its board coordinates stay the same.

## From the ramp to the landing

Keep a flat base on the pipe. A 50-50 runs along it. A boardslide turns the board across it while the shoulders stay open toward the exit. Compare [Snowboard Addiction on the 50-50](https://snowboardaddiction.com/blogs/training-education/how-to-50-50-on-a-training-board), [their boardslide lesson](https://snowboardaddiction.com/en-gb/blogs/training-education/58592964-improve-your-backside-boardslides) and [the rail demonstration](https://www.youtube.com/watch?v=Zs17ykkm33c). The numbers below are game settings.

The ramp rises half a metre. The pipe is 11 cm across. Measure the sloping length as well as the nine metres on the map. A board arriving beside the pipe carries on past it. On top, pressure holds the base flat. Friction slows forward and sideways motion. The hips can move between the boots to balance over the steel. Too much speed across the pipe carries the board off the side.

On the full practice mountain, pack 23 metres of snow before the first support. Match the grade of the valley at the start and the plane of the pipe over the last two metres. Leave two centimetres for the snow to give under the board. Blend the sides into the existing slope. On mountain 4242 the rail is 807 metres down the run. Check the same approach on seven other bends, including one in a hollow where a straight extension would throw the board into the air.

A glancing approach can catch just the rim. Project the nose onto the slope before checking the width. Let the board deflect by up to about three degrees. Take the speed for this from its forward motion. A harder collision or losing balance during a slide ends the run. As the rider falls, the steel can still hold up a corner of the board. Test the distance of each moving edge from the tube, including after a fall.

Let gravity take the board off the end, or push off with the same leg extension as a jump. The remaining yaw comes from the legs and the turning trunk. Keep the legs folded while the tail clears the end. Count a slide once at a clean landing, after at least two metres. The board must stay within 15 degrees of straight or spend over 0.18 seconds within about 15 degrees of sideways. A crooked landing can still be saved, but loses the slide.

Run `bun test tests/rail.test.ts` at the six input rates. The tests cut through the drawn triangles of the base in the plane of the pipe. Check the nose on approach and the tail after leaving, as well as the boots, chest and mass while sliding. Inspect the nine `rail-*` recordings from `bun tools/browser/joints.ts`, including the bypass, the sideways fall and both ways to miss the landing.
