import { expect, test } from 'bun:test'
import { GRAB, HISS, LAYERS, RUN, SOUNDS, TRAINING, PRACTICE, M } from '../src/engine/module'
import { loadGame, start } from './ride'

test('the valley returns the same decaying noise and leaves the wind intact', async () => {
  const game = await loadGame()
  for (const rate of [44100, 48000, 96000]) {
    const wind = game.voice(HISS, 100, rate, 2.5)
    const original = wind.slice()
    const tail = game.reverb(wind, rate)
    expect(tail.length).toBe(Math.floor(rate * 2.2))
    let error = 0
    for (let i = 0; i < tail.length; i++) {
      const expected = Math.fround(original[i] * Math.exp((-i / rate) * 2.6))
      error = Math.max(error, Math.abs(tail[i] - expected))
    }
    expect(error).toBeLessThan(1e-7)
    expect(Buffer.compare(Buffer.from(wind.buffer), Buffer.from(original.buffer))).toBe(0)
  }
})

// Listen to the stop with the board across the slope. The last second is motionless.
for (const side of [-1, 1])
  test('no scraping once the edge holds ' + side, async () => {
    const g = await loadGame()
    const music = g.reserve(g.e.jp_music_size()),
      out = g.reserve(SOUNDS * 8)
    g.e.jp_listen(music, 0)
    start(g, 4242, RUN + TRAINING + PRACTICE)
    let still = 0,
      scrape = 0,
      peak = 0
    for (let i = 0; i < 414; i++) {
      g.prepare()
      const brake = i >= 154
      g.frame(1 / 60, brake && i < 163 ? side : 0, brake ? 2 : 0, brake ? GRAB : 0, 1.8, 320, 1)
      g.mix(music, i / 60, out)
      const p = new Float64Array(g.e.memory.buffer, out, LAYERS)
      if (!p.every(Number.isFinite)) throw Error('non-finite sound')
      if (!brake) continue
      const speed = g.motion()[M.speed]
      if (speed < 0.005) {
        still++
        peak = Math.max(peak, p[2], p[4], p[6], p[8], p[11])
      } else scrape = Math.max(scrape, p[11])
    }
    expect(still).toBeGreaterThan(55)
    expect(peak).toBe(0)
    expect(scrape).toBeGreaterThan(0.38)
  })
