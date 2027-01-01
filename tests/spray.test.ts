import { expect, test } from 'bun:test'
import { D, M, U, PRACTICE, TRAINING, RUN, type Game } from '../src/engine/module'
import { clamp, loadGame, start } from './ride'

const g = await loadGame()
const step = (g: Game, s: number) => {
  g.prepare()
  g.frame(1 / 60, s, 0, 0, 1.6, 330, 1)
}
function change(g: Game, seed: number, place: number, snow: 'tracks' | 'none' = 'none') {
  start(g, seed, TRAINING | RUN | PRACTICE)
  // The first measured turn starts at the mark. The pause check
  // also needs the track leading up to it.
  const approach = (s: number) => {
    g.prepare()
    g.observe(1 / 60, s, 0, 0, 1.6, snow)
  }
  approach(0)
  for (let i = 0; i < 2400 && (g.hud.metres < place || g.hud.tumble > 0 || g.hud.air > 0); i++) {
    approach(clamp(g.aim(g.hud.speed * 0.75, false) * 2.6, -0.6, 0.6))
  }
  expect(g.hud.metres).toBeGreaterThanOrEqual(place)
}

test('the first snow after a change of edge follows the board while the body catches up', () => {
  let switches = 0
  const wrong: number[] = [],
    from = [0, 0]
  type Cloud = { x: number; y: number; z: number; dx: number; dy: number; dz: number; soft: boolean }
  for (const seed of [4242, 125, 1337, 987, 256])
    for (const place of [30, 262])
      for (const sign of [-1, 1]) {
        change(g, seed, place)
        const seen = new Set<number>()
        let last = new Map<number, Cloud>()
        for (let i = 0; i < 180; i++) {
          step(g, sign * 0.85 * (Math.floor(i / 34) % 2 === 0 ? 1 : -1))
          const m = g.motion(),
            u = g.uni,
            p = g.puffs
          const angle = m[M.roll]
          const now = new Map<number, Cloud>()
          const c = Math.cos(m[M.heading]),
            s = Math.sin(m[M.heading])
          const nx = m[M.nx],
            ny = m[M.ny],
            nz = m[M.nz]
          const dx = c * ny,
            dy = -(c * nx + s * nz),
            dz = s * ny
          const ready = m[M.normal] > 1 && g.hud.tumble <= 0 && !m[M.air] && !g.hud.skid && Math.abs(g.hud.spin) < 0.01
          const crossing = ready && m[M.lean] * angle < 0 && Math.abs(angle) > 0.18
          if (crossing) switches++
          for (let j = 0; j < g.draws[D.puffs] * 12; j += 12) {
            if (p[j + 6] !== 3) continue
            const id = p[j + 5]
            const x = p[j] + u[U.org],
              y = p[j + 1] + u[U.org + 1],
              z = p[j + 2] + u[U.org + 2]
            // Measure the direction in world space over two frames. The
            // shutter vector also contains the movement of the camera.
            const old = last.get(id)
            if (old) {
              const speed = 60 * ((x - old.x) * old.dx + (y - old.y) * old.dy + (z - old.z) * old.dz)
              from[Number(old.soft)]++
              if (speed > 0.05) wrong.push(speed)
            }
            if (seen.has(id)) continue
            seen.add(id)
            if (!crossing || p[j + 4] > 0.1) continue
            // Exclude the glove and snow shaken off a tree.
            const rx = x - m[M.x],
              ry = y - m[M.y],
              rz = z - m[M.z]
            if (Math.abs(rx * dx + ry * dy + rz * dz) > 0.36 || Math.hypot(rx, ry, rz) > 1) continue
            const side = Math.sign(angle)
            now.set(id, { x, y, z, dx: dx * side, dy: dy * side, dz: dz * side, soft: m[M.firm] < 0.5 })
          }
          last = now
        }
      }
  expect(switches).toBeGreaterThan(50)
  expect(Math.min(...from)).toBeGreaterThan(5)
  expect(wrong).toEqual([])
})

