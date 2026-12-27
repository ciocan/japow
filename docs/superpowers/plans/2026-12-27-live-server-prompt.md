# Build the live server for Japow

You are on an Ubuntu server. Build, test and deploy a Rust server that lets everyone riding the same resort in Japow see each other. The design below is settled, so build it instead of proposing another one. If something in it turns out to be wrong, tell me what you found and what you suggest.

## What Japow is

Japow is a snowboarding game in the browser, at https://japow.run. The code is public at https://github.com/ciocan/japow under the AGPL. The page and the leaderboard run on Cloudflare and stay there.

Two real mountains, Rusutsu and Grand Hirafu, have free riding with no score. Today everyone rides alone. Each page runs its own physics, and the server you are building never does. It takes finished poses from each page and passes them to the riders nearby.

Someone else changes the game's page later, on another machine. They work from the `PROTOCOL.md` that you write. Do not change anything outside `live/` in the repository.

## Rules

- Never commit or push until I tell you to, each time. When I do, use my GitHub noreply address and never a personal one. Ask me for it if git is not set up.
- Ask me before you turn on a firewall, reboot, or change SSH. Never do anything that could lock me out.
- Never write IP addresses or rider names to a log or to disk. Keep IP addresses in memory only, to count connections. This is a promise the site makes to its players.
- Look up the current docs of each crate before you use it. Do not rely on memory for their APIs.
- Report what you measured, including anything that missed its target.
- Write comments and docs in short, plain sentences, like the rest of the repository.

## Start here

1. Look at the machine: Ubuntu version, cores, memory, network speed, open ports, what already runs on it, and how I connect by SSH.
2. Ask me, in one message, for what you cannot find out:
   - whether the host limits monthly traffic. 1,000 riders around the clock send about 45 TB.
   - whether I can point `live.japow.run` at this machine. The record should be "DNS only" in Cloudflare, so the traffic does not go through their proxy.
   - whether there is a second machine for the large load test.
3. Clone the repository, make a branch called `live-server`, and work in a new folder, `live/`. Do not wait for my answers to start on the code.

## Decisions already made

- One Rust program holds every rider in memory. There is no database and nothing is saved.
- When a connection drops, the rider disappears for everyone. Nobody comes back to where they were. They pick a place on the map again.
- Everyone on a resort shares one mountain. There are no copies or rooms.
- Riders pass through each other.
- Each page gets the 30 nearest riders within 300 m. The nearest 10 come at the full rate, the other 20 at a third of it.
- WebSockets with binary messages. No compression and no JSON.
- There are no accounts. A name is optional, and two riders may share one.
- The first goal is 1,000 riders at once. The design should reach 5,000 on a 1 Gbit/s line.

The line fills up long before the processor does. One pose is 94 bytes. A page with 30 riders nearby receives about 135 kbit/s, headers included, so 5,000 of them take about 680 Mbit/s. Do not add bytes to a pose without doing that sum again.

## Protocol, version 1

Everything is little-endian. `i24` is a signed 24-bit number. A position is x, y, z as three `i24` in units of 1/256 m. x grows to the east and z to the south.

**Time.** The server's clock is Unix time in milliseconds. A `time` field holds its low 32 bits, so compare two of them with wrapping arithmetic. The lifts on every page run from the full clock: seconds into their day are `(unix_ms % 84000) / 1000`. This must not jump when the server restarts, so never count from the start of the program.

**Address.** `wss://live.japow.run/ws/rusutsu` and `/ws/hirafu`. Any other name is a 404. Accept only the origins in the settings: `https://japow.run` and `http://localhost:4173` by default.

### From the page

| Type   | Name  | Fields after the type byte                                                                | When                                          |
| ------ | ----- | ----------------------------------------------------------------------------------------- | --------------------------------------------- |
| `0x01` | Hello | version `u8`, colour `u8` 0 to 15, name length `u8` up to 64, name in UTF-8               | First, within 5 s                             |
| `0x02` | Move  | count `u8` 1 to 4, then for each: time `u32`, flags `u8`, position 9 bytes, pose 80 bytes | 5 a second with 2 poses, or 1 a second paused |
| `0x03` | Chair | lift `u8`, departed `u32`, position 9 bytes                                               | On boarding a lift, then once a second        |
| `0x04` | Ping  | number `u32`                                                                              | 5 at the start, then every 20 s               |
| `0x05` | Dots  | on `u8`, 0 or 1                                                                           | When the view of the whole mountain changes   |

