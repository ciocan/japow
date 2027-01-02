// The page sees the whole survey. The worker sees only the strip around the chosen line.
import { expect, test } from 'bun:test'
import { gzipSync } from 'node:zlib'
import { course } from '../tools/fox-terrain'
import { foxJudge } from '../src/server/fox'
import { LINES } from '../src/engine/fox-index'
import { dailyFox, dailyRolls, pathId } from '../src/engine/fox-book'
import { runs as west } from '../src/engine/fox-rusutsu'
import { runs as east } from '../src/engine/fox-hirafu'
import { prepare, place } from '../src/engine/fox-line'
import { JUMP, GRAB, MOVE, SPIN_LEFT, BACK } from '../src/engine/module'
import { Scenery } from '../src/engine/scenery'
import { RANKED } from '../src/engine/mode'
import { Recorder, pack, unpack } from '../src/engine/recording'
import { loadGame } from './ride'
import { mountain, rusutsu, turn } from './hill'

const judge = await loadGame()
const sceneModule = await WebAssembly.compile(
  await Bun.file(new URL('../src/engine/resort.wasm', import.meta.url)).arrayBuffer(),
)
const hirafu = await mountain('hirafu')
const days = new Map<string, string>()
for (let i = 0; i < 365; i++) {
  const day = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)
  const { line, path } = dailyFox(LINES, day)
  days.set(pathId(line, path), day)
}

// The quick suite makes three crops in memory. The long check reads every file
// produced for the worker and alternates the same judge between mountains.
const all = Bun.env.JAPOW_FOX_ALL === '1'
const scenes = new Map([
  [rusutsu, rusutsu.made ? new Scenery(new WebAssembly.Instance(sceneModule), rusutsu.resort) : null],
  [hirafu, hirafu.made ? new Scenery(new WebAssembly.Instance(sceneModule), hirafu.resort) : null],
])
const tapes = new Map([
  [rusutsu, new Recorder(rusutsu.ride)],
  [hirafu, new Recorder(hirafu.ride)],
])
const mountainRun = new Uint8Array(300 * MOVE)
for (let i = 0; i < mountainRun.length; i += MOVE) mountainRun[i] = 167
const expected = judge.replay(1, RANKED, mountainRun)

test.skipIf(!rusutsu.made)('following the fox outside the daily challenge leaves no recording', () => {
  const game = rusutsu.ride,
    tape = tapes.get(rusutsu)!
  const { start, line, birds, finish, jumps, splits } = prepare(west[0], rusutsu.resort)
  tape.reset()
  game.startHill(start.x, start.z, start.dir)
  expect(game.foxRun(line, birds, finish, jumps, splits)).toBe(30)
  game.frame(1 / 60, 0, 0, 0, 0.46, 300, 1, tape.at)
  expect(tape.moves).toBeNull()
})

const paths = all ? [...days.keys()] : ['white-2', 'centre-2', 'isola']
for (const id of paths) {
  const day = days.get(id)!
  const { line, path } = dailyFox(LINES, day)
  const there = line.resort === 'rusutsu' ? rusutsu : hirafu
  const run = (there === rusutsu ? west : east).find((r) => r.id === id)!
  test.skipIf(!there.made)('replay the daily ride on ' + id + ' with the same trees and points', async () => {
    const { ride: g, resort } = there
    const scene = scenes.get(there)!,
      recording = tapes.get(there)!
    scene.reset()
    recording.reset()
    const rolls = run.rolls[dailyRolls(day, run.rolls.length)]
    const { start, line: xy, birds, finish, splits } = prepare(run, resort, rolls)
    g.startHill(start.x, start.z, start.dir)
    expect(g.foxRun(xy, birds, finish, rolls, splits, true)).toBe(30)
    let jump = 0,
      brake = false,
      hand = 0
    const trick = id !== 'white-2'
    for (let i = 0; i < 30000 && g.way.on && !g.way.home; i++) {
      const way = g.way,
        h = g.hud
      const s = way.along,
        lip = rolls[jump] ?? Infinity
      const [x, z] = trick ? place(xy, s + 6 + 0.35 * h.speed, 0) : [way.fox.x, way.fox.z]
      const angle = turn(Math.atan2(x - h.x, h.z - z) - h.dir)
      const reach = trick && (s >= lip - 5.5 || s - (rolls[jump - 1] ?? -100) < 3.6)
      const steer = i < 6 || reach ? 0 : Math.min(1, Math.max(-1, angle * 2.2))
      let keys = 0
      if (trick && s >= lip) {
        keys = JUMP | SPIN_LEFT | (jump === 0 ? BACK : 0)
        if (jump === 0) hand = 36
        jump++
      }
      brake =
        i >= 6 &&
        trick &&
        s < lip - 9 &&
        s - (rolls[jump - 1] ?? -100) > 20 &&
        !reach &&
        !h.air &&
        h.speed > (brake ? 11.2 : 12.5) &&
        Math.abs(angle) < (brake ? 0.14 : 0.08)
      g.fillHill()
      const trees = scene.nearby(g.boardX, g.boardZ)
      if (trees) g.plantHill(trees)
      const dt = id === 'white-2' ? [0.02, 0.024, 1 / 60][i % 3] : 1 / 60
      g.frame(dt, steer, brake ? 2 : hand ? 1 : 0, brake ? GRAB : keys, 0.46, 300, 1, recording.at)
      if (hand) hand--
    }
    expect(g.way.home).toBe(true)
    if (trick) expect(g.foxScore().tricks).toBeGreaterThan(0)
    const moves = await unpack(judge, await pack(g, recording.moves!))
    expect(moves.length).toBeGreaterThan(100 * MOVE)
    let loads = 0
    const replay = foxJudge(judge, (url) => {
      expect(url).toBe('/resorts/checks/' + line.id + '.bin')
      loads++
      return Promise.resolve(
        new Response(all ? Bun.file('public' + url) : gzipSync(course(resort, scene, line), { level: 3 })),
      )
    })
    expect(pathId(line, path)).toBe(id)
    expect(await replay(day, moves)).toMatchObject({
      ended: true,
      frames: moves.length / MOVE,
      score: g.hud.score,
      flock: g.hud.flock,
      metres: g.way.along,
    })
    expect(judge.replay(1, RANKED, mountainRun)).toEqual(expected)
    if (id === 'white-2') {
      const broken = [
        moves.slice(0, -MOVE),
        new Uint8Array([...moves, 166, 0, 0, 0]),
        new Uint8Array([0, 0, 1, 2]),
        new Uint8Array([167, 0, 128, 0]),
      ]
      const trials = await Promise.all(broken.map((recording) => replay(day, recording)))
      for (const check of trials) expect(check.ended).toBe(false)
      expect((await replay(day, moves)).score).toBe(g.hud.score)
      expect(loads).toBe(1)
    }
  })
}
