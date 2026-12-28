// The connection to the live server, with a socket and a clock that are made up.

import { beforeEach, describe, expect, test } from 'bun:test'
import { type Heard, Live, type Note, type Socket, type World } from '../src/engine/live'
import { FALLING, MOVED, type Pose } from '../src/engine/wire'

let time = 0,
  chance = 0,
  jobs: { at: number; run: () => void }[] = [],
  sockets: Fake[] = [],
  heard: string[] = [],
  notes: Note[] = []

class Fake implements Socket {
  binaryType = ''
  readyState = 0
  bufferedAmount = 0
  private readonly told: { [K in keyof Heard]?: (e: Heard[K]) => void } = {}
  out: { at: number; b: Uint8Array }[] = []
  ended: number | null = null
  constructor(readonly url: string) {
    sockets.push(this)
  }
  addEventListener<K extends keyof Heard>(type: K, then: (e: Heard[K]) => void) {
    Object.assign(this.told, { [type]: then })
  }
  send(b: Uint8Array) {
    this.out.push({ at: time, b })
  }
  close() {
    this.readyState = 3
    this.ended = time
  }
  // What the other side does.
  accept(skew = 0) {
    this.readyState = 1
    this.told.open!(null)
    const b = new DataView(new ArrayBuffer(14))
    b.setUint8(0, 0x81)
    b.setUint8(1, 1)
    b.setBigUint64(4, BigInt(time + skew), true)
    this.told.message!({ data: b.buffer })
  }
  drop(code: number) {
    this.readyState = 3
    this.told.close!({ code })
  }
  pong(number: number, unix: number) {
    const b = new DataView(new ArrayBuffer(15))
    b.setUint8(0, 0x84)
    b.setUint32(1, number, true)
    b.setBigUint64(5, BigInt(Math.round(unix)), true)
    this.told.message!({ data: b.buffer })
  }
  kind = (type: number) => this.out.filter((m) => m.b[0] === type)
}

const world: World = {
  now: () => time,
  random: () => chance,
  open: (url) => new Fake(url),
  after: (ms, then) => {
    const job = { at: time + ms, run: then }
    jobs.push(job)
    return () => (jobs = jobs.filter((j) => j !== job))
  },
}
/** Let the clock run. `each` happens every tenth of a second. */
function pass(ms: number, each = () => {}) {
  const end = time + ms
  let beat = time + 100
  for (;;) {
    const next = jobs.reduce<(typeof jobs)[number] | null>((a, b) => (!a || b.at < a.at ? b : a), null)
    if (beat <= end && (!next || beat <= next.at)) {
      time = beat
      beat += 100
      each()
    } else if (next && next.at <= end) {
      time = Math.max(time, next.at)
      jobs = jobs.filter((j) => j !== next)
      next.run()
    } else break
  }
  time = end
}
const newest = () => sockets.at(-1)!
const pose = (flags = 0): Pose => ({ time: time % 2 ** 32, flags, at: [1, 2, 3], pose: new Uint8Array(80) })

let live: Live
function start(name = 'Yuki') {
  live = new Live(
    'ws://here/ws/rusutsu',
    5,
    name,
    {
      frame: () => heard.push('frame'),
      dots: () => heard.push('dots'),
      lost: () => heard.push('lost'),
      note: (n) => notes.push(n),
    },
    world,
  )
  live.start()
  return live
}

beforeEach(() => {
  time = 1798416000123
  chance = 0.5
  jobs = []
  sockets = []
  heard = []
  notes = []
})

test('it says Hello once, and then five Pings', () => {
  start()
  expect(sockets.length).toBe(1)
  newest().accept()
  pass(900)
  expect(newest().out.map((m) => m.b[0])).toEqual([1, 4, 4, 4, 4, 4])
  expect(newest().out[0].b).toEqual(new Uint8Array([1, 1, 5, 4, 0x59, 0x75, 0x6b, 0x69]))
})

test('a Ping goes out every 10 s to a player who is still choosing a place', () => {
  start()
  newest().accept()
  pass(100_000, () => live.here())
  const at = newest()
    .kind(4)
    .slice(4)
    .map((m) => m.at)
  expect(at.length).toBeGreaterThanOrEqual(9)
  for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeLessThanOrEqual(11_000)
  // The server hangs up after 15 s of silence.
  expect(newest().kind(2)).toEqual([])
  expect(sockets.length).toBe(1)
})

