# The protocol of the live server

Version 1. This is what a page needs to talk to `wss://live.japow.run`, as the server in this folder does it. The page runs its own physics. It sends finished poses, and the server passes them to the riders nearby.

Everything is little-endian. `i24` is a signed 24-bit number. A position is x, y, z as three `i24` in units of 1/256 m. x grows to the east, z to the south and y up.

## Connect

The public addresses are `wss://live.japow.run/ws/rusutsu` and `wss://live.japow.run/ws/hirafu`. Private fox runs use [`/ws/fox`](#a-fox-run-with-friends). Messages are binary, one message each, with no compression.

1. Open the WebSocket, and send Hello within 5 s.
2. Wait for Welcome. It comes with the server's next tick, so after up to 100 ms.
3. Send 5 Pings, and set the clock from the answers.
4. Send Moves. The rider is visible to others from the first Move or Chair, not from Hello.

On a public resort, when the connection drops, the rider is gone for everyone. The next connection is a new rider with a new ID.

The server refuses a handshake with 404 for any other name, 403 for an origin that is not in its settings, and 426 without an upgrade. A browser does not tell the page which one it was. It only reports `1006`.

## Time

The server's clock is Unix time in milliseconds. Welcome and Pong have all 64 bits of it. A `time` or `departed` field holds the low 32 bits, which start again from 0 every 50 days.

Compare two of them with wrapping arithmetic, `(a - b) | 0` in JavaScript. To get the whole time back, use a clock that is within 24 days:

```js
const whole = (time, now) => now + ((time - (now % 2 ** 32)) | 0)
```

For the clock, send a Ping and note when. The server's time at the moment the Pong arrives is about its `unix` plus half of the time there and back. Keep the answer with the shortest way there and back.

The lifts on every page run from the full clock. Seconds into their day are `(unix_ms % 84000) / 1000`. The 32 bits of `departed` do not divide by 84,000, so get the whole time first.

## From the page

| Type   | Name  | Fields after the type byte                                                                | When                                          |
| ------ | ----- | ----------------------------------------------------------------------------------------- | --------------------------------------------- |
| `0x01` | Hello | version `u8`, colour `u8` 0 to 15, name length `u8` up to 64, name in UTF-8               | First, within 5 s                             |
| `0x02` | Move  | count `u8` 1 to 4, then for each: time `u32`, flags `u8`, position 9 bytes, pose 80 bytes | 5 a second with 2 poses, or 1 a second paused |
| `0x03` | Chair | lift `u8`, departed `u32`, position 9 bytes                                               | On boarding a lift, then once a second        |
| `0x04` | Ping  | number `u32`                                                                              | 5 at the start, then every 10 s               |
| `0x05` | Dots  | on `u8`, 0 or 1                                                                           | When the view of the whole mountain changes   |

**Hello.** The name goes through the same rules as `nickname()` in `src/engine/nickname.ts`, and the others see it as that function returns it. Its length is counted in bytes. An empty name is fine.

**Move.** One pose is 94 bytes: 4 + 1 + 9 + 80. The oldest comes first. In the flags, bit 0 means the rider was just put somewhere else, so nobody may glide there from the last place. Bit 1 is in the air and bit 2 is falling. A message with any other bit is refused as broken.

The server never reads the 80 bytes of a pose. It copies them. If a pose's time is more than 2 s from the server's clock, the server uses the time it arrived. Both poses of a Move then have the same time.

**Chair.** `departed` is the server time at which that chair left the bottom. Chairs leave on whole multiples of 6, 7 or 12 seconds of the lifts' day, so two pages name the same chair by the same time. The server allows 500 ms of difference. A rider on a chair sends no Moves. The first Move after it means that they got off.

**A place off the map.** The server drops the whole message, and the connection stays. The edges are settings of the server:

| Resort  | x             | y            | z             |
| ------- | ------------- | ------------ | ------------- |
| Rusutsu | -3640 to 1300 | -500 to 3000 | -5260 to 1000 |
| Hirafu  | -2240 to 2060 | -500 to 3000 | -1550 to 1270 |

**Limits.** A message can have up to 2,048 bytes. A page can send 20 a second over time, with room for a burst of 40.

## To the page

| Type   | Name    | Fields after the type byte                                                   |
| ------ | ------- | ---------------------------------------------------------------------------- |
| `0x81` | Welcome | version `u8`, your ID `u16`, Unix time `u64`, riders on this resort `u16`    |
| `0x82` | Frame   | see below                                                                    |
| `0x83` | Dots    | count `u16`, then x `i16` and z `i16` in whole metres for each               |
| `0x84` | Pong    | the number from the Ping `u32`, Unix time `u64`, riders on this resort `u16` |

"Riders on this resort" counts everyone who has said Hello, also this page and those who are still choosing a place.

A Frame has, in this order:

1. time `u32`
2. gone: count `u8`, then an ID `u16` for each
3. new: count `u8`, then ID `u16`, colour `u8`, name length `u8` and name for each
4. moves: count `u8`, then ID `u16`, age `i16`, flags `u8`, position 9 bytes and pose 80 bytes for each
5. chairs: count `u8`, then ID `u16`, lift `u8`, seat `u8`, departed `u32` for each

**Who is in it.** Each page gets the 30 nearest riders within 300 m, and keeps one it has until they are past 330 m or past 36th place. So it draws at most 36. The distance is through the air, with the height. The server chooses again every half a second.

**How often.** The server looks every 100 ms and sends no Frame when there is nothing to say. A page gets every pose of its nearest 10, and the latest pose of the others on every third tick. When the server's line is busy, that is the nearest 6, and every fifth tick.

- `age` is the Frame's time minus the pose's time, in ms, held to what fits an `i16`. It is negative for a pose from a clock that is ahead.
- A rider can be in `moves` more than once. Their poses are in order, the oldest first.
- A rider is always in `new` before or in the same Frame as their first move or chair. That first pose can be old, if they are paused.
- `gone` means "stop drawing them": they left, or they are no longer among your 30. They can be `new` again later, with the same ID while they stay connected.
- When a pose with flag bit 0 is left out, the next pose of that rider has the bit instead. So a jump is never missed.
- A chair comes once, when the rider first appears or takes it, and again only if the chair or the seat changes. After it, no moves means that they are still on it.
- The server gives each rider on a chair the lowest free seat number on it, from 0. It does not know how many seats a chair has, so a page has to decide what to do with a number that is too high.
- Everyone gets the same `departed` for the same chair, the one that its first rider sent.
- An ID is not used again for 60 s after its rider leaves.
- An ID belongs to one resort. The same number can be somebody else on the other one.

**How far in the past to draw.** To blend, a page needs the pose after the moment it shows. We measured how far back that moment has to be, on a line without delay, with a page that sends two poses every 200 ms:

| Riders                               | Half the time | 99% of the time |
| ------------------------------------ | ------------- | --------------- |
| The nearest 10                       | 250 ms        | 300 ms          |
| The others                           | 400 ms        | 500 ms          |
| The nearest 6, on a busy server line | 260 ms        | 370 ms          |
| The others, on a busy server line    | 620 ms        | 820 ms          |

The way through the internet comes on top, once from the other rider to the server and once from there to the page. So one delay for everybody is either too short for the far ones or needlessly long for the near ones. We suggest a delay for each rider: start at 350 ms, make it longer when a pose comes too late to be blended, and let it shrink slowly. A change of the delay has to be slow too, or the rider seems to change speed.

**Dots.** They come at the tick after a page turns them on, then every 2 s. They have everyone who is on the mountain, except the page's own rider, rounded to the nearest metre.

## Why a connection closes

| Code   | Meaning                                                      | What the page will do             |
| ------ | ------------------------------------------------------------ | --------------------------------- |
| `1012` | The server is restarting                                     | Come back after a random 1 to 5 s |
| `4000` | No message for 15 s, or no Hello within 5 s                  | Come back when the player does    |
| `4001` | Wrong protocol version                                       | Ask the player to reload          |
| `4002` | Name refused                                                 | Ask for another name              |
| `4003` | The server is full, or too many connections from one address | Try again in 30 s                 |
| `4004` | A broken message, or too many                                | Not come back by itself           |
| `4005` | The page reads too slowly                                    | Come back after 5 s               |
| `4006` | The invitation has expired                                   | Ask for a new link                |
| `4007` | Six riders have a place                                      | Try after one leaves              |
| `4008` | The old connection is still open                             | Try again shortly                 |

A browser reports `1006` when the network goes away or the server refuses the handshake. A page that has stopped reading altogether can also get it in place of `4005`, because the Close cannot reach it. The server cannot send a reason then. We suggest coming back after 5 s, and waiting longer each time it happens again.

## A fox run with friends

Open `/ws/fox` and send Join in place of Hello. The same limits and origin checks apply. The 16 random bytes of an invitation travel in the link after the # and inside the socket. Keep them out of the request, analytics and logs. A separate 16 byte ticket belongs to one page and never goes to another. Send the same ticket to return within 30 seconds. Leave gives up a place at once. The first friend still online becomes the host if the host goes away. When the last place is gone the link expires.

Only this group sees these riders. Welcome gives a rider their ID from 1 to 6. The Group message that follows gives the invitation, the line, the draw for the turns and five rolls, the assigned jackets and all the scores. Each change of line or retry gets a new number. An old number has no effect. Use Ping and Pong as usual to set the clock. In a private group the count in Pong is zero. Read Group for the count instead.

| Page          | Contents after the first byte                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------------------------------- |
| Join `10`     | `u8` line, 6 bytes of build, 16 bytes of invitation (all zeros to create), 16 bytes of ticket, then a whole Hello |
| Ready `11`    | `u32` number, `u8` ready, 0 or 1                                                                                  |
| Pick `12`     | `u32` number, `u8` line                                                                                           |
| Start `13`    | `u32` number                                                                                                      |
| Progress `14` | `u32` number, `u16` metres, `u32` score                                                                           |
| Finish `15`   | `u32` number, `u32` score                                                                                         |
| Out `16`      | `u32` number                                                                                                      |
| Vote `17`     | `u32` number, `u8` choice, 1 for the same ride or 2 for a new line                                                |
| Move `18`     | `u32` number, then a whole Move                                                                                   |
| Leave `19`    | Nothing                                                                                                           |

These tags are in hex. Lines follow the index in `src/engine/fox-index.ts`. Rusutsu has 0 to 16 and Hirafu has 17 to 31. Members need the same build. Only the host can pick or start. Picking a line clears all the ready marks. Start takes at least two people online, all ready. Each board goes 600 ms after the one ahead. The first starts after 4 s. The lowest score from the last run goes first. A newcomer waits for the next run if this one has started.

**Group, `90`.** The server sends a complete list on a change and twice a second during the ride. Frames are the same as on a public resort. Every rider can see the other five.

| Contents | Order                                                                                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Group    | 16 bytes of invitation, `u32` number, `u32` draw, `u8` line, `u8` host ID, `u8` phase, `u64` start and `u64` deadline in Unix ms, `u8` count, then that many riders     |
| Rider    | `u8` ID, `u8` colour, `u8` connected, `u8` status, `u8` order from 0, `u8` vote (0 until cast), `u16` metres, `u32` score, `u8` length in bytes, then the name in UTF-8 |

Phases from 0 are waiting, riding and results. Rider states from 0 are waiting, ready, riding, finished, out and waiting for the next run. Only finishers place. Scores come from each page and stay in this group. A run ends after 8 minutes or 60 seconds after the first finish, whichever comes first. The first vote starts 15 seconds for the rest. The most votes wins when all have voted or time runs out. A tie picks a new line. A zero deadline means no clock is running.

## Examples

Three of each public message and one of each private one. The bytes are in hex. The JSON has the same message with its raw numbers: positions in 1/256 m, and the 80 bytes of a pose in hex. `tests/examples.rs` makes them and checks that they are still right.

The poses are made up. The first is a rider standing straight, with the pelvis 893 mm above the board and no bone turned. A bone without a turn is `00 02 08 20`: the number `0x20080200`, where w is left out and x, y and z are 512, because 511.5 rounds up.

<!-- The examples start here. tests/examples.rs writes them. -->

### From the page

#### Hello, `0x01`

With a name:

```
01 01 05 04 59 75 6b 69
```

```json
{ "type": "hello", "version": 1, "colour": 5, "name": "Yuki" }
```

Without a name:

```
01 01 00 00
```

```json
{ "type": "hello", "version": 1, "colour": 0, "name": "" }
```

A name of 9 bytes:

```
01 01 0f 09 e9 9b aa e3 81 ae e5 ad 90
```

```json
{ "type": "hello", "version": 1, "colour": 15, "name": "雪の子" }
```

#### Move, `0x02`

Two poses, 100 ms apart:

```
02 02 17 64 f2 b9 00 00 50 fb 00 f4 01 00 cc f7 00 00 7d 03 00 00 00 02 08 20 00 02 08 20 00 02
08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02
08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 00
7b 64 f2 b9 00 c8 50 fb 9c f3 01 a8 c9 f7 88 ff e6 02 23 00 00 02 08 20 e5 01 38 21 cb 01 78 22
b2 01 a8 23 98 01 d8 24 7e 01 08 26 65 01 38 27 4c 01 68 28 34 01 88 29 1b 01 b8 2a 04 01 c8 2b
ed 00 e8 2c d6 00 f8 2d c0 00 f8 2e ab 00 f8 2f 96 00 f8 30 82 00 e8 31 6f 00 c8 32 0e fa
```

```json
{
  "type": "move",
  "poses": [
    {
      "time": 3119670295,
      "flags": 0,
      "at": [-307200, 128000, -537600],
      "pose": "00007d0300000002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200000"
    },
    {
      "time": 3119670395,
      "flags": 0,
      "at": [-307000, 127900, -538200],
      "pose": "88ffe602230000020820e5013821cb017822b201a8239801d8247e010826650138274c016828340188291b01b82a0401c82bed00e82cd600f82dc000f82eab00f82f9600f8308200e8316f00c8320efa"
    }
  ]
}
```

Just put somewhere else, by flag bit 0:

```
02 01 7b 64 f2 b9 01 00 01 00 00 00 00 00 ff ff 00 00 7d 03 00 00 00 02 08 20 00 02 08 20 00 02
08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02
08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 00
```

```json
{
  "type": "move",
  "poses": [
    {
      "time": 3119670395,
      "flags": 1,
      "at": [256, 0, -256],
      "pose": "00007d0300000002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200000"
    }
  ]
}
```

Falling in the air, by flag bits 1 and 2:

```
02 01 7b 64 f2 b9 06 ff ff ff 01 00 00 00 00 00 88 ff e6 02 23 00 00 02 08 20 e5 01 38 21 cb 01
78 22 b2 01 a8 23 98 01 d8 24 7e 01 08 26 65 01 38 27 4c 01 68 28 34 01 88 29 1b 01 b8 2a 04 01
c8 2b ed 00 e8 2c d6 00 f8 2d c0 00 f8 2e ab 00 f8 2f 96 00 f8 30 82 00 e8 31 6f 00 c8 32 0e fa
```

```json
{
  "type": "move",
  "poses": [
    {
      "time": 3119670395,
      "flags": 6,
      "at": [-1, 1, 0],
      "pose": "88ffe602230000020820e5013821cb017822b201a8239801d8247e010826650138274c016828340188291b01b82a0401c82bed00e82cd600f82dc000f82eab00f82f9600f8308200e8316f00c8320efa"
    }
  ]
}
```

#### Chair, `0x03`

Just boarded:

```
03 00 00 64 f2 b9 00 50 fb 00 f4 01 00 cc f7
```

```json
{ "type": "chair", "lift": 0, "departed": 3119670272, "at": [-307200, 128000, -537600] }
```

A minute later:

```
03 00 00 64 f2 b9 5c 7b fb 04 4f 02 f0 72 f7
```

```json
{ "type": "chair", "lift": 0, "departed": 3119670272, "at": [-296100, 151300, -560400] }
```

Another lift:

```
03 11 e0 1b f1 b9 01 00 00 ff ff ff 00 00 00
```

```json
{ "type": "chair", "lift": 17, "departed": 3119586272, "at": [1, -1, 0] }
```

#### Ping, `0x04`

The first:

```
04 01 00 00 00
```

```json
{ "type": "ping", "number": 1 }
```

Any number will do:

```
04 78 56 34 12
```

```json
{ "type": "ping", "number": 305419896 }
```

The highest:

```
04 ff ff ff ff
```

```json
{ "type": "ping", "number": 4294967295 }
```

#### Dots, `0x05`

On:

```
05 01
```

```json
{ "type": "dots", "on": true }
```

Off:

```
05 00
```

```json
{ "type": "dots", "on": false }
```

On again:

```
05 01
```

```json
{ "type": "dots", "on": true }
```

### To the page

#### Welcome, `0x81`

The first rider:

```
81 01 00 00 7b 64 f2 b9 a2 01 00 00 01 00
```

```json
{ "type": "welcome", "version": 1, "id": 0, "unix": 1798416000123, "riders": 1 }
```

One of many:

```
81 01 34 12 7b 64 f2 b9 a2 01 00 00 2c 03
```

```json
{ "type": "welcome", "version": 1, "id": 4660, "unix": 1798416000123, "riders": 812 }
```

The highest ID:

```
81 01 ff ff 7b 64 f2 b9 a2 01 00 00 88 13
```

```json
{ "type": "welcome", "version": 1, "id": 65535, "unix": 1798416000123, "riders": 5000 }
```

#### Frame, `0x82`

Somebody appears and moves:

```
82 7b 64 f2 b9 00 01 07 00 05 04 59 75 6b 69 01 07 00 8c 00 00 00 50 fb 00 f4 01 00 cc f7 00 00
7d 03 00 00 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20
00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20 00 02 08 20
00 02 08 20 00 02 08 20 00 02 08 20 00 00 00
```

```json
{
  "type": "frame",
  "time": 3119670395,
  "gone": [],
  "new": [{ "id": 7, "colour": 5, "name": "Yuki" }],
  "moves": [
    {
      "id": 7,
      "age": 140,
      "flags": 0,
      "at": [-307200, 128000, -537600],
      "pose": "00007d0300000002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200002082000020820000208200000"
    }
  ],
  "chairs": []
}
```

Two leave, one without a name sits on a chair, and one sends two poses:

```
82 df 64 f2 b9 02 03 00 ff ff 01 08 00 00 00 02 07 00 af 00 00 c8 50 fb 9c f3 01 a8 c9 f7 88 ff
e6 02 23 00 00 02 08 20 e5 01 38 21 cb 01 78 22 b2 01 a8 23 98 01 d8 24 7e 01 08 26 65 01 38 27
4c 01 68 28 34 01 88 29 1b 01 b8 2a 04 01 c8 2b ed 00 e8 2c d6 00 f8 2d c0 00 f8 2e ab 00 f8 2f
96 00 f8 30 82 00 e8 31 6f 00 c8 32 0e fa 07 00 4b 00 02 90 51 fb 38 f3 01 50 c7 f7 88 ff e6 02
23 00 00 02 08 20 e5 01 38 21 cb 01 78 22 b2 01 a8 23 98 01 d8 24 7e 01 08 26 65 01 38 27 4c 01
68 28 34 01 88 29 1b 01 b8 2a 04 01 c8 2b ed 00 e8 2c d6 00 f8 2d c0 00 f8 2e ab 00 f8 2f 96 00
f8 30 82 00 e8 31 6f 00 c8 32 0e fa 01 08 00 00 01 00 64 f2 b9
```

```json
{
  "type": "frame",
  "time": 3119670495,
  "gone": [3, 65535],
  "new": [{ "id": 8, "colour": 0, "name": "" }],
  "moves": [
    {
      "id": 7,
      "age": 175,
      "flags": 0,
      "at": [-307000, 127900, -538200],
      "pose": "88ffe602230000020820e5013821cb017822b201a8239801d8247e010826650138274c016828340188291b01b82a0401c82bed00e82cd600f82dc000f82eab00f82f9600f8308200e8316f00c8320efa"
    },
    {
      "id": 7,
      "age": 75,
      "flags": 2,
      "at": [-306800, 127800, -538800],
      "pose": "88ffe602230000020820e5013821cb017822b201a8239801d8247e010826650138274c016828340188291b01b82a0401c82bed00e82cd600f82dc000f82eab00f82f9600f8308200e8316f00c8320efa"
    }
  ],
  "chairs": [{ "id": 8, "lift": 0, "seat": 1, "departed": 3119670272 }]
}
```

Somebody who paused is only gone:

```
82 03 78 f2 b9 01 07 00 00 00 00
```

```json
{
  "type": "frame",
  "time": 3119675395,
  "gone": [7],
  "new": [],
  "moves": [],
  "chairs": []
}
```

#### Dots, `0x83`

Nobody else:

```
83 00 00
```

```json
{ "type": "dots", "dots": [] }
```

One:

```
83 01 00 50 fb cc f7
```

```json
{ "type": "dots", "dots": [[-1200, -2100]] }
```

Three:

```
83 03 00 00 00 ff ff 14 05 e8 03 c8 f1 74 eb
```

```json
{
  "type": "dots",
  "dots": [
    [0, -1],
    [1300, 1000],
    [-3640, -5260]
  ]
}
```

#### Pong, `0x84`

To the first Ping:

```
84 01 00 00 00 7b 64 f2 b9 a2 01 00 00 01 00
```

```json
{ "type": "pong", "number": 1, "unix": 1798416000123, "riders": 1 }
```

Any number comes back:

```
84 78 56 34 12 9b b2 f2 b9 a2 01 00 00 2c 03
```

```json
{ "type": "pong", "number": 305419896, "unix": 1798416020123, "riders": 812 }
```

The highest:

```
84 ff ff ff ff bb 00 f3 b9 a2 01 00 00 88 13
```

```json
{ "type": "pong", "number": 4294967295, "unix": 1798416040123, "riders": 5000 }
```

### Friends

Join:

```
10 07 34 34 34 34 34 34 22 22 22 22 22 22 22 22 22 22 22 22 22 22 22 22 55 55 55 55 55 55 55 55
55 55 55 55 55 55 55 55 01 01 02 06 e9 9b aa e5 ad 90
```

```json
{
  "type": "join",
  "line": 7,
  "colour": 2,
  "name": "雪子",
  "build": "343434343434",
  "key": "22222222222222222222222222222222",
  "ticket": "55555555555555555555555555555555"
}
```

Ready:

```
11 ef 02 00 00 01
```

```json
{ "type": "ready", "number": 751, "data": 1 }
```

Pick:

```
12 ef 02 00 00 0c
```

```json
{ "type": "pick", "number": 751, "data": 12 }
```

Start:

```
13 ef 02 00 00
```

```json
{ "type": "start", "number": 751, "data": null }
```

Progress:

```
14 ef 02 00 00 af 01 67 28 00 00
```

```json
{ "type": "progress", "number": 751, "data": [431, 10343] }
```

Finish:

```
15 ef 02 00 00 ff 2a 01 00
```

```json
{ "type": "finish", "number": 751, "data": 76543 }
```

Out:

```
16 ef 02 00 00
```

```json
{ "type": "out", "number": 751, "data": null }
```

Vote:

```
17 ef 02 00 00 02
```

```json
{ "type": "vote", "number": 751, "data": 2 }
```

Move:

```
18 ef 02 00 00 02 01 53 64 f2 b9 01 01 00 00 07 00 00 09 00 00 03 03 03 03 03 03 03 03 03 03 03
03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03
03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03 03
03 03 03 03 03
```

```json
{
  "type": "move",
  "number": 751,
  "data": "02015364f2b9010100000700000900000303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303"
}
```

Leave:

```
19
```

```json
{ "type": "leave" }
```

Group:

```
90 22 22 22 22 22 22 22 22 22 22 22 22 22 22 22 22 ef 02 00 00 be e3 d3 cd 07 01 01 7b 64 f2 b9
a2 01 00 00 db 4e f3 b9 a2 01 00 00 02 01 02 01 03 01 00 8e 03 ff 2a 01 00 06 e9 9b aa e5 ad 90
02 03 00 02 00 00 af 01 67 28 00 00 00
```

```json
{
  "type": "group",
  "key": "22222222222222222222222222222222",
  "number": 751,
  "draw": 3453215678,
  "line": 7,
  "host": 1,
  "phase": "riding",
  "start": 1798416000123,
  "until": 1798416060123,
  "riders": [
    {
      "id": 1,
      "colour": 2,
      "name": "雪子",
      "connected": true,
      "status": "finished",
      "order": 1,
      "vote": 0,
      "metres": 910,
      "score": 76543
    },
    {
      "id": 2,
      "colour": 3,
      "name": "",
      "connected": false,
      "status": "riding",
      "order": 0,
      "vote": 0,
      "metres": 431,
      "score": 10343
    }
  ]
}
```

<!-- The examples end here. -->

## What the page does

The server does not need this part.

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

- Show them about 250 ms in the past, and blend between the two poses around that time. The tests showed that this is too short for most, see "How far in the past to draw" above. Do not blend across flag bit 0 or a gap of more than 30 m.
- A rider on a chair sits in one fixed pose, at the place on the cable that `departed` and the clock give.
- When the game is paused or the map is open, send the last pose once a second. After 2 minutes, close the connection.
- After a pause, set the lifts' clock from the server's again.
