// Surveyed hills use the same local forces. The brake is a hold on the
// ground. It must not turn into a press, jump or leaderboard entry.
import { expect, test } from 'bun:test'
import { E, M, U, PRACTICE, RESORT, TRAINING } from '../src/engine/module'
import { heightAt, type Resort } from '../src/engine/resort'
import { mountain, rusutsu } from './hill'

function placements(r: Resort) {
  const starts: { x: number; z: number; dir: number; deg: number }[] = []
  for (let j = 25; j < r.rows - 25; j += 5) {
    for (let i = 25; i < r.cols - 25; i += 5) {
      if (r.groom[j * r.cols + i] < 200) continue
      const x = r.x0 + i * r.step,
        z = r.z0 + j * r.step
      const dx = heightAt(r, x + 5, z) - heightAt(r, x - 5, z),
        dz = heightAt(r, x, z + 5) - heightAt(r, x, z - 5)
      const dir = Math.atan2(-dx, dz),
        deg = (Math.atan(Math.hypot(dx, dz) / 10) * 180) / Math.PI
      if (deg < 21 || deg > 30) continue
      const clear = [5, 10, 15, 20].every((t) => {
        const a = i + Math.round((t * Math.sin(dir)) / r.step),
          b = j - Math.round((t * Math.cos(dir)) / r.step)
        return r.groom[b * r.cols + a] >= 200
      })
      if (clear) starts.push({ x, z, dir, deg })
    }
  }
  return starts.filter((_, i) => !(i % Math.ceil(starts.length / 6)))
}

for (const [name, map] of [
  ['Rusutsu', rusutsu],
  ['Hirafu', await mountain('hirafu')],
] as const) {
  test.skipIf(!map.made)(name + ' stops on a pitch, stays put and can move away again', () => {
    const { ride: g, put, go } = map
    const spots = placements(map.resort)
    expect(spots.length).toBeGreaterThan(3)
    let pitch = 0
    let drift = 0,
      stopped = 0,
      least = Infinity,
      worst = 0,
      points = 0,
      tricks = 0
    for (const { x, z, dir } of spots) {
      put(x, z, dir)
      g.start(1, PRACTICE + RESORT + TRAINING)
      g.fillHill()
      const approach = go(2, () => [0])
      expect(approach.speed).toBeGreaterThan(2)
      go(6, () => [0, true])
      const p = g.motion().slice()
      expect(p[M.brake]).toBeGreaterThan(0)
      const end = go(
        10,
        () => [0, true],
        () => {
          if (g.events.some(([code]) => code === E.pop || code === E.butter || code === E.trick))
            throw Error('A brake performed a trick')
        },
      )
      const rest = g.motion().slice()
      const bone = U.rider + 16 * 12
      // A brake is across the hill, with both bindings down. Lifting
      // the nose clear of the snow belongs to the tail press.
      const along = g.uni[bone] * rest[M.nx] + g.uni[bone + 4] * rest[M.ny] + g.uni[bone + 8] * rest[M.nz]
      pitch = Math.max(pitch, Math.abs(along))
      if (rest[M.firm] > 0.95) {
        const gap =
          (rest[M.deck_x] - rest[M.x]) * rest[M.nx] +
          (rest[M.deck_y] - rest[M.terrain]) * rest[M.ny] +
          (rest[M.deck_z] - rest[M.z]) * rest[M.nz]
        // The waist has 4 mm of rise. Its top should show, with its base in contact.
        expect(gap + 0.004).toBeGreaterThan(0)
        expect(gap - 0.0075).toBeLessThan(0.005)
      }
      expect(Math.abs(rest[M.boot_front] - rest[M.boot_rear])).toBeLessThan(0.001)
      drift = Math.max(drift, Math.hypot(rest[M.x] - p[M.x], rest[M.z] - p[M.z]))
      stopped = Math.max(stopped, end.speed)
      worst = Math.max(worst, Math.abs(rest[M.brake] - p[M.brake]))
      expect(end.air).toBe(0)
      const away = go(
        1.5,
        () => [0],
        () => {
          if (g.events.some(([code]) => code === E.butter || code === E.trick)) tricks++
        },
      )
      least = Math.min(least, away.speed)
      points += away.score
    }
    console.log(name, { drift, stopped, least, worst, points, tricks, pitch })
    // One boot sole of rise over the 52 cm stance.
    expect(0.52 * pitch).toBeLessThan(0.035)
    expect(points).toBe(0)
    expect(tricks).toBe(0)
    expect(stopped).toBeLessThan(0.3)
    expect(drift).toBeLessThan(0.2)
    expect(least).toBeGreaterThan(1.5)
    // At rest a static brake does no work.
    expect(worst).toBeLessThan(0.02)
  })

  test.skipIf(!map.made)(name + ' ordinary resort rides do not count a brake as a butter', () => {
    const { put, go, ride } = map
    for (const { x, z, dir } of placements(map.resort).slice(0, 2)) {
      put(x, z, dir)
      go(2, () => [0, true])
      let butter = false
      const end = go(
        0.5,
        () => [0],
        () => {
          butter ||= ride.events.some(([code]) => code === E.butter)
        },
      )
      expect(butter).toBe(false)
      expect(end.score).toBe(0)
    }
  })
}
