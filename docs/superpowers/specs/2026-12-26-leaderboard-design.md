# Leaderboard design

26 December 2026. Radu agreed the parts marked "agreed" in the design talk. The rest are Claude's calls, so check those first.

## What it is for

A run that makes the top 10 asks the player for a nickname and goes on a public leaderboard. Today's list gives people a reason to come back and a fair chance to get in. The all-time list keeps the best scores. Nobody should be able to put a made-up score on either.

Agreed:

- Two lists, shown as tabs. "Today" counts only the daily mountain of that date and starts empty each day. "All-time" counts every run on any mountain. It opens on today.
- A run that places on either list asks for a nickname once, for both.
- Each entry says whether it was played on mobile or desktop.
- The server works out the score by replaying the player's moves in the same `japow.wasm`. It never uses the score the page sends.
- TanStack server functions do the work. D1 holds names and scores. R2 holds the recording of every finished run, compressed.

Not part of this: accounts, a screen to watch replays, and tools to study where people fall. The recordings make both of those possible later.

## Approaches

| Way                                      | Trade-off                                                                                                  |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Trust the page, with limits on the score | Little work, but anyone who opens the browser tools can send a believable score                            |
| Replay in a Durable Object               | One place for the replay and the table, but one more thing to run, and sorting by score needs no referee   |
| **Replay in a server function, with D1** | Picked. Fits the TanStack app as it is. Needs the 30 seconds of CPU of Workers Paid, which the account has |

## Why a replay can be trusted

The ride depends only on the seed and on what `jp_frame` is given each frame. On 26 December, 16 runs recorded in JavaScriptCore were replayed in both JavaScriptCore and V8 with two screen settings, and every score matched.

The page rounds its inputs before the game sees them, so the recording holds exactly what the ride was given:

| Input    | Stored as                         |
| -------- | --------------------------------- |
| Time     | Steps of 0.1 ms, two bytes        |
| Steering | -127 to 127, one byte             |
| Buttons  | Hold and the five flags, one byte |

What rounding takes off one time step is added to the next, so the game keeps to the clock.

`jp_replay` in Blood starts the mountain, builds it in the order the page does, feeds in every frame and returns the score, distance and fall. It leaves out the picture.

## A run, step by step

1. The page asks for a ticket while the title is showing. A ticket is a random id, a mountain and the time, signed by the server. The server keeps nothing for it.
2. When a run starts, the page sends its ticket. The server returns the same ticket stamped with the start time, and a fresh one for the next run. A daily run uses the day's mountain instead of the ticket's. The run never waits for this.
3. The page records the frames of the run.
4. After the fall, the page sends the stamped ticket, the recording, the day, the device and the score it showed.
5. The server checks the signature, the age, the size and the clock. It writes the run to D1 under the ticket's id, which can only be used once, and puts the recording in R2.
6. If the score sent would place, the server replays the run and stores the score it got.
7. The page shows the place and asks for a nickname. Saving it needs the same ticket, within 30 minutes.

The page already has both lists, so it can ask for the nickname at once and let the check finish behind the form.

With no connection, or if the server fails, the game plays as before and the run is not ranked.

## Checks

| Attempt                               | What happens                                                                              |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| A made-up score                       | Ignored. Only the replay's score counts                                                   |
| Changed physics or edited game memory | The replay uses the real module, so the moves earn what they really earn                  |
| The same run twice                    | The ticket's id is already in the table                                                   |
| A run that never happened             | It has to end in a fall, and the server's clock must have run at least as long as the run |
| A mountain picked by the player       | The seed comes from the signed ticket or the date                                         |
| Playing in slow motion                | Marked `slow` when far more time passed than the run lasted. A long pause does this too   |
| A script that steers                  | Marked `jitter` when the steering changes direction faster than a thumb does              |

The last two only mark the entry, because honest players can set them off. They stay on the list until someone looks. A script that steers like a person gets through.

A deploy can change the module while someone is playing. The page sends the hash of the module it used. If that is not the server's, the run is saved but not ranked, and the page asks the player to reload.

## Nicknames

2 to 12 characters: letters and digits of any script, spaces and `. _ - !`. A short list of English and Romanian bad words is refused, also when written with digits. The page remembers the last name used.

Typing must not steer or restart the game. While the form is open, only the buttons start a new run, and the game ignores keys pressed in a text field.

## Data

One D1 table, `runs`, has a row for every finished run: id, time, season, build, mountain, day, device, length, the score the page showed, the replayed score, distance, fall, marks, name and whether it is hidden. Rows with a name make up the lists. Ties go to the earlier run. No address, email or browser details are in it, or in the recordings. The server uses the address of a player to limit how often they send runs, and does not store it. Cloudflare's invocation logs would keep it for a week, so they are off.

`SEASON` in the code goes up when a change to the physics or the points makes old scores unfair. Both lists then start again and the old rows stay.

R2 has `runs/<build>/<id>` for each recording and `builds/<build>.wasm` for each module, so an old recording can still be replayed.

The key that signs tickets is made by the first migration and lives in D1, so there is no secret to set by hand.

## Looking after it

`bun run board` lists both boards with their marks. `bun run board hide <id>` takes an entry off and `show` puts it back.

## Done when

- A replay gives the page's score, for runs at several frame rates, by thumb and by keys.
- Tests cover forged scores, reused tickets, edited recordings, a run that arrives too soon, a wrong build and bad names.
- In a browser: a run places, a name with W, A, S, D and P in it can be typed, and the entry shows on the list after a reload.
- With the server unreachable, the game still plays with no errors.
- The new screens fit at all six sizes in `tools/browser/run.mjs`.
