import { test, expect } from 'bun:test'
import { Recorder } from '../src/engine/recording'
import { Scenery } from '../src/engine/scenery'
import { mountain, rusutsu } from './hill'
import { profile, crossBank } from './side-bank'

const scenery = await WebAssembly.compile(
  await Bun.file(new URL('../src/engine/resort.wasm', import.meta.url)).arrayBuffer(),
)
for (const [name, map] of [
  ['rusutsu', rusutsu],
  ['hirafu', await mountain('hirafu')],
] as const) {
  test.skipIf(!map.made)(name + ' resolves a low turn and a high turn with room to return', async () => {
    const r = map.resort,
      site = profile(name, r)
    // At least six intervals across and nine down. Reject a single steep step.
    expect(r.step).toBeLessThanOrEqual(2)
    for (let d = -9; d <= 9; d += 2) {
      const y = site.at(d)
      expect(site.at(d, 12) - y).toBeGreaterThan(1.5)
      for (let u = 2; u <= 12; u += 2) {
        const rise = site.at(d, u) - site.at(d, u - 2)
        expect(rise).toBeGreaterThan(-0.4)
        expect(rise).toBeLessThan(1.9)
      }
    }
    const g = map.ride,
      tape = new Recorder(g),
      scene = new Scenery(await WebAssembly.instantiate(scenery), r)
    for (const hz of [60, 120]) {
      const follow = (width: number) => crossBank(g, scene, tape, site, width, 0.46, undefined, hz)
      const straight = follow(0),
        low = follow(7),
        high = follow(14)
      for (const ride of [straight, low, high]) {
        expect(ride.reached).toBe(true)
        expect(ride.clear).toBeGreaterThan(2.5)
        expect(Math.abs(ride.exit)).toBeLessThan(2)
        expect(ride.air).toBe(0)
        expect(ride.entry).toBeGreaterThan(8)
        expect(ride.entry).toBeLessThan(14)
      }
      expect(straight.height).toBeLessThan(0.2)
      expect(low.height).toBeGreaterThan(0.3)
      expect(low.height).toBeLessThan(1)
      expect(high.height).toBeGreaterThan(2)
      expect(high.above).toBeGreaterThan(low.above + 0.5)
      expect(high.turn).toBeLessThan(-0.4)
      if (name === 'hirafu') expect(high.climb).toBeGreaterThan(0.4)
      else {
        const near = follow(16.4)
        expect(near.reached).toBe(true)
        expect(near.clear).toBeGreaterThan(0.85)
        const wide = follow(17.5)
        expect(wide.clear).toBeLessThan(0.85)
        expect(wide.down).toBe(true)
      }
      expect(tape.moves).toBeNull()
    }
  })
}
