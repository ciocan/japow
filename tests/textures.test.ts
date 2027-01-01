// Rebuild the two snow textures using only the uploads requested from WebGL.
import { expect, test } from 'bun:test'
import { D, PIC, PICTURE, PRACTICE, RUN, TRAIL_N, U } from '../src/engine/module'
import { loadGame, start } from './ride'

test('the drawn patch and tracks follow turns, jumps, texture wraps and new starts', async () => {
  const g = await loadGame()
  const drift = g.reserve(g.e.jp_drift_size())
  const patch = new Float32Array(g.patch.length)
  const trail = new Float32Array(g.trail.length)
  let hits = 0,
    shifted = 0,
    resets = 0
  for (const seed of [4242, 7791]) {
    start(g, seed, PRACTICE + RUN)
    for (let i = 0; i < 360; i++) {
      g.build(3)
      g.frame(1 / 60, Math.sin(i / 38) * 0.6, 0, i % 114 === 14 ? 1 : 0, 0.46, 300, 1)
      const { uni, draws, picture } = g
      g.e.jp_picture(
        drift,
        uni.byteOffset,
        uni.length,
        draws.byteOffset,
        draws.length,
        1 / 60,
        Number(i === 0),
        1,
        picture.byteOffset,
        PICTURE,
        g.patch.byteOffset,
        g.patch.byteLength / 8,
      )
      const x = picture[PIC.column],
        y = picture[PIC.row]
      if (!i) expect(x).toBe(-1)
      if (x < 0) patch.set(g.patch)
      else {
        hits++
        if (x || y) shifted++
        // The extra sample on each axis belongs to the interpolation at the far corner.
        const cols = Math.floor((uni[U.patch] + 12) * 2) + 2
        const rows = Math.floor((uni[U.patch + 1] + 13) * 2) + 2
        expect(x + cols).toBeLessThanOrEqual(32)
        expect(y + rows).toBeLessThanOrEqual(32)
        for (const plane of [0, 32])
          for (let row = plane; row < plane + rows; row++) {
            const start = row * 128
            const at = start + (y * 32 + x) * 4
            for (let j = 0; j < cols * 4; j++)
              if (patch[at + j] !== g.patch[start + j]) throw new Error('stale patch on frame ' + i)
          }
      }
      for (let k = 0; k < draws[D.rects]; k++) {
        const a = D.rects + 1 + 4 * k
        const left = draws[a],
          top = draws[a + 1],
          w = draws[a + 2],
          h = draws[a + 3]
        if (w === TRAIL_N && h === TRAIL_N) resets++
        for (let row = top; row < top + h; row++) {
          const at = (row * TRAIL_N + left) * 2
          trail.set(g.trail.subarray(at, at + 2 * w), at)
        }
      }
      if (i % 15 === 0 || i === 359)
        expect(
          Buffer.compare(
            Buffer.from(trail.buffer),
            Buffer.from(g.trail.buffer, g.trail.byteOffset, g.trail.byteLength),
          ),
        ).toBe(0)
    }
  }
  expect(hits).toBeGreaterThan(0)
  expect(shifted).toBeGreaterThan(0)
  expect(resets).toBe(2)
})

test('falling snow holds still on pause and follows elapsed time across displays', async () => {
  const g = await loadGame()
  const drift = g.reserve(g.e.jp_drift_size())
  start(g, 4242, PRACTICE + RUN)
  g.frame(1 / 60, 0, 0, 0, 0.46, 300, 1)
  const { uni, draws, picture } = g
  const pictureAt = (dt: number, x: number, cut = 0) => {
    uni[U.eye] = x
    g.e.jp_picture(
      drift,
      uni.byteOffset,
      uni.length,
      draws.byteOffset,
      draws.length,
      dt,
      cut,
      1,
      picture.byteOffset,
      PICTURE,
      g.patch.byteOffset,
      g.patch.byteLength / 8,
    )
    return [...picture.subarray(PIC.cam, PIC.rush + 3)]
  }
  const moving = (hz: number) => {
    pictureAt(0, 0, 1)
    for (let i = 1; i < hz / 6; i++) pictureAt(1 / hz, (i * 12) / hz)
    return pictureAt(1 / hz, 2)
  }
  const a = moving(60)
  for (let i = 0; i < 10; i++) expect(pictureAt(0, 2)).toEqual(a)
  // 12 m/s for a sixth of a second. Only the velocity affects the streak.
  const b = moving(120)
  for (let i = 3; i < 6; i++) expect(b[i]).toBeCloseTo(a[i], 5)
  // A cut resets the previous camera velocity even when there was no time to advance.
  const c = pictureAt(0, 500, 1)
  expect(c.slice(3)).toEqual([0, 0, 0])
  expect(pictureAt(0, 500)).toEqual(c)
})

// The fine mesh ends 8 m behind the board. The trail is still
// visible at 13 m and fades out by 15.5 m, even across a join.
test('the last part of the track crosses between strips of mountain', async () => {
  const g = await loadGame()
  start(g, 4242, PRACTICE + RUN)
  let short = 0,
    far = 0,
    checked = 0
  const joins = new Set<number>()
  for (let i = 0; i < 720; i++) {
    g.prepare()
    g.frame(1 / 60, Math.min(0.6, Math.max(-0.6, g.aim(g.hud.speed * 0.75, false) * 2.6)), 0, 0, 0.46, 300, 1)
    const { draws, uni } = g
    const z = g.boardZ
    for (let j = 0; j < draws[0]; j++) {
      const high = uni[U.org + 2] + uni[U.strips + j * 2 + 1]
      const gap = Math.max(z - high, high - 16 - z, 0)
      const near = draws[D.strips + j * 4 + 2] === 1
      if (gap > 8 && gap < 15.4) {
        joins.add(high)
        checked++
        if (!near) short++
      }
      if (gap > 15.6 && near) far++
    }
  }
  expect(joins.size).toBeGreaterThan(6)
  expect(checked).toBeGreaterThan(300)
  expect(short).toBe(0)
  expect(far).toBe(0)
})
