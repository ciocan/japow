# Grand Hirafu: design

27 December 2026. The second real resort, after [Rusutsu](2026-12-27-rusutsu-test-design.md). Radu asked for it once Rusutsu was live.

## What it adds

Grand Hirafu in Niseko, from the town of Hirafu at 258 m to the summit of Mount Niseko Annupuri at 1,308 m, with its nine lifts running. The highest lift ends at 1,181 m. Above it you can start from any place, as on Rusutsu. It opens at `/hirafu`, and its card on `/resorts` gets a button in place of "Coming soon".

The map is about 4.2 by 3 km, less than half the area of Rusutsu's.

| Lift              | Seats | Published | Measured | Climb | Ride  | Hood |
| ----------------- | ----- | --------- | -------- | ----- | ----- | ---- |
| Ace Gondola       | 10    | 1,677 m   | 1,685 m  | 497 m | 5 min |      |
| King Gondola      | 8     | 1,878 m   | 1,855 m  | 454 m | 6 min |      |
| King No.3 Six     | 6     | 1,358 m   | 1,360 m  | 307 m | 5 min | yes  |
| Ace No.3 Quad     | 4     | 881 m     | 881 m    | 168 m |       | yes  |
| Ace Family Quad   | 4     | 841 m     | 849 m    | 119 m | 3 min | ?    |
| Ace No.4 Pair     | 2     | 722 m     | 710 m    | 206 m | 5 min | ?    |
| King Holiday Pair | 2     | 669 m     | 673 m    | 133 m | 6 min | ?    |
| Swinging Monkey   | 2     | 530 m     | 526 m    | 157 m | 4 min | ?    |
| King No.4 Single  | 1     | 526 m     | 522 m    | 151 m | 4 min | ?    |

Lengths and times are from [Niseko United's map page](https://www.niseko.ne.jp/ja/map/grand-hirafu/). Measured lengths and climbs join the lift ends in OpenStreetMap on the survey agency's 10 m heights. A question mark means that photos have to answer it.

The Ace No.3 was a pair until last winter. It is now [a hooded quad at about twice the speed](https://en.grand-hirafu.jp/news/a3-renewal/), with chairs from the old King No.3. The game gets the new one. Its ride time is not published yet.

The map page also lists the King No.1 Pair and the Ace No.1 Pair. They are not in the resort's own count of two gondolas and seven lifts, nor in OpenStreetMap, so they stay out.

## How

- **The scripts take the name of a resort.** Each resort gets a file with its origin, its box and its list of lifts. Rusutsu's map has to come out the same, byte for byte.
- **The game takes the name too.** `/hirafu` loads `hirafu.bin`, and the first view, the card and the test of the card's numbers read from the same list.
- **Three new things to ride on.** A chair for six, a chair for one, and a cabin for ten.
- **The same sources as Rusutsu.** The 1 m laser heights cover the resort: all 88 tiles I tried are there, spread over the whole box. Tree heights and the vegetation map cover it as well.
- **The town.** OpenStreetMap has 522 houses in the box. They get plain walls and roofs, like those at Rusutsu.
- **Mount Yotei** stands across the valley, and it is what people remember of the view. It comes from the same horizon script, and I check its shape against photos from the Ace Gondola.

## What it leaves out

- Hanazono, Niseko Village and Annupuri. They share the mountain and have 20 or so lifts of their own. Their ground shows as far as the map goes, without their lifts.
- Night skiing, though Hirafu is known for it.
- Signs and restaurants.

## How we know it works

- The checks of Rusutsu, on this map: inclines against the survey, each lift's length and ride time within a tenth, cables clear of snow and trees, and a way off every lift onto a run.
- Rusutsu's tests and the other modes stay as they were.
- Frame times on this Mac stay under 17 ms in the middle, riding through town as well.
- Pictures from the game next to photos of the same places.

## Before it goes live

The survey agency probably has to approve this map too, see [Rusutsu's sources](../../resorts/rusutsu.md#sources-and-what-we-may-do-with-them). One application could ask for both. The work stays on the `hirafu` branch until Radu says otherwise.
