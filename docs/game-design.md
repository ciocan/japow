# Japow game design

How the redesigned game plays and why. The course is in [run-design.md](run-design.md), the first build is in [greybox.md](greybox.md), and the terms are defined in [CONTEXT.md](../CONTEXT.md).

Every number here is a starting guess for the greybox unless it says "measured".

## What is wrong today

These were measured in December 2026 with simulated riders.

- Holding full lock on the piste for 1,345 seconds gave 2 falls, so carving carries almost no risk.
- 1,417 jumps with random flicks gave 6 bad landings. The game ignores a trick there is no time to finish.
- 37 of 40 runs by a simulated regular player ended at a gate fence.
- A rider holding the line reaches about 19 m/s at 10 seconds and 20 m/s at 60, with a gate about every 3 seconds. That rider needs a near-full lean 7% of the time.
- Full lock averaged about 12 m/s and barely turning averaged about 19, so the game pays for not carving.

The game repeats because every gate asks the same question. It is easy because only the fences punish anything.

## Pillars

A pillar is a rule that every later idea is checked against. An idea that serves none of them is cut.

1. **Ride the edge of falling. The player always chooses how close.** Edge control is the main skill. Lines and tricks put pressure on it.
2. **One fall ends the run, and you always feel it coming.** A player who cannot say why they fell has found a bug in the design.
3. **Every few seconds asks a different question, with the same two thumbs.** Variety comes from combining what exists, not from new controls.

## Controls

| Thumb | Action                  | Result                        |
| ----- | ----------------------- | ----------------------------- |
| Left  | Slide sideways          | Sets how deep the rider leans |
| Left  | Hold a deep lean        | Wears the edge                |
| Left  | Ease off, or swap edges | Clears the wear               |
| Right | Touch                   | Jumps                         |
| Right | Flick                   | Starts a flip or spin         |
| Right | Keep down in the air    | Grabs until you let go        |

Keyboard keys do the same. A key is only on or off, which is why hold time matters as well as thumb distance.

### The edge

Lean depth and hold time work together.

| Lean                                              | What happens                   |
| ------------------------------------------------- | ------------------------------ |
| Up to about 60%                                   | Safe for as long as you like   |
| Full, at cruising speed                           | About 1.2 seconds, then a skid |
| Full, when very fast or just after a hard landing | About 0.6 seconds, then a skid |

A skid lasts about 0.4 seconds and has three outcomes. Ease off and you save it. Hold on and you wash out. Yank to the other edge and you catch an edge.

A swap that was already on its way when the board let go is safe. Nobody can answer a skid in its first 0.12 seconds, so a thumb that crosses that early counts as a save.

There is no meter. The player hears a clean hiss turn into a chatter, sees the spray grow and sees the rider start to shake, all before the skid. Vibration can only be an extra, because Safari on iPhone has none.

### Landings

Finish the carve before trying a jump or a trick. A flick from a loaded board starts the trick. Up or down is a whole flip, and left or right is half a turn. If there is time, the rider finishes it for you. If not, you land partway round.

A hop off the flat lasts about 0.45 seconds and a flip needs about 0.75, so flips need a kicker or a drop. Those give about a second, which is one flip, or two with speed and a jump off the lip. A flick on the snow jumps and flips at once, so the best moment is at the lip.

| Off by           | Result              |
| ---------------- | ------------------- |
| Up to 25 degrees | Clean               |
| 25 to 60 degrees | A skid you can save |
| Over 60 degrees  | A fall              |

A grab held into the snow lands in a skid. A hard landing wears the edge, so landing on a deep lean can wash you out.

## Falls

A fall is its own type only if the player made a different mistake.

| Fall        | Mistake                                         |
| ----------- | ----------------------------------------------- |
| Wash-out    | Held a deep lean through a skid                 |
| Edge catch  | Yanked to the other edge during a skid          |
| Bad landing | Asked for more trick than the jump had time for |
| Hit         | Rode into something solid                       |

A hit ends the run at once, with no skid first, because the player could see it coming.

## Core loop

The core loop is the few seconds of play that repeat all run.

1. Read what is coming.
2. Pick how hard to ride it.
3. Carve or jump, holding on as long as you dare.
4. Come out faster.
5. Read the next chunk with less time.

Riding well makes the game harder, so it adjusts to the player without a difficulty menu.

### Speed

| What you do       | Speed                                                              |
| ----------------- | ------------------------------------------------------------------ |
| Ride gently       | Settles at 17 m/s at the start, rising to 23 m/s at the great gate |
| Link clean carves | Each adds about 1 m/s, up to about 28 m/s                          |
| Stop linking them | Drifts back down over a few seconds                                |
| Skid and save it  | Drops by about 5 m/s                                               |

