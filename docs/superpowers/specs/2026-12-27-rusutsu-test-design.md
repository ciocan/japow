# Rusutsu test design

27 December 2026. Radu approved this design the same day. The parts marked "agreed" came from Radu, and the rest are Claude's calls. The data check is done, and what it changed is marked "after the data check". Everything we found is in [rusutsu.md](../../resorts/rusutsu.md).

## What it is for

Radu wants a section of Japow where you ride real resorts: the same inclines, trees and shapes, with every lift in place and working. This document covers only the first test. It answers one question: does riding real terrain in Japow feel like the real place?

Agreed:

- Rusutsu comes first, because Radu has ridden there a few times and can tell whether it feels right. Grand Hirafu follows once Rusutsu is done well.
- It is as real as we can make it, and the player can ride the lifts up.

The test looks plain on purpose. Finished trees, stations, signs and huts come after it, once the ground and the riding are right.

## Where

The Isola No.3 Quad and the pistes of the Heavenly area below it, mainly Heavenly Ridge A. After the data check: Ridge A starts at the top of the No.4 Quad, so from the No.3 Quad you ride the top of Heavenly View first and then turn onto it.

| What               | Published figure                             | Source                                                                            |
| ------------------ | -------------------------------------------- | --------------------------------------------------------------------------------- |
| Isola No.3 Quad    | 1,660 m long, 4 m/s, 4 seats, 2,400 people/h | [Wikipedia](https://en.wikipedia.org/wiki/Rusutsu_Resort)                         |
| Its chairs         | Detachable, with a bubble                    | [skiresort.info](https://www.skiresort.info/ski-resort/rusutsu/ski-lifts/l96720/) |
| Heavenly Ridge A   | 1,250 m long, 30 degrees at the steepest     | [Rakuten Travel](https://travel.rakuten.co.jp/ski/20/course.html)                 |
| Top of Mount Isola | 994 m                                        | [Wikipedia](https://en.wikipedia.org/wiki/Rusutsu_Resort)                         |

Why here: one lift serves [four pistes](https://rusutsu.com/en/information/winter-open/), there is forest beside them, and it is far from the hotel, so there are few buildings to make.

"Run" already means one ride in [CONTEXT.md](../../../CONTEXT.md), so a named way down the mountain is a **piste** here.

## Approaches

| Way                                                       | Trade-off                                                                                                                                           |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bend the real slope into today's 80 m strip               | Quick, and the inclines would be real. But you could not turn back, stop, leave the piste or ride a lift                                            |
| Build the resorts in another engine, such as Three.js     | Large maps come easier. The rider, the snow and the feel of the ride would have to be made again                                                    |
| **A second kind of ground beside the first, in the game** | Recommended. Keeps the rider, snow, sound and camera. The ride needs a free heading, and the renderer needs square tiles and a cheaper far mountain |

Google's 3D maps are out, because [their terms](https://developers.google.com/maps/documentation/tile/policies) forbid extracting them or using them offline.

## What the player does

`?resort` in the address starts at the top of the Isola No.3 Quad. There is no score, no birds and no gates. A fall gets back up, as it already does in `PRACTICE` mode.

| Thumb | Action         | Result                                        |
| ----- | -------------- | --------------------------------------------- |
| Left  | Slide sideways | Steers, as today, but all the way round       |
| Left  | Pull down      | Brakes to a stop. Today this presses the tail |
| Right | Touch or flick | Jumps and tricks, as today                    |

- With no thumb down, the board turns toward the steepest way down under it.
- Speed comes from the slope and the snow. The settled speed of the main game is off.
- On the flat the rider skates at walking pace, unless braking.
- To take the lift, ride slowly into the bottom station. The rider sits down, and the chair leaves.
- The lift runs in real time, about 7 minutes at 4 m/s. A button skips to the top.
- The camera can look around on the lift.

## How it is built

### Map data

A script in `tools/resort/` downloads the sources, puts them in metres around one origin, and writes one file that the page loads only in this mode.

| Layer         | From                                                                                       | Used for                                    |
| ------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Heights       | The Geospatial Information Authority of Japan (GSI), 1 m laser grid                        | A 2 m grid of the area                      |
| Lift          | OpenStreetMap, carried on into the station buildings                                       | The line, the stations and 25 towers        |
| Pistes        | OpenStreetMap for the lines, the canopy map for the edges                                  | Where the snow is pressed and trees are cut |
| Trees         | [Meta and WRI's 1 m canopy heights](https://registry.opendata.aws/dataforgood-fb-forests/) | A tree at each peak, at its real height     |
| Kinds of tree | Vegetation map of the environment ministry                                                 | Birch, oak, fir or larch                    |
| Horizon       | GSI 10 m grid, thinned                                                                     | Mount Yotei and the hills around            |

The laser grid is bare ground in summer. The script fills small hollows as deep snow would, and smooths the pistes as a groomer would. It never changes an incline measured over 30 m by more than 1 degree.

### Game

- `game/hill.blood` is the new ground. It holds the 2 m grid and answers the same questions as `Ground`: height, slope and how pressed the snow is.
- `ride.blood` asks the hill for the way down instead of `valley_turn`. The limits on heading and the valley walls apply only to the old ground.
- The hill is drawn in square tiles, fine near the rider and coarse far away.
- The view now ends at 900 m. The hill and the horizon need several kilometres, drawn behind everything else.
- Trees stand as models up to about 330 m, as today. Beyond that the forest is a rough, darker layer on the hill.
- The lift is plain shapes: towers, a cable, two stations and chairs with bubbles. 2,400 people an hour on 4 seats is a chair every 6 seconds, so they hang 24 m apart.

## How we know it worked

1. Radu rides it on their phone and says what matches Rusutsu and what does not. This decides it.
2. The lift comes out within 3% of 1,660 m once it reaches into its stations, and both ends stand on the ground.
3. Heavenly Ridge A comes out within 10% of 1,250 m and within 1 degree of its published average of 14. After the data check: its steepest 30 m measure 24 degrees against 30 published. The survey wins, as agreed.
4. The summit is within 5 m of 994 m.
5. Pictures from the game, taken where the videos in [rusutsu.md](../../resorts/rusutsu.md) were, show the same shapes.
6. It holds 60 frames a second on Radu's phone.
7. `tools/parity.ts` finds no difference in the main game, so the leaderboard stays fair.

## Order of work

1. **Data check.** Done on 27 December. The 1 m grid covers all of Mount Isola, and the lift is mapped with its towers.
2. **Ground.** The hill, drawn and rideable.
3. **Riding.** Free heading, braking and skating.
4. **Lift.** Getting on, riding, skipping and getting off.
5. **Phone.** Radu tries it.

After that, one design each: a finished Isola, East Mountain, West Mountain with the hotel, then Grand Hirafu.

## Licences

- **GSI.** Its [questions page](https://www.gsi.go.jp/LAW/2930-qa.html) and [tools page](https://service.gsi.go.jp/onestop/judg_application/) suggest that a 3D map made from its height data needs an approval, which is free. We ask before anything goes public.
- **OpenStreetMap.** Its licence asks for credit, and probably for [sharing the map data we make from it](https://osmfoundation.org/wiki/Community_Guidelines/Produced_Work_-_Guideline).
- **Meta and WRI.** CC BY 4.0, with credit.
- **Vegetation map.** [Public Data License 1.0](https://www.biodic.go.jp/copyright/terms_of_service.html), with credit.
- **The resort.** No logos and no traced trail map. Whether we may use its name in public is a question for later.

Until these are settled, the map file stays out of git, because the repository is being opened, and the work stays off `main`, because every push to `main` goes live.

## Not part of this

Other lifts, finished models, signs, the hotel, night, other riders, weather, scores and recordings.

## Still open after the data check

- How far apart the trees really stand. The canopy map merges crowns that touch and finds too few. Radu can say how it feels to ride between them.
- How much snow smooths the road cuts and stream banks that the summer survey shows.
