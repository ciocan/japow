import { expect, test } from 'bun:test'
import { FrameMeter, describeFrames } from '../src/engine/frame-meter'

const view = { canvas: { width: 860, height: 1864 }, quality: { detail: 1 }, calls: 187, tris: 314221, level: 0 }
const step = (meter: FrameMeter, t: number) => meter.frame(t, 2.45, 1.21, view)

test('the counter reads the browser clock, including long frames', () => {
  const meter = new FrameMeter()
  expect(step(meter, 0)).toBeNull()
  expect(step(meter, 0)).toBeNull()
  expect(meter.report()).toBeNull()
  let writes = 0
  let text = ''
  for (let i = 1; i <= 120; i++) {
    const next = step(meter, (i * 1000) / 60)
    if (next) {
      writes++
      text = next
    }
  }
  expect(writes).toBeGreaterThanOrEqual(7)
  expect(writes).toBeLessThanOrEqual(8)
  expect(text).toBe('60 FPS · 16.7 ms')
  expect(meter.report()).toMatchObject({ fps: '60.0', slow: 0, frames: 120 })
  expect(step(meter, 3500)).toBe('1 FPS · 1500.0 ms')
  expect(meter.report()).toMatchObject({ seconds: '3.5', slow: 1, longest: '1500.0' })
})

test('the last second can slow down while the report keeps the whole ride', () => {
  const meter = new FrameMeter()
  let text = ''
  for (let i = 0; i <= 720; i++) step(meter, (i * 1000) / 120)
  for (let i = 1; i <= 60; i++) text = step(meter, 6000 + (i * 1000) / 30) ?? text
  expect(text).toBe('30 FPS · 33.3 ms')
  expect(meter.report()).toMatchObject({ fps: '97.5', frames: 780, slow: 60, mean: '10.3' })
})

test('a pause leaves a report but no gap, a resize uses the last rendered size', () => {
  const meter = new FrameMeter()
  for (let i = 0; i <= 30; i++) step(meter, 10 + i * 25)
  meter.pause()
  const frozen = meter.report()
  expect(frozen?.slow).toBe(0)
  expect(step(meter, 20000)).toBeNull()
  expect(meter.report()).toEqual(frozen)
  for (let i = 1; i <= 12; i++) step(meter, 20000 + i * 20)
  expect(
    meter.frame(20260, 2.45, 1.21, {
      ...view,
      canvas: { width: 1512, height: 620 },
      quality: { detail: 0.9 },
      level: 1,
    }),
  ).toBe('50 FPS · 20.0 ms')
  const report = meter.report()!
  expect(report).toMatchObject({ fps: '42.6', frames: 43, slow: 0, step: '2.45', draw: '1.21', level: 1, detail: 90 })
  expect(describeFrames(report)).toContain('1512 × 620')
  expect(describeFrames(report)).toContain('187 draws · 314221 triangles')
})

test('a change of detail counts the elapsed time against the old picture', () => {
  const meter = new FrameMeter()
  step(meter, 100)
  const smaller = { ...view, level: 2, quality: { detail: 0.75 } }
  meter.frame(140, 1, 1, smaller)
  meter.frame(160, 1, 1, smaller)
  meter.frame(180, 1, 1, smaller)
  const report = meter.report()!
  expect(report.switches).toBe(1)
  expect(report.rates).toEqual(['0 · 1 frame at 25.0 FPS', '2 · 2 frames at 50.0 FPS'])
})