- One pose in a Move is 94 bytes: 4 + 1 + 9 + 80.
- Flags: bit 0 means the rider was just put somewhere else, so do not glide there from the last place. Bit 1 is in the air. Bit 2 is falling. The rest are 0.
- The server never reads the 80 bytes of a pose. It copies them.
- `departed` is the server time at which that chair left the bottom. Chairs leave on whole multiples of 6, 7 or 12 seconds of the lifts' day, so two pages name the same chair by the same time. Allow 500 ms of difference.
- A rider on a chair sends no poses. Every page can work out where the chair is.
- A rider becomes visible with their first Move or Chair, not with Hello.

### To the page

| Type   | Name    | Fields after the type byte                                                   |
| ------ | ------- | ---------------------------------------------------------------------------- |
| `0x81` | Welcome | version `u8`, your ID `u16`, Unix time `u64`, riders on this resort `u16`    |
| `0x82` | Frame   | see below                                                                    |
| `0x83` | Dots    | count `u16`, then x `i16` and z `i16` in whole metres for each               |
| `0x84` | Pong    | the number from the Ping `u32`, Unix time `u64`, riders on this resort `u16` |

A Frame has, in this order:

1. time `u32`
2. gone: count `u8`, then an ID `u16` for each
3. new: count `u8`, then ID `u16`, colour `u8`, name length `u8` and name for each
4. moves: count `u8`, then ID `u16`, age `i16`, flags `u8`, position 9 bytes and pose 80 bytes for each
5. chairs: count `u8`, then ID `u16`, lift `u8`, seat `u8`, departed `u32` for each

- `age` is the Frame's time minus the pose's time, in ms, held to what fits.
- A rider is always in `new` before or in the same Frame as their first move or chair.
- `gone` means "stop drawing them": they left, or they are no longer among your 30.
- The server gives each rider on a chair the lowest free seat number on it, from 0.
- An ID is not used again for 60 s after its rider leaves.
- Dots go out every 2 s, only while a page has them on. They leave out the page's own rider.
- Send no Frame when there is nothing to say.

### Why a connection closes

| Code   | Meaning                                                      | What the page will do             |
| ------ | ------------------------------------------------------------ | --------------------------------- |
| `1012` | The server is restarting                                     | Come back after a random 1 to 5 s |
| `4000` | No message for 15 s                                          | Come back when the player does    |
| `4001` | Wrong protocol version                                       | Ask the player to reload          |
| `4002` | Name refused                                                 | Ask for another name              |
| `4003` | The server is full, or too many connections from one address | Try again in 30 s                 |
| `4004` | A broken message, or too many                                | Not come back by itself           |
| `4005` | The page reads too slowly                                    | Come back after 5 s               |

## How the server works

**World.** Each resort has one world, with a tick every 100 ms. Connection tasks check and decode messages, then hand them to the world through a bounded queue. Only the world changes riders.

**Finding neighbours.** Keep riders in a grid of 128 m squares over x and z. Choose each rider's 30 every 5 ticks, spread out so that a fifth of the riders are done in each tick. Keep someone who is already shown until they are past 330 m or past 36th place, or riders at the edge will flicker.

**Sending.** In a tick, a page gets every new pose of its nearest 10, and the latest pose of the other 20 on every third tick. Someone on a chair is sent when they first appear, and again only if their chair or seat changes. Build the Frames in parallel once the world has stopped changing for that tick.

**Slow pages.** Fresh poses matter more than complete ones.

- Give each connection a short outgoing queue of about 4 messages.
- Reserve a place in the queue before you build a Frame. If there is none, skip that page for this tick, and do not mark anything as sent. Otherwise a lost Frame would leave a rider on screen for ever.
- Close with `4005` after 5 s without a free place.
- Turn on `TCP_NODELAY` and keep the socket's send buffer small, about 64 KB.

