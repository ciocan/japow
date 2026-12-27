# Finished Isola: design

27 December 2026. The second step after [the Rusutsu test](2026-12-27-rusutsu-test-design.md). Radu asked to go on with the rest after trying the test.

## What it adds

All of Mount Isola, from the summit down to the gondola base, with every lift running. The map grows from 2.0 by 1.5 km to 2.4 by 3.8 km. The new pistes are Isola Grand and its bypass, Steamboat A and B, Isola A to D and Furikozawa.

| Lift          | Seats | Length  | Speed   | An hour | Hood |
| ------------- | ----- | ------- | ------- | ------- | ---- |
| No.1 Quad     | 4     | 1,732 m | 4.0 m/s | 2,400   | yes  |
| No.2 Quad     | 4     | 1,421 m | 4.0 m/s | 2,400   | yes  |
| No.3 Quad     | 4     | 1,660 m | 4.0 m/s | 2,400   | yes  |
| No.4 Quad     | 4     | 1,140 m | 5.0 m/s | 2,400   | yes  |
| No.5 Pair     | 2     | 498 m   | 2.3 m/s | 1,028   | no   |
| Isola Gondola | 6     | 2,858 m | 5.0 m/s | 1,800   |      |

From [Japanese Wikipedia](https://ja.wikipedia.org/wiki/ルスツリゾート). A rider [timed](https://blog.ymsro.com/2018/03/Rusutsu-Lift-Gondola-time.html) the gondola at 12 min 30 s, so on the day it ran at about 4 m/s, and the game uses the timed ride. The same rider timed the No.1 Quad at 7 min 20 s.

## How

- **One map for the mountain.** Splitting it would put a seam across Steamboat and Isola Grand. The download grows from 3.4 to 4.6 MB, because each point is kept as the difference from its neighbours.
- **A list of lifts in the map file.** Each has its own speed, distance between chairs, cable, towers and stations. The module and the page run all of them with the code that runs the No.3 Quad now.
- **Three kinds of seat.** The hooded quad stays as it is. The pair is an open chair whose rope never slows down. The gondola is a cabin, and the rider's own is drawn without its walls so that you can see them.
- **After getting off,** the board turns towards the nearest piste, as it does at the top of the No.3 Quad.

## What it leaves out

Signs, restaurants and the hotel. East and West Mountain come next, each with its own design.

## How we know it works

- Each lift takes a rider who rolls in, needs as long as the real one within a tenth, and lets them ride off onto a piste.
- Each cable runs clear of the snow and the trees.
- The checks of inclines against the survey cover the new ground.
- The No.3 Quad and the pistes of the test stay as they were.
