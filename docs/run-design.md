# Japow run design

What the course asks of the rider, and when. The rules of riding and scoring are in [game-design.md](game-design.md), and the terms are defined in [CONTEXT.md](../CONTEXT.md).

Every number is a starting guess for the greybox.

## Chunk rules

1. A chunk asks one question. If the decision does not fit in one sentence, it is not a chunk.
2. It has a safe line with no birds and a risky line with birds. Both can always be ridden.
3. The rider sees both lines at least 42 m ahead, which is 1.5 seconds at 28 m/s.
4. It is 60 m long, about 3 seconds at 20 m/s.
5. A fence across the run is one kind of chunk, not part of every chunk.

## Chunks

Speed is the range in m/s where the risky line works. A rider arriving faster has to brake with a skid or take the safe line. "Can follow" is what may come directly before the chunk. No chunk may repeat within three.

| Chunk      | Decision it creates               | Safe line                              | Risky line                                                         | Speed                 | Can follow                                                 |
| ---------- | --------------------------------- | -------------------------------------- | ------------------------------------------------------------------ | --------------------- | ---------------------------------------------------------- |
| Open slope | Rest, or build speed?             | Ride straight and let the edge recover | Link deep carves between birds on alternating sides                | Any                   | Anything. It opens waves 1 to 4 and follows the great gate |
| Twin gates | Which opening?                    | The wide one, near the middle          | The narrow one, off to the side, 4.6 m wide                        | 14-28                 | Anything. Long bend only from wave 3                       |
| Long bend  | Hold on, or ease off and go wide? | Outside, with a gentle lean            | Inside, one deep lean held almost until it skids                   | 17-26                 | Anything. Kicker or drop only from wave 3                  |
| Slalom     | How many can I link?              | Straight down beside the poles         | Through every pole, edge to edge                                   | 14-23, less in powder | Anything                                                   |
| Kicker     | How big a trick?                  | Around it                              | Off it, with birds in the air                                      | 14-28                 | Anything. Slalom only from wave 3                          |
| Trees      | Through or around?                | The wide clearing                      | The gap between two rows of trunks                                 | 14-26                 | Anything. Drop only from wave 3                            |
| Rail       | Can I line up in time?            | Beside it                              | Up the ramp and along it, with a bird over the rail                | 14-26                 | Anything                                                   |
| Drop       | Fly it or go round?               | Beside it, on the level                | Off the lip into a hollow, with a hard landing that wears the edge | 17-28                 | Anything                                                   |

The speeds come from building them. A search for the best possible ride found where every bird can still be reached without a skid. The first layouts failed it: nobody could have finished the slalom above 18 m/s. A 60 m chunk has room for two or three carves, so the birds stand 15 to 30 m apart along the hill and at most 12 m from the middle.

Each kind of fall has chunks that tempt it. Long bend tempts a wash-out, slalom an edge catch, kicker and drop a bad landing, and trees, rail and twin gates a hit. If one kind of fall dominates in playtests, change its chunks first.

## Generation rules

These make any order fair.

1. Safe lines start and end in the middle of the run. Risky lines can end anywhere.
2. The first 20 m of every chunk is clear, to leave room for a jump that carries past the end of its own chunk.
3. No chunk repeats within three.
4. At least one full chunk is visible ahead, in fog and at night too.

### Hard pairs

Each half is already familiar, so the difficulty comes from the order. They appear from wave 3.

| Pair                           | Why it is harder than its parts                                                                     |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| Kicker or drop, then long bend | The landing wears the edge just before the longest lean. The bend is always on the side of the jump |
| Slalom, then kicker            | The rider arrives fast, so the jump is longer and harder to judge                                   |
| Long bend, then twin gates     | The bend throws the rider to one side and the narrow gap is on the other                            |
| Drop, then trees               | The rider lands fast with little room to line up                                                    |

## Zones

A zone is the setting for one wave. It decides the snow, the light and the scenery, and never what the chunks ask.

| Snow    | How the edge behaves                                                                | Speed                                                               |
| ------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Powder  | Leans up to 60 degrees. Full lock lasts about 1.7 seconds                           | Settles 2 m/s below pressed snow. Carves add 0.5 m/s each, up to 22 |
| Pressed | Leans up to 76 degrees. Full lock lasts about 1 second at the same place on the run | Carves add 1 m/s each, up to 28                                     |