**When the line gets busy.** Count the bytes sent each second, with about 116 bytes of headers per message. Above 700 Mbit/s, send only the nearest 6 at the full rate and the rest every fifth tick. Go back below 600. Both numbers are settings.

**What to refuse.**

- Messages over 2 KB, unknown types, wrong lengths, and anything but Hello first.
- More than 20 messages a second over time, with room for a burst of 40.
- More than 20 connections from one IPv4 address or IPv6 /64. Have a setting that lets the load test's address through.
- Positions outside the map: drop the message, not the connection. Put the bounds in the settings, because Hirafu's map is not in the public repository yet:
  - Rusutsu: x from -3640 to 1300, z from -5260 to 1000
  - Hirafu: x from -2240 to 2060, z from -1550 to 1270
  - y from -500 to 3000 for both

Do not refuse fast movement. A player can start again anywhere on the map, or skip the rest of a lift. If a pose's time is more than 2 s from the server's clock, use the time it arrived.

**Names.** Port `nickname()` from `src/engine/nickname.ts` to Rust with the same results. `tests/board.test.ts` has its good and bad examples, so port those tests too. An empty name is allowed and skips the check. The server decides, whatever the page has checked.

**Settings** come from environment variables with sensible defaults: address to listen on, origins, largest number of riders (5,000), bounds, limits.

**Watching it.** On a second port that listens only on 127.0.0.1, serve `/health` and `/metrics`: riders per resort, bytes and messages in and out, how long ticks take, Frames skipped, connections closed by code. Log starts, stops and errors only.

**Stopping.** On SIGTERM, take no new connections, close the others with `1012`, and exit within 5 s.

## Code

- Stable Rust, with `tokio` and `fastwebsockets`. If `fastwebsockets` gets in the way, use `tokio-tungstenite` and tell me why.
- Put encoding and decoding in one module that does no input or output, and the world in another that takes the time as an argument. Then both can be tested without a network or a real clock.
- No `unsafe`. `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` must all pass.

Write the tests for these before the code:

- every message, there and back, and random bytes that must never panic
- positions below 0 and at the ends of `i24`
- time comparisons across the 32-bit wrap
- the nearest 30, the 330 m rule, and the full and one-third rates
- a rider is new before they move, and gone once, also after skipped Frames
- seats on a shared chair, and a seat that becomes free
- an ID that waits 60 s
- a real server on a local port: two riders see each other, one drops, and the other is told within a second

## Load test

Write a second program in the same crate that plays many riders. It needs options for the address, how many riders, how long, what share is on chairs, and what share stands in one circle of 150 m. The others start all over the map and move at up to 25 m/s. Fill the 80 bytes with random data. Open connections gradually, at about 200 a second.

It reports, over all riders: kbit/s received, the time between Frames, the time from a pose being made to its arrival, how many riders each one sees, and connections lost. Give the median and the 99th percentile of each. Correct for the clocks with Ping when the two programs are on different machines.

| Test                                    | Target                                                                                 |
| --------------------------------------- | -------------------------------------------------------------------------------------- |
| 1,000 all over Rusutsu, 30% on chairs   | 99% of gaps between Frames under 150 ms among riders with someone nearby, under 1 core |
| 1,000 in one circle of 150 m            | No page sees more than 36 riders, and each gets 150 kbit/s or less                     |
| 5,000, with 1,000 of them in one circle | 99% of ticks under 50 ms, 99% of gaps under 200 ms, under 750 Mbit/s                   |
| 200 pages that stop reading             | They are closed with `4005`, and nobody else notices                                   |
| 1,000 that leave and join all the time  | Memory is level after the first minute                                                 |

One minute per test is enough, after the riders have joined. Run them one at a time, or they spoil each other's numbers. The small ones can run on this machine. The 5,000 only says something about the network from a second machine. If there is none, run it here and say what it does not prove.

## Deploy

1. A release build in `/opt/japow-live`, run by systemd as its own user with no login and no write access to the disk. Restart on failure, and allow 65,536 open files.
2. Caddy in front for the certificate, passing `/ws/*` to the server and answering 404 to the rest. Leave its access log off. The server listens on 127.0.0.1, and trusts `X-Forwarded-For` only from there.
3. Repeat the 1,000 test through Caddy with real TLS. If Caddy uses more than twice the processor time of the server, tell me, and suggest TLS inside the server with `rustls`.
4. A firewall with SSH, 80 and 443 open. Check which port SSH uses, show me the rules, and wait for my yes before you turn it on.
5. A script, `live/deploy.sh`, that builds, tests, installs and restarts, and puts the old program back if `/health` does not answer within 10 s.