test('the clock comes from the answer that was quickest there and back', () => {
  start()
  newest().accept(5000)
  pass(20)
  expect(Math.abs(live.now() - (time + 5000))).toBeLessThan(25)
  // The server is 5040 ms ahead. The first answer takes 300 ms and most of that on the way back, the third 40 ms.
  const ahead = 5040,
    from = time
  const answer = (n: number, there: number, back: number) => {
    const s = newest().kind(4)[n - 1].at
    time = s + there + back
    newest().pong(n, s + there + ahead)
  }
  pass(1000)
  answer(1, 20, 280)
  expect(live.now() - time).toBeCloseTo(ahead - 130, 0)
  answer(3, 22, 18)
  expect(live.now() - time).toBeCloseTo(ahead + 2, 0)
  answer(2, 10, 400)
  expect(live.now() - time).toBeCloseTo(ahead + 2, 0)
  time = from + 2000
})

test('it follows when the clock of the computer is changed', () => {
  start()
  newest().accept(0)
  pass(1000)
  newest().pong(1, newest().kind(4)[0].at + 10)
  time += 3_600_000
  live.here()
  pass(1100)
  const s = newest().kind(4).at(-1)!
  newest().pong(s.b[1], s.at - 3_600_000 + 20)
  expect(Math.abs(live.now() - (time - 3_600_000))).toBeLessThan(1200)
})

describe('poses', () => {
  test('two share a message, and none go out before there is a connection', () => {
    start()
    live.pose(pose())
    newest().accept()
    for (let i = 0; i < 10; i++) live.pose(pose())
    const moves = newest().kind(2)
    expect(moves.length).toBe(5)
    expect(moves.every((m) => m.b[1] === 2 && m.b.length === 190)).toBe(true)
  })

  test('are left out while the line is stuck', () => {
    start()
    newest().accept()
    newest().bufferedAmount = 100_000
    for (let i = 0; i < 10; i++) live.pose(pose())
    expect(newest().kind(2)).toEqual([])
  })

  test('go on once a second while the ride stands still, and say only once that the rider was moved', () => {
    start()
    newest().accept()
    live.pose(pose(MOVED | FALLING))
    live.rest(true)
    pass(10_000, () => live.here())
    const moves = newest().kind(2)
    expect(moves.length).toBeGreaterThanOrEqual(10)
    expect(moves.length).toBeLessThanOrEqual(12)
    expect(moves.map((m) => m.b[6])).toEqual([MOVED | FALLING, ...moves.slice(1).map(() => FALLING)])
    const last = new DataView(moves.at(-1)!.b.buffer).getUint32(2, true)
    expect(last).toBe(moves.at(-1)!.at % 2 ** 32)
    live.rest(false)
    pass(5000, () => live.here())
    expect(newest().kind(2).length).toBe(moves.length)
  })

  test('a rider who stands still on a lift stays on it', () => {
    start()
    newest().accept()
    live.chair(3, time - 9000, [1, 2, 3])
    live.rest(true)
    pass(5000)
    expect(newest().kind(2)).toEqual([])
    expect(newest().kind(3).length).toBeGreaterThanOrEqual(5)
    expect(
      new Set(
        newest()
          .kind(3)
          .map((m) => String(m.b)),
      ).size,
    ).toBe(1)
  })

  test('a new connection hears at once from a rider who stands still', () => {
    start()
    newest().accept()
    live.pose(pose())
    live.rest(true)
    newest().drop(1012)
    pass(3100)
    expect(sockets.length).toBe(2)
    newest().accept()
    expect(newest().kind(2).length).toBe(1)
  })
})

test('the dots are asked for when the view opens, and again after a new connection', () => {
  start()
  live.watch(true)
  newest().accept()
  expect(
    newest()
      .kind(5)
      .map((m) => m.b[1]),
  ).toEqual([1])
  live.watch(false)
  live.watch(true)
  expect(
    newest()
      .kind(5)
      .map((m) => m.b[1]),
  ).toEqual([1, 0, 1])
  newest().drop(4005)
  pass(5000)
  newest().accept()
  expect(
    newest()
      .kind(5)
      .map((m) => m.b[1]),
  ).toEqual([1])
})