The same chunk layouts work on both, because powder is slower. A search found that every bird can still be reached in powder up to about 21 m/s.

| Wave     | Snow                           | Setting                                                                      |
| -------- | ------------------------------ | ---------------------------------------------------------------------------- |
| 1        | Pressed                        | First light                                                                  |
| 2        | Powder                         | Birches in soft light                                                        |
| 3        | Pressed                        | Golden evening                                                               |
| 4        | Powder                         | Snow monsters at pink sunrise                                                |
| 5        | Pressed                        | Night with lanterns, up to the great gate                                    |
| 6 and on | In turns, starting with powder | Blue morning, twilight, snow monsters, noon, birches, night, and round again |

The snow changes in the last 16 m of a wave and the light in the last 70 m, so dawn breaks on the way to the great gate.

## Intensity curve

An intensity curve plans how hard the game presses from moment to moment. This one rises in five waves of four chunks. Times assume a steady 20 m/s. Intensity runs from 1 to 10, with one number for each chunk.

| Wave       | Metres    | Seconds | Intensity   | Adds                                      | Hard pairs                      |
| ---------- | --------- | ------- | ----------- | ----------------------------------------- | ------------------------------- |
| 1          | 0-240     | 0-12    | 1, 2, 3, 3  | Open slope, twin gates, long bend, kicker | None                            |
| 2          | 240-480   | 12-24   | 2, 4, 4, 5  | Slalom, trees                             | None                            |
| 3          | 480-720   | 24-36   | 2, 5, 6, 7  | Rail, drop                                | One                             |
| 4          | 720-960   | 36-48   | 3, 6, 8, 8  |                                           | One or two                      |
| 5          | 960-1,200 | 48-60   | 7, 8, 9, 10 |                                           | Two or more, with no open slope |
| Great gate | 1,200     | 60      | 3           | An open slope to enjoy it                 | None                            |

After the great gate, wave 4 repeats with new chunks until the rider falls. Every wave after it settles 1.5 m/s faster, up to 8. Without that a careful bot never fell.

Three things raise the difficulty: which chunks are allowed, how many hard pairs there are, and how steep the mountain is. Steepness does the most. The speed a rider settles at rises steadily from 17 m/s to 23 at the great gate. The same bend needs nearly twice the turning force at 23 as at 17, so the safe line slowly stops being gentle.

### The first waves are easier

The two chunks that ask for good aim start out wider and close to their full difficulty over the first three waves.

| Chunk      | At the top | From wave 4 |
| ---------- | ---------- | ----------- |
| Twin gates | 7 m        | 4.6 m       |
| Trees      | 8.6 m      | 7 m         |

Clumsy bots that went for every risky line used to fall here more than anywhere. With the wider gaps their middle score went up by about a quarter with a reaction time of 0.22 seconds, and by more than half with 0.28.

### Orders the rules allow

A script counted every order in December 2026 and found no dead ends between waves.

| Wave | Possible orders |
| ---- | --------------- |
| 1    | 3               |
| 2    | 44              |
| 3    | 44              |
| 4    | 47              |
| 5    | 32              |

Wave 4 was first planned with two hard pairs in a row. That left 3 orders, all with a long bend, in the wave that skilled players repeat until they fall. It now needs only one.

## Known tensions

- Slalom works up to 23 m/s on pressed snow, which is the settled speed at the great gate. After that it always costs a skid there. In powder the slower speed keeps it open.
- A drop must not hide the next chunk. The first one stood 2.4 m up from the slope, then 3.6 m, and its crest hid everything behind it until 10 m before the edge. It is a hollow now, with a lip of 1.1 m and a floor 2 m down. Its first shape threw 1 rider in 4 into a second jump on the way out, so the way out is long and flattens slowly.
- Trees were first a gap of 4.6 m that began 24 m in, and they ended 18 of 24 runs by bots with good reactions. The gap is 7 m now and begins at 32 m.
- Wave 1 has only 3 orders. If the opening feels the same every run, cut the wave to two chunks picked from its three.