test('redrawing a pause holds the spray and the cut, and a new start clears both', async () => {
  change(g, 4242, 262, 'tracks')
  for (let i = 0; i < 34; i++) step(g, 0.85)
  const n = g.draws[D.puffs]
  expect(n).toBeGreaterThan(30)
  const p = g.puffs.slice(0, n * 12)
  const track = g.trail.slice()
  expect(track.some((d) => d < -0.05)).toBe(true)
  for (let j = 0; j < p.length; j += 12) {
    expect(p[j + 7]).toBeGreaterThan(0)
    expect(p[j + 7]).toBeLessThanOrEqual(1)
  }
  for (const a of [390 / 844, 844 / 390, 1.6]) g.frame(0, 0, 0, 0, a, 330, 1)
  expect(g.draws[D.puffs]).toBe(n)
  expect(g.puffs.slice(0, n * 12)).toEqual(p)
  expect(g.trail.every((d, i) => d === track[i])).toBe(true)
  start(g, 125, TRAINING | RUN | PRACTICE)
  g.frame(0, 0, 0, 0, 1.6, 330, 1)
  expect(g.draws[D.puffs]).toBe(0)
  // On the first draw the board has already made a short mark.
  const fresh = await loadGame()
  start(fresh, 125, TRAINING | RUN | PRACTICE)
  fresh.frame(0, 0, 0, 0, 1.6, 330, 1)
  expect(g.trail.every((d, i) => d === fresh.trail[i])).toBe(true)
})

for (const hz of [30, 60, 120])
  test(`a submerged nose splits the powder at ${hz} Hz`, () => {
    start(g, 4242, PRACTICE)
    let deep = 0
    let sheets = 0
    let last = new Set<number>()
    for (let i = 0; i < 14 * hz; i++) {
      g.prepare()
      const steer = i ? clamp(g.aim(g.hud.speed * 0.75, false) * 2.6, -0.6, 0.6) : 0
      g.frame(1 / hz, steer, 0, 0, 1.6, 330, 1)
      const m = g.motion(),
        head = g.hud,
        u = g.uni,
        px = g.puffs
      const down = m[M.normal] > 20 && head.sink > 0.44 && m[M.terrain] - m[M.y] > 0.5 && m[M.speed] > 10
      let left = false,
        right = false
      const c = Math.cos(m[M.heading]),
        s = Math.sin(m[M.heading])
      const seen = new Set<number>()
      for (let j = 0; j < g.draws[D.puffs] * 12; j += 12) {
        if (px[j + 6] !== 5) continue
        const id = px[j + 5]
        seen.add(id)
        if (px[j + 4] < 0.16 && px[j + 7] > 0.1) {
          const x = px[j] + u[U.org] - m[M.x],
            z = px[j + 2] + u[U.org + 2] - m[M.z]
          if (x * x + z * z < 3.24) {
            if (x * c + z * s > 0) right = true
            else left = true
          }
        }
        // A new sheet ages by one step before it reaches the picture.
        // One that has just come into view can be older.
        if (last.has(id) || px[j + 4] > 1 / hz / 0.31 + 0.0001) continue
        sheets++
        expect(m[M.firm]).toBeLessThan(0.64)
        expect(head.sink).toBeGreaterThan(0.18)
        expect(head.air + head.tumble).toBe(0)
        expect(px[j + 7]).toBeGreaterThan(0)
        expect(px[j + 7]).toBeLessThanOrEqual(1)
      }
      if (down) {
        deep++
        expect(left && right).toBe(true)
      }
      last = seen
    }
    expect(deep / hz).toBeGreaterThan(0.2)
    expect(sheets).toBeGreaterThan(220)
    expect(sheets).toBeLessThan(360)
  })

function sheetRadius(seed: number, sign: number, powder: boolean) {
  change(g, seed, powder ? 262 : 30)
  let sum = 0,
    count = 0
  for (let i = -6; i <= 34; i++) {
    step(g, i < 0 ? 0 : sign * 0.85)
    const m = g.motion(),
      head = g.hud,
      p = g.puffs
    if (i < 14 || Math.abs(m[M.roll]) < 0.8 || m[M.normal] < 5 || head.tumble || head.air) continue
    if (powder ? head.sink < 0.14 || m[M.firm] > 0.1 : m[M.firm] < 0.9) continue
    // Catch the sheet as it leaves the edge, before the cloud spreads.
    for (let j = 0; j < g.draws[D.puffs] * 12; j += 12) {
      if (p[j + 6] !== 3 || p[j + 4] > 0.046 || p[j + 7] < 0.7) continue
      sum += p[j + 3]
      count++
    }
  }
  expect(count).toBeGreaterThan(0)
  return sum / count
}

test('a loaded board lifts a thicker sheet as it sinks into loose snow', () => {
  for (const seed of [4242, 125, 1337, 987, 256])
    for (const sign of [-1, 1]) {
      const firm = sheetRadius(seed, sign, false),
        loose = sheetRadius(seed, sign, true)
      expect(loose).toBeGreaterThan(firm * 1.4)
      expect(loose).toBeLessThan(0.25)
    }
})