A skid is also the brake. An expert can skid on purpose before a tight chunk and pay for it in birds.

### The run

A run has no end. It gets harder until the great gate at 1,200 m, about 60 seconds in. After that it gets a little faster with every wave until the rider falls.

| Player        | Target                                     |
| ------------- | ------------------------------------------ |
| First try     | 10 to 15 seconds                           |
| After an hour | 30 to 45 seconds                           |
| Skilled       | Past the great gate about one run in three |
| Best          | About two minutes                          |

## Scoring

There is one score and one multiplier.

| Source      | Points                                                          |
| ----------- | --------------------------------------------------------------- |
| Distance    | 1 per metre                                                     |
| Clean carve | About 25, more when deeper                                      |
| Flip        | 250, and 600 for two                                            |
| Spin        | 25 for half a turn, 100 for a whole one, 225 for one and a half |
| Grab        | 120 for each second held                                        |
| Rail        | 50, 12 a metre, and 160 for each second sideways                |
| Extra bird  | 50 for one that finds the flock of 12 full                      |

The flock multiplies all of it. No birds is x1, one bird is x2, and so on. A run starts with no birds. Birds wait only on risky lines, so they also show the player where those lines are. Every skid scares off half the flock.

| Rider   | Run                                                                     | Score       |
| ------- | ----------------------------------------------------------------------- | ----------- |
| Careful | Reaches the great gate with no birds                                    | About 1,200 |
| Brave   | Falls at 800 m, averaging four birds, with 15 clean carves and 3 tricks | About 8,000 |

Gates, trick combos, the linked carve bonus, the park's double points and the switch bonus no longer score. Old best scores cannot carry over.

## Teaching

Nobody reads a manual, so the game teaches while it is played. One short line appears when it is useful: how to lean at the start, "Edge chattering? Ease off" when the edge is close to going, how to flip as the first kicker comes up. Each shows on two to five runs and then never again. The playtest builds leave them out.

## Reasons to replay

The result screen shows the score and its distance from your best, how you fell ("Edge catch at 84 km/h"), how far short of the great gate you were, and your largest flock. A new run starts about a second after a fall, as it does today.

The daily mountain is one course a day, the same for everyone, ridden as often as you like. It rewards learning a course, where random mountains reward reading one. The date is the one where the player is. There are 997 mountains and the days step through all of them before one comes back.

A white mark on the way to the great gate shows the furthest you have ever been, both during the run and after it. The share button sends the score and how far it was from the great gate.

## Non-goals

- Unlocks and levelling up. They reward time played, not skill.
- Missions. They pull attention from the one score.
- Racing or scoring against others at the same time. Online leaderboards and riding together were on this list too, until Radu asked for them. See [the leaderboard design](superpowers/specs/2026-12-26-leaderboard-design.md), and [the decisions](decisions.md) on riding together. That is for the resorts only, where nothing is scored.
- Boards with different stats. They make scores impossible to compare.
- New buttons, including a tuck or a brake.
- A meter for the edge.
- Special chunks for each zone.

These sit out of the first version and may return: the half-pipe, the gully, the pillow boulders and the fox. Butters and switch riding stay as style, with no score.

## Open questions

Playtests should answer these.

1. Can players feel the edge limit without a meter? Everything depends on this one.
2. Is losing half the flock too harsh? If players ride gently to protect it, yes.
3. Can a careful rider last forever past the great gate? No longer. The mountain goes on getting faster after it. Of 60 careful bots with a reaction time of 0.2 seconds, half fell within 130 seconds and three quarters within 170. Whether that is soon enough is for people to say.
4. Is wave 1 dull after 50 runs? If so, cut it to two chunks.
5. Is a 9 m rail long enough to feel like a decision? It lasts about half a second at 20 m/s, and it is the first chunk to cut.

These need a decision that the design talks did not cover.

6. Can the rider still jump a fence? Settled while building: no. A hop is lower than a fence.
7. How fast does wear clear? Too fast, and quick swaps make the edge free. Too slow, and linking carves stops being the safe way to ride hard. The greybox clears a worn-out edge in about 0.3 seconds.
8. How many birds wait on each risky line? The greybox has 2 on an open slope, 1 at the twin gates and 3 each on the bend and the slalom. A bot with good reactions averages 3 to 4 birds and scores about 12,000. A perfect one fills its flock of 12 in the first 20 seconds, so a bird that finds the flock full now pays 50 points, times the flock.
9. Does daring pay for a beginner? A bot that picks its risks, with a reaction time of 0.22 seconds, scores about 16,700. The same bot scores 2,100 on safe lines only and 11,600 going for everything. So choosing pays best, which is the point. The slowest bots still do better on the safe line.