If the domain is not ready, finish everything else and tell me what is left.

## Order of work

1. Messages and their tests.
2. The world and its tests.
3. Connections, limits and the test with a real server.
4. The load test program, and the numbers for 1,000.
5. Fix what those numbers show, then the 5,000.
6. Deploy.
7. The two documents below.

Keep going from step to step without asking. Stop only for the things under "Rules" and for what only I know.

## Finished when

- All the tests and checks pass, and you have shown me their output.
- The load test's results are in `live/README.md` with the date and the machine. It also says how to run, deploy, watch and stop the server.
- `live/PROTOCOL.md` holds everything the page needs: the protocol above as you built it, the appendix below, and three example messages of each type as hex with their decoded values. The page's own tests will use those.
- Two browsers or two small scripts, on different networks if possible, see each other through `wss://live.japow.run`.
- You have told me what missed its target, and what I still have to do.

## Appendix for PROTOCOL.md: what the page does

The server does not need this part. Copy it into `PROTOCOL.md`, because the page will be written from that.

**The 80 bytes of a pose.** The position in the message is the board's, the middle of its running surface.

| Bytes | What                                                                                            |
| ----- | ----------------------------------------------------------------------------------------------- |
| 6     | the pelvis joint minus the board's position, three `i16` in millimetres                         |
| 72    | 18 rotations of 4 bytes, for bones 16, 0, 13, 1, 2, 19, 20, 3, 4, 14, 7, 8, 21, 5, 6, 15, 9, 10 |
| 2     | how far the nose and then the tail are bent up from the board, `i8` in 1/200 radian             |

A rotation is a unit quaternion w, x, y, z. Its largest part is left out, after flipping the sign of all four so that this part is positive. The top 2 bits of a `u32` say which part it was. The other three follow in order, from high bits to low, each as `round((v * sqrt(2) + 1) * 511.5)` in 10 bits.

The page rebuilds the bones from the joints they share, in the model's own coordinates. `±` is plus for the front side and minus for the back.

| Bone                       | Hangs from          | Joint                   |
| -------------------------- | ------------------- | ----------------------- |
| 0 pelvis                   | its sent position   | 0, 0.893, 0             |
| 13 belly                   | 0                   | 0, 0.985, 0             |
| 1 chest                    | 13                  | 0, 1.105, 0             |
| 2 head                     | 1                   | 0, 1.440, -0.010        |
| 19 hem                     | 0                   | 0, 0.860, 0             |
| 20 front, 21 back shoulder | 1                   | ±0.030, 1.335, 0        |
| 3, 5 upper arm             | 20, 21              | ±0.185, 1.338, 0        |
| 4, 6 forearm               | 3, 5                | ±0.401, 1.131, 0.015    |
| 14, 15 hand                | 4, 6                | ±0.532, 0.974, 0.178    |
| 7, 9 thigh                 | 0                   | ±0.090, 0.843, 0        |
| 8, 10 shin                 | 7, 9                | ±0.2419, 0.4842, 0.1571 |
| 16 board                   | the position        | 0, 0, 0                 |
| 11, 12 feet                | the same as bone 16 |                         |
| 17 nose, 18 tail           | 16                  | ±0.260, 0, 0            |

This was tested on 27 December 2026 on 5,500 poses at Rusutsu, with a chairlift ride, and on 2,998 from the main game with 18 falls. The furthest any part of the body moved was 5.2 mm, and 1.4 mm on average at Rusutsu.

**Drawing the others.**

- Show them about 250 ms in the past, and blend between the two poses around that time. Do not blend across flag bit 0 or a gap of more than 30 m.
- A rider on a chair sits in one fixed pose, at the place on the cable that `departed` and the clock give.
- When the game is paused or the map is open, send the last pose once a second. After 2 minutes, close the connection.
- After a pause, set the lifts' clock from the server's again.
