// The map of Grand Hirafu. It climbs more than a map can hold, so its heights lie on a plane that leans.

import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { heightAt } from '../src/engine/resort'
import { HIRAFU } from '../src/resorts'
import { mountain, turn } from './hill'
import { dice } from './ride'

setDefaultTimeout(30_000)

const { file, made, resort, ride, put, go } = await mountain('hirafu')

/** The way down at a point, over 10 m. */
const down = (x: number, z: number) =>
  Math.atan2(
    heightAt(resort, x - 5, z) - heightAt(resort, x + 5, z),
    heightAt(resort, x, z + 5) - heightAt(resort, x, z - 5),
  )

describe.skipIf(!made)('Grand Hirafu', () => {
  test('reaches from the town to the summit', () => {
    let [low, top] = [Infinity, 0]
    for (let z = resort.z0 + 4; z < resort.z0 + (resort.rows - 3) * resort.step; z += 4)
      for (let x = resort.x0 + 4; x < resort.x0 + (resort.cols - 3) * resort.step; x += 4) {
        const y = resort.base + heightAt(resort, x, z)
        low = Math.min(low, y)
        top = Math.max(top, y)
      }
    // The summit is 1,308 m, with 3 m of snow on it.
    expect(top).toBeGreaterThan(1304)
    expect(top).toBeLessThan(1314)
    expect(low).toBeLessThan(260)
  })

  test('has every lift where it is, as long as it is', () => {
    // Lengths from the plates on the lifts, and from Niseko United's map page.
    const real: [string, number][] = [
      ['Ace Family Quad', 841],
      ['King Holiday Pair', 669],
      ['Ace Gondola', 1677],
      ['King Gondola', 1845],
      ['King No.3 Six', 1353],
      ['Ace No.3 Quad', 881],
      ['Ace No.4 Pair', 722],
      ['Swinging Monkey', 530],
      ['King No.4 Single', 526],
    ]
    expect(resort.lifts.map((l) => l.name)).toEqual(real.map(([name]) => name))
    for (const [k, { line, gap }] of resort.lifts.entries()) {
      const n = line.length / 3
      let long = 0
      for (let i = 3; i < line.length; i += 3)
        long += Math.hypot(line[i] - line[i - 3], line[i + 1] - line[i - 2], line[i + 2] - line[i - 1])
      expect(Math.abs(long - real[k][1])).toBeLessThan(real[k][1] * 0.03)
      const clear = Array.from(
        { length: n },
        (_, i) => line[i * 3 + 1] - heightAt(resort, line[i * 3], line[i * 3 + 2]),
      )
      expect(Math.max(clear[0], clear[n - 1])).toBeLessThan(6)
      const out = Math.ceil(70 / gap)
      expect(Math.min(...clear.slice(out, n - out))).toBeGreaterThan(6.5)
      expect(Math.min(...clear)).toBeGreaterThan(2.8)
    }
  })

  test('is what its card says', () => {
    const facts = Object.fromEntries(HIRAFU.facts)
    expect(facts.Lifts).toBe(String(resort.lifts.length))
    expect(facts.Runs).toBe(String(resort.names.filter((n) => !n.lift).length))
  })

  test('has every name once, and each run starts on its own snow', () => {
    expect(new Set(resort.names.map((n) => n.text)).size).toBe(resort.names.length)
    for (const { from } of resort.names) {
      put(from.x, from.z, from.dir)
      const h = go(3, () => [0])
      expect(h.tumble).toBeLessThanOrEqual(0)
    }
  })

  test('stands on the ground of the map, and knows which way is down', () => {
    const roll = dice(43)
    let worst = 0,
      right = 0,
      asked = 0
    for (let n = 0; n < 60; n++) {
      const x = resort.x0 + 200 + roll() * ((resort.cols - 1) * resort.step - 400),
        z = resort.z0 + 200 + roll() * ((resort.rows - 1) * resort.step - 400)
      put(x, z, down(x, z))
      go(
        0.5,
        () => [0],
        (h) => {
          worst = Math.max(worst, Math.abs(h.ground - heightAt(resort, h.x, h.z)))
        },
      )
      const h = go(2, () => [0])
      if (h.tumble > 0 || h.speed < 2) continue
      asked++
      if (Math.abs(turn(h.dir - down(h.x, h.z))) < 0.6) right++
    }
    expect(worst).toBeLessThan(0.05)
    expect(asked).toBeGreaterThan(30)
    expect(right / asked).toBeGreaterThan(0.8)
    expect(ride.hud.chair).toBe(-1)
  })

  test('keeps its trees off the pressed snow', () => {
    const { x, z } = resort.trees
    expect(x.length).toBeGreaterThan(50_000)
    let on = 0
    for (let n = 0; n < x.length; n++) {
      const i = Math.round((x[n] - resort.x0) / resort.step),
        j = Math.round((z[n] - resort.z0) / resort.step)
      if (resort.groom[j * resort.cols + i] > 100) on++
    }
    expect(on).toBe(0)
  })

  test('is small enough to send to a phone', () => {
    expect(file.size).toBeLessThan(5_000_000)
  })
})
