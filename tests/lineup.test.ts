// Test the input the player uses, then measure the rider. A key mapped
// to the right bit is no use if a different mode ignores that bit.
import { expect, test } from 'bun:test'
import { choice } from '../src/engine/friends'
import { solo } from '../src/engine/fox-run'
import { runs } from '../src/engine/fox-rusutsu'
import { RULES, type Mode } from '../src/engine/mode'
import { E, M, RIDING, type Game } from '../src/engine/module'
import { dailySeed } from '../src/engine/records'
import { mountain, rusutsu } from './hill'
import { loadGame, start } from './ride'
import { controller } from './thumb'

function exercise(game: Game, begin: () => void, hill = false) {
  const { reset, key, read } = controller(game)
  const step = () => {
    if (hill) game.fillHill()
    else game.prepare()
    const { steer, hold, flags } = read(1 / 60, false, false, game.hud.air > 0)
    game.frame(1 / 60, steer, hold, flags, 0.5, 300, 1)
  }
  function load() {
    reset()
    begin()
    for (let i = 0; i < 36; i++) step()
  }
  for (const name of ['ArrowUp', 'ArrowDown']) {
    load()
    key(name)
    for (let i = 0; i < 26; i++) step()
    const p = game.motion()
    expect(p[M.centre] * (name === 'ArrowUp' ? 1 : -1)).toBeGreaterThan(0.2)
    expect(p[M.coiled]).toBeGreaterThan(0)
    expect(p[M.brake]).toBe(0)
    expect(game.hud.air).toBe(0)
    key('b')
    for (let i = 0; i < 17; i++) step()
    const stop = game.motion()
    expect(stop[M.brake]).toBeGreaterThan(0)
    expect(stop[M.coiled]).toBe(0)
    expect(Math.abs(stop[M.centre])).toBeLessThan(0.02)
  }
  for (const name of [' ', 'i', 'k', 'j', 'l']) {
    load()
    key(name)
    key(name, false)
    let popped = false
    for (let i = 0; i < 16; i++) {
      step()
      if (game.events.some(([e]) => e === E.pop)) popped = true
    }
    const p = game.motion()
    expect(popped).toBe(true)
    expect(game.hud.air).toBeGreaterThan(0)
    expect(Math.sign(p[M.spin_rate])).toBe(name === 'j' ? -1 : name === 'l' ? 1 : 0)
    expect(Math.sign(p[M.flip_rate])).toBe(name === 'k' ? -1 : name === 'i' ? 1 : 0)
    if (name === ' ') {
      key('Shift', true, true)
      key('ArrowUp', true, true)
      for (let i = 0; i < 10; i++) step()
      expect(game.motion()[M.grip_kind]).toBe(5)
      expect(game.motion()[M.grab]).toBeGreaterThan(0)
    }
  }
}

const page = await loadGame()
for (const name of [...(Object.keys(RULES) as Mode[]), 'daily' as const]) {
  if (name === 'resort' || name === 'fox' || name === 'friends') continue
  test(name + ' uses the same keys to ride', () => {
    const daily = name === 'daily'
    const seed = daily ? dailySeed(page, '2026-12-30') : 4242
    const flag = RULES[daily ? 'play' : name].flag
    exercise(page, () => start(page, seed, RIDING + flag))
  })
}
for (const [name, map] of [
  ['Rusutsu', rusutsu],
  ['Hirafu', await mountain('hirafu')],
] as const) {
  test.skipIf(!map.made)(name + ' uses the same keys to ride', () => {
    exercise(map.ride, () => map.ride.startHill(), true)
  })
}

for (const name of ['fox', 'friends'] as const) {
  test.skipIf(!rusutsu.made)(name + ' uses the same keys to ride', () => {
    const { ride, resort } = rusutsu
    const draw = 0xb7123500
    const fox = solo('rusutsu', resort, { runs, shared: name === 'friends' ? draw : undefined, random: () => 0 })
    const { start, line, birds, finish, jumps, splits } = fox.start(false, false, choice({ line: 0, draw }))
    exercise(
      ride,
      () => {
        ride.startHill(start.x, start.z, start.dir)
        expect(ride.foxRun(line, birds, finish, jumps, splits)).toBe(30)
      },
      true,
    )
  })
}