test('a new name takes a new connection', () => {
  start('')
  newest().accept()
  live.rename('')
  expect(sockets.length).toBe(1)
  live.rename('Aki')
  expect(sockets.length).toBe(2)
  expect(sockets[0].ended).not.toBeNull()
  expect(heard).toEqual(['lost'])
  newest().accept()
  expect(Array.from(newest().out[0].b.subarray(3))).toEqual([3, 0x41, 0x6b, 0x69])
})

/** How long it takes until the page calls again, or null when it does not within ten minutes. */
function wait(code: number, there = true) {
  const n = sockets.length,
    from = time
  newest().drop(code)
  for (let i = 0; i < 6000 && sockets.length === n; i++) pass(100, () => there && live.here())
  return sockets.length === n ? null : time - from
}

describe('when the connection closes with', () => {
  test('1012, it comes back after a random 1 to 5 s', () => {
    start()
    for (const [random, ms] of [
      [0, 1000],
      [0.5, 3000],
      [0.999, 5000],
    ]) {
      chance = random
      newest().accept()
      expect(wait(1012)).toBeCloseTo(ms, -2)
    }
    expect(heard).toEqual(['lost', 'lost', 'lost'])
  })

  test('4000, it comes back when the player does', () => {
    start()
    newest().accept()
    pass(20_000)
    expect(wait(4000, false)).toBeNull()
    live.here()
    expect(sockets.length).toBe(2)
    // Somebody who is riding is here already.
    newest().accept()
    live.here()
    expect(wait(4000)).toBeLessThan(1500)
  })

  test('4001, it stays away and says that the page is old', () => {
    start()
    newest().accept()
    expect(wait(4001)).toBeNull()
    expect(notes).toEqual(['old'])
  })

  test('4002, it comes back without the name and asks for another', () => {
    start()
    newest().accept()
    expect(wait(4002)).toBeLessThan(200)
    newest().accept()
    expect([...newest().out[0].b]).toEqual([1, 1, 5, 0])
    expect(notes).toEqual(['name'])
  })

  test('4003, it comes back after 30 s', () => {
    start()
    newest().accept()
    expect(wait(4003)).toBeCloseTo(30_000, -3)
  })

  test('4004, it does not come back by itself', () => {
    start()
    newest().accept()
    expect(wait(4004)).toBeNull()
    expect(notes).toEqual([])
  })

  test('4005, it comes back after 5 s', () => {
    start()
    newest().accept()
    expect(wait(4005)).toBeCloseTo(5000, -3)
  })

  test('1006, it waits longer each time, up to 80 s', () => {
    start()
    const waits = Array.from({ length: 7 }, () => wait(1006)!)
    ;[5, 10, 20, 40, 80, 80, 80].forEach((s, i) => expect(waits[i]).toBeCloseTo(s * 1000, -3))
    // A connection that worked starts the waits again.
    newest().accept()
    expect(wait(1006)).toBeCloseTo(5000, -3)
  })
})

test('an answer that never comes counts as no connection', () => {
  start()
  pass(13_100, () => live.here())
  expect(sockets[0].ended).not.toBeNull()
  pass(5000, () => live.here())
  expect(sockets.length).toBe(2)
})

test('after 2 minutes without the player it hangs up, and it comes back with them', () => {
  start()
  newest().accept()
  live.pose(pose())
  live.rest(true)
  pass(119_000)
  expect(newest().ended).toBeNull()
  pass(2000)
  expect(newest().ended).not.toBeNull()
  expect(heard).toEqual(['lost'])
  pass(600_000)
  expect(sockets.length).toBe(1)
  live.here()
  expect(sockets.length).toBe(2)
})

test('it is quiet after it has been stopped', () => {
  start()
  newest().accept()
  live.stop()
  pass(300_000, () => live.here())
  expect(sockets.length).toBe(1)
  expect(jobs).toEqual([])
  expect(newest().ended).not.toBeNull()
})

test('a browser that will not open a socket is no trouble', () => {
  const refuses = {
    ...world,
    open: () => {
      throw new Error('no')
    },
  }
  const one = new Live('ws://here', 0, '', { frame() {}, dots() {}, lost() {}, note() {} }, refuses)
  one.start()
  pass(60_000, () => one.here())
  expect(one.on).toBe(false)
  one.stop()
})
