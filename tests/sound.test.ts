import { expect, test } from 'bun:test'
import { HISS } from '../src/engine/module'
import { loadGame } from './ride'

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
