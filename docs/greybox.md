# Japow greybox

A greybox is a rough playable version with plain shapes, built to find out whether a design works. This one tests [game-design.md](game-design.md) and [run-design.md](run-design.md) in three steps. If a step fails, change the design before going on to the next.

The bet is that a player can feel the edge limit coming through a thumb on a phone, and that riding close to it is fun.

## Step 1: the edge on its own

Use today's carving piste with the gates taken out.

Build:

- wear, the skid and the save
- wash-outs and edge catches, each ending the run
- speed gained from clean carves and lost in skids
- the warning, in sound, spray and the rider's body
- a line after each fall that names it and gives the speed

Leave out the score, the birds and jumping.

| Question                       | The design is wrong if                             |
| ------------------------------ | -------------------------------------------------- |
| Can players say why they fell? | They name the right cause fewer than 8 times in 10 |
| Do they learn to save a skid?  | After 10 minutes they save fewer than 1 in 3       |
| Do they lean deep by choice?   | They settle into gentle turns and stay there       |

### Ride it

Add `?edge` to the game's address. The normal game is unchanged without it.

For a playtest use `?edge=ask`. It asks the player what happened before naming the fall, so the answer cannot be read off the screen. The end screen adds up the last ten runs: skids saved, time spent leaning deep and falls named right. Those are the three numbers for the table above, so photograph that screen when the test ends. The log stays on that phone.

`tests/edge.test.ts` holds the ride to the numbers in [game-design.md](game-design.md). The settings to tune are `CRUISE`, `FASTEST`, `EASY`, `SKID_S` and `SAVE_S` at the top of `game/ride.blood`, and `wear_edge` in the same file sets how fast the edge wears.

If the first one fails, try a stronger warning before anything else. If the third one fails, clean carves do not pay enough speed.

## Step 2: four chunks

Stay on pressed snow in daylight.

Build:

- open slope, twin gates, long bend and slalom, each with a safe line and a risky line
- the generation rules, with long bend into twin gates as the one hard pair
- birds on the risky lines, the flock multiplier, and half the flock lost on every skid
- the score, from distance and clean carves
- the mountain steepening to 1,200 m, with a marker where the great gate will stand
- the result screen, in plain text

### Ride it

Add `?edge=course` to the game's address. Its end screen adds up the last ten runs: the share of chunks where the player took the risky line, and how much they leaned deep with fewer than five birds and with more. A player took the risky line if they caught at least half of a chunk's birds.

The mountain gets faster toward the great gate, but it does not look steeper yet.

`tests/course.test.ts` rides it with careful, clumsy and brave bots. A careful bot scores about 2,500 in two minutes and a brave one about 12,000 in 77 seconds. Bots do not get scared or bored, so this only shows that the scoring works. The layouts are in `game/chunks.blood`.

With four chunks and no repeat within three, the order would be the same cycle every time. For this step only, relax that rule so that no chunk comes twice in a row. Every fourth chunk is an open slope, for a rest.

| Question                          | The design is wrong if                                   |
| --------------------------------- | -------------------------------------------------------- |
| Is the risky line tempting?       | Players take it less than a third of the time            |
| Does a big flock make them timid? | They ride more gently with five or more birds            |
| Does careful riding lose?         | A run on safe lines only scores over half of a brave one |
| Do they want another go?          | Fewer than 4 in 5 restart without being asked            |

## Step 3: the whole run

All eight chunks in five waves, with hard pairs, jumps, and landings that can go wrong. Each wave has its own light. The snow is still pressed everywhere.

### Ride it

Add `?edge=run` to the game's address. `tests/run.test.ts` rides it, and `game/chunks.blood` has the waves and layouts.

| Question                            | The design is wrong if                                        |
| ----------------------------------- | ------------------------------------------------------------- |
| Is there more than one way to fall? | Hits end more than 3 runs in 4                                |
| Do players gamble in the air?       | They fail fewer than 1 trick in 10, or more than half         |
| Does the run feel varied?           | After ten runs they can describe fewer than 5 of the 8 chunks |
| Do hard pairs feel fair?            | They blame the game for more than 1 fall in 5                 |
| Is the great gate a goal?           | Nobody mentions it without being asked                        |

Bots end 14 runs in 17 with a hit. They always ease out of a skid in time, which people will not, so this needs people to answer it.

## Not in the greybox

Powder, zones beyond their light, the finished great gate and the daily mountain.

## How to test

- Find about five people who have never played, on their own phones. You know the game too well to count.
- Say nothing while they play. If you have to explain something, write it down as a failure.
- After each fall ask "what happened there?" and compare the answer with the cause the game logged.
- Log every fall with its cause and speed, every skid and whether it was saved, the line taken through each chunk, and the flock size at the time.
- Include at least one iPhone, which has no vibration in Safari, and one player with the sound off.
- Keep the pass marks above fixed once testing starts. They are guesses, but moving them afterwards would let any result pass.

## Existing tests that will disagree

- `tests/physics.test.ts` checks that height and speed are "traded, never made". Clean carves now make speed.
- `tests/gates.test.ts` judges difficulty by gates passed. The new score and goal need new measures.
