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

test('a short drop in powder stays in the report after a minute of easy frames', () => {
  const meter = new FrameMeter()
  const deep = { sink: 0.21, air: 0, tumble: 0, grind: 0 }
  let now = 0
  for (let i = 0; i < 100; i++) step(meter, (now += 16))
  for (let i = 0; i < 30; i++) meter.frame((now += i ? 40 : 16), 1, 1, view, deep)
  expect(meter.report()?.slowest).toBe('25.5')
  step(meter, (now += 40))
  for (let i = 0; i < 3800; i++) step(meter, (now += 16))
  const report = meter.report()!
  expect(report).toMatchObject({ slowest: '25.0', streak: 30, slow: 30 })
  expect(describeFrames(report)).toContain('Slowest 30 frames · 25.0 FPS')
  expect(describeFrames(report)).toContain('Deep snow · 30 frames at 25.0 FPS · 30 over 25 ms')
})

test('the interval belongs to the board that was in the snow', () => {
  const meter = new FrameMeter()
  const deep = { sink: 0.19, air: 0, tumble: 0, grind: 0 }
  meter.frame(0, 7, 3, view, deep)
  meter.frame(50, 1, 1, view, { ...deep, air: 0.2 })
  meter.frame(60, 1, 1, view, { ...deep, tumble: 0.5 })
  meter.frame(70, 1, 1, view, { ...deep, grind: 1 })
  meter.frame(80, 1, 1, view, { ...deep, sink: Math.fround(0.18) })
  meter.frame(90, 1, 1, view, deep)
  const report = meter.report()!
  expect(describeFrames(report)).toContain('Deep snow · 1 frame at 20.0 FPS · 1 over 25 ms')
  expect(report).toMatchObject({ step: '2.20', draw: '1.40' })
  expect(describeFrames(report)).not.toContain('Slowest 30')
})

test('a pause breaks a slow stretch even when no healthy frame came between', () => {
  const meter = new FrameMeter()
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j <= 15; j++) step(meter, i * 3000 + j * 60)
    meter.pause()
  }
  const short = meter.report()!
  expect(short).toMatchObject({ slow: 45, streak: 15, slowest: null })
  expect(describeFrames(short)).not.toContain('Deep snow')
  for (let i = 0; i <= 30; i++) step(meter, 9000 + i * 16)
  expect(meter.report()).toMatchObject({ slowest: '62.5', streak: 15 })
})

test('a slow stretch can take more than the second kept for the counter', () => {
  const meter = new FrameMeter()
  for (let i = 0; i <= 30; i++) step(meter, i * 50)
  step(meter, 1600)
  expect(meter.report()).toMatchObject({ slowest: '19.4', streak: 31 })
})
