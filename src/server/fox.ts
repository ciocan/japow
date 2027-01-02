// The page sends no line or terrain. Each day's course comes from the same
// surveys and bends as the game, cropped to keep a replay small.
import { dailyFox, dailyRolls } from '../engine/fox-book'
import { LINES } from '../engine/fox-index'
import type { Jumps, Point, Splits } from '../engine/fox-line'
import { CONTACT, PRACTICE, RESORT, type Game, type Replayed } from '../engine/module'

type Lift = { about: number[]; line: number[] }
type Track = { about: number[]; line: number[]; birds: number[]; finish: Point; splits?: Splits; rolls: Jumps[] }
export type Course = {
  id: string
  tracks: Track[]
  left: number
  top: number
  width: number
  height: number
  wide: number
  first: number
  lifts: Lift[]
  walls: number[]
}

/** One file holds all the ways down a named line. Eight byte alignment for each layer. */
function survey(bytes: Uint8Array) {
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
  const map = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + size))) as Course
  const cells = map.width * map.height
  let at = 8 + ((size + 7) & ~7)
  function block(length: number) {
    const from = at
    at += (length + 7) & ~7
    return from
  }
  const heights = block(2 * cells),
    across = block(2 * cells),
    groom = block(cells),
    first = block(4 * map.first)
  if (at > bytes.length || cells <= 0) throw Error('Missing course data')
  return { map, bytes, cells, heights, across, groom, first, wood: at }
}

type Fetch = (path: string) => Promise<Response>
async function load(id: string, fetch: Fetch) {
  const res = await fetch('/resorts/checks/' + id + '.bin')
  if (!res.ok || !res.body) throw Error('Missing course')
  const body = res.body.pipeThrough(new DecompressionStream('gzip'))
  const course = survey(new Uint8Array(await new Response(body).arrayBuffer()))
  if (course.map.id !== id) throw Error('Wrong course')
  return course
}

/** The module is shared with the ordinary leaderboard. Do no asynchronous work
 * between preparing a hill and reading back the last frame. */
function replay(game: Game, data: ReturnType<typeof survey>, path: number, day: string, moves: Uint8Array): Replayed {
  const { map, bytes, cells, heights, across, groom, first, wood } = data
  const track = map.tracks[path]
  const { e, state } = game
  const reserved = bytes.length + moves.length
  const base = game.reserve(reserved)
  try {
    const memory = e.memory.buffer
    const stage = game.stage
    const scratch = stage.byteOffset
    const room = new Float64Array(memory, scratch, stage.length / 2)
    const source = new Uint8Array(memory, base, reserved)
    source.set(bytes)
    source.set(moves, bytes.length)
    for (const [i, lift] of map.lifts.entries()) {
      room.set(lift.about)
      const start = lift.about.length * 2
      stage.set(lift.line, start)
      e.jp_hill_lift(state, i, scratch + 4 * start, lift.line.length, scratch, lift.about.length)
    }
    room.set(map.walls)
    e.jp_hill_walls(state, scratch, map.walls.length)
    stage.set(track.about)
    e.jp_hill_set(state, scratch, track.about.length)
    game.start(1, PRACTICE + RESORT + CONTACT)
    const jumps = track.rolls[dailyRolls(day, track.rolls.length)]
    if (
      game.foxRun(new Float32Array(track.line), new Float32Array(track.birds), track.finish, jumps, track.splits) !==
      track.birds.length / 3
    )
      throw Error('Invalid course')
    const frames = e.jp_fox_replay(
      state,
      scratch,
      stage.length - 5,
      map.left,
      map.top,
      map.width,
      map.height,
      base + heights,
      cells,
      base + across,
      cells,
      base + groom,
      cells,
      map.wide,
      base + first,
      map.first,
      base + wood,
      Math.floor((bytes.length - wood) / 4),
      base + bytes.length,
      moves.length,
      scratch + stage.byteLength - 20,
      5,
    )
    const [ended, score, metres, how, flock] = stage.subarray(-5)
    return { ended: ended === 1, score, metres, how, flock, frames }
  } finally {
    e.blood_free(base, reserved)
  }
}

export function foxJudge(game: Game, fetch: Fetch) {
  let last: ReturnType<typeof survey> | undefined
  return async (day: string, moves: Uint8Array) => {
    const { line, path } = dailyFox(LINES, day)
    const data = last?.map.id === line.id ? last : await load(line.id, fetch)
    last = data
    return replay(game, data, path, day, moves)
  }
}
