// The messages of the live server. live/PROTOCOL.md has three examples of each, and this reads them from there.

import { describe, expect, test } from 'bun:test'
import { CREATE, invitation, join, leave, readGroup, turn, type Join, type Command } from '../src/engine/friend-wire'
import { LINES } from '../src/engine/fox-index'
import { at, chair, dots, hello, move, ping, read, whole, type Pose } from '../src/engine/wire'

const text = await Bun.file(new URL('../live/PROTOCOL.md', import.meta.url)).text(),
  bytes = (hex: string) =>
    new Uint8Array(
      hex
        .trim()
        .split(/\s+/)
        .map((b) => Number.parseInt(b, 16)),
    ),
  hex = (b: Uint8Array) => Buffer.from(b).toString('hex')

interface Example {
  name: string
  wire: Uint8Array<ArrayBuffer>
  says: Record<string, unknown> & { type: string }
}
/** The examples under a heading, up to the next heading of the same size. */
function examples(heading: string): Example[] {
  const from = text.indexOf(`\n### ${heading}\n`),
    part = text.slice(from, text.indexOf('\n### ', from + 1) > 0 ? text.indexOf('\n### ', from + 1) : undefined)
  return [...part.matchAll(/\n([^\n]+):\n\n```\n([\da-f\s]+?)\n```\n\n```json\n([\s\S]+?)\n```/g)].map(
    ([, name, wire, json]) => ({
      name,
      wire: bytes(wire),
      says: JSON.parse(json) as Example['says'],
    }),
  )
}

const pose = (hexed: string) => new Uint8Array(Buffer.from(hexed, 'hex'))
/** The same message with its numbers as the document writes them: raw steps, and poses in hex. */
const raw = (m: unknown): unknown =>
  JSON.parse(
    JSON.stringify(m, (key, v: unknown) =>
      key === 'at' ? (v as number[]).map((n) => n * 256) : key === 'pose' ? hex(v as Uint8Array) : v,
    ),
  )
interface Sent {
  colour: number
  name: string
  poses: { time: number; flags: number; at: number[]; pose: string }[]
  lift: number
  departed: number
  at: number[]
  number: number
  on: boolean
}
const metres = (p: number[]) => p.map((v) => v / 256)
const MAKE: Record<string, (s: Sent) => Uint8Array> = {
  hello: (s) => hello(s.colour, s.name),
  move: (s) => move(s.poses.map((p): Pose => ({ ...p, at: metres(p.at), pose: pose(p.pose) }))),
  chair: (s) => chair(s.lift, s.departed, metres(s.at)),
  ping: (s) => ping(s.number),
  dots: (s) => dots(s.on),
}

describe('what the page sends', () => {
  const all = examples('From the page')
  test('the document has all of them', () => {
    expect(all.length).toBe(15)
  })
  test.each(all.map((e) => [`${e.says.type}: ${e.name}`, e] as const))('%s', (_, { wire, says }) => {
    expect(hex(MAKE[says.type](says as unknown as Sent))).toBe(hex(wire))
  })
})

describe('what the server sends', () => {
  const all = examples('To the page')
  test('the document has all of them', () => {
    expect(all.length).toBe(12)
  })
  test.each(all.map((e) => [`${e.says.type}: ${e.name}`, e] as const))('%s', (_, { wire, says }) => {
    expect(raw(read(wire.buffer))).toEqual(says)
  })
})

test('a message that is cut short or unknown is no message', () => {
  for (const { wire } of examples('To the page')) {
    for (let n = 0; n < wire.length; n++) expect(read(wire.slice(0, n).buffer)).toBeNull()
    expect(read(new Uint8Array([...wire, 0]).buffer)).toBeNull()
  }
  expect(read(new Uint8Array([0x99, 1, 2, 3]).buffer)).toBeNull()
})

test('random bytes never throw', () => {
  for (let i = 0; i < 20_000; i++) {
    const b = crypto.getRandomValues(new Uint8Array(1 + (i % 200)))
    b[0] = 0x81 + (i % 4)
    read(b.buffer)
  }
})

test('a time of 32 bits becomes whole again, also just before and after it starts from 0', () => {
  const turn = 419 * 2 ** 32
  for (const now of [turn - 5000, turn - 1, turn, turn + 1, turn + 90_000, 1798416000123])
    for (const off of [-900_000, -12_000, -1, 0, 1, 350, 20 * 86_400_000]) {
      const time = now + off
      expect(whole(time % 2 ** 32, now)).toBe(time)
    }
})

test('a place too far away for the message stays at the edge of what fits', () => {
  expect(at([1e9, -1e9, 0])).toEqual([8388607, -8388608, 0])
  expect(at([Number.NaN, 1, 2])).toEqual([0, 256, 512])
})

describe('private fox runs', () => {
  const all = examples('Friends')
  test('the protocol and the line index agree', () => {
    expect(all.length).toBe(11)
    expect(LINES.length).toBe(32)
    expect(LINES.every(({ resort }, i) => resort === (i < 17 ? 'rusutsu' : 'hirafu'))).toBe(true)
  })
  test.each(all.map((e) => [e.name, e] as const))('%s', (_, { wire, says }) => {
    if (says.type === 'group') {
      expect(raw(readGroup(wire.buffer))).toEqual(says)
      expect(read(wire.buffer)).toBeNull()
      for (let n = 0; n < wire.length; n++) expect(readGroup(wire.slice(0, n).buffer)).toBeNull()
      expect(readGroup(new Uint8Array([...wire, 0]).buffer)).toBeNull()
      return
    }
    const bytes =
      says.type === 'join'
        ? join(says as unknown as Join)
        : says.type === 'leave'
          ? leave()
          : turn(
              says.number as number,
              says.type === 'move'
                ? { type: 'move', data: Buffer.from(says.data as string, 'hex') }
                : (says as unknown as Command),
            )
    expect(hex(bytes)).toBe(hex(wire))
  })
  test('a broken link never opens a new group', () => {
    expect(invitation('')).toBe(CREATE)
    expect(invitation('#' + 'A4'.repeat(16))).toBe('a4'.repeat(16))
    for (const hash of ['#', '#' + CREATE, '#' + 'w'.repeat(32), '#short', '#' + 'ff'.repeat(17), 'a'.repeat(33)])
      expect(invitation(hash)).toBeNull()
  })
  test('a broken count, line, rider, clock or vote cannot be shown', () => {
    const wire = all.find((e) => e.says.type === 'group')!.wire
    for (const [index, value] of [
      [0, 0x82],
      [25, 32],
      [26, 7],
      [27, 3],
      [35, 250],
      [43, 255],
      [44, 7],
      [44, 0],
      [45, 0],
      [46, 16],
      [47, 2],
      [48, 6],
      [49, 6],
      [50, 3],
      [57, 250],
      [64, 1],
    ]) {
      const changed = wire.slice()
      changed[index] = value
      expect(readGroup(changed.buffer)).toBeNull()
    }
  })
})
