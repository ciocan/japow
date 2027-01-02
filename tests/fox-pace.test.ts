import { expect, test } from 'bun:test'
import { runs as hirafu } from '../src/engine/fox-hirafu'
import { runs as rusutsu } from '../src/engine/fox-rusutsu'
import { place } from '../src/engine/fox-line'
import { E } from '../src/engine/module'
import { mountain, rusutsu as west } from './hill'
import { foxRiderOn } from './fox'

test.skipIf(!west.made)('following the fox carries speed to the finish on Isola', async () => {
  const { begin, follow, game, distance } = await foxRiderOn(
    west,
    rusutsu.find((r) => r.id === 'isola')!,
  )
  begin()
  let slowest = Infinity
  const down = follow(30, (s) => {
    if (s >= distance.at(-1)! - 60) slowest = Math.min(slowest, game.hud.speed)
    const { fox } = game.way
    return [fox.x, fox.z]
  })
  expect(down).toMatchObject({ falls: 0, reached: true, brushes: 0 })
  expect(slowest).toBeFinite()
  expect(slowest * 3.6).toBeGreaterThan(45)
})

const east = await mountain('hirafu')
for (const [name, pace] of [
  ['white', 55],
  ['across', 46],
  ['king', 53],
  ['ace', 48],
] as const) {
  const run = [...rusutsu, ...hirafu].find((r) => r.id === name)!
  const hill = run.resort === 'hirafu' ? east : west
  test.skipIf(!hill.made)(name + ' carries speed and rewards changing edges with the fox', async () => {
    const { begin, follow, game, line, distance } = await foxRiderOn(hill, run)
    begin()
    let frames = 0,
      speed = 0,
      bends = 0,
      longest = 0
    const down = follow(30, (s) => {
      // Leave space to set off and to pull up at the finish.
      if (s >= 60 && s < distance.at(-1)! - 30) {
        speed += game.hud.speed
        frames++
      }
      for (const [code, , , points] of game.events) {
        if (code !== E.carve || !points || !game.way.bends) continue
        bends++
        longest = Math.max(longest, game.way.bends)
      }
      return place(line, s + 6 + 0.35 * game.hud.speed, 0)
    })
    expect(down).toMatchObject({ falls: 0, reached: true, brushes: 0 })
    expect((3.6 * speed) / frames).toBeGreaterThan(pace)
    expect(bends).toBeGreaterThanOrEqual(4)
    expect(longest).toBeGreaterThanOrEqual(2)

    // Chasing the fox cuts across the turns. Holding the line should be worth the extra work.
    const { carves } = game.foxScore()
    const points = game.hud.score
    begin()
    const chase = follow(30, () => {
      const { fox } = game.way
      return [fox.x, fox.z]
    })
    expect(chase).toMatchObject({ falls: 0, reached: true, brushes: 0 })
    expect(carves).toBeGreaterThan(game.foxScore().carves)
    expect(points).toBeGreaterThan(game.hud.score)
  })
}
