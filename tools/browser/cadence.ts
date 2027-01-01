// Time the animation callbacks separately from CPU work and rendering.
// A late callback is a warning. Only a capture from the device can tell
// which pictures were actually displayed.
import assert from 'node:assert/strict'

export function distribution(values: number[]) {
  assert(values.length > 0 && values.every(Number.isFinite), 'Missing or invalid timing')
  const sorted = values.slice().sort((a, b) => a - b)
  const at = (p: number) => sorted[Math.ceil(p * sorted.length) - 1]
  return { n: values.length, p50: at(0.5), p95: at(0.95), p99: at(0.99), max: sorted[sorted.length - 1] }
}

export function callbacks(milliseconds: number[], hz = 60) {
  assert(Number.isFinite(hz) && hz > 0)
  const stats = distribution(milliseconds)
  // A callback that takes e.g. 16.7 ms should count as one slot at
  // 60 Hz. Round each gap to its nearest whole refresh interval.
  let missed = 0,
    stalls = 0,
    longest = 0,
    series = 0
  for (const ms of milliseconds) {
    assert(ms >= 0, 'Time went backwards')
    const skip = Math.max(0, Math.round((ms * hz) / 1000) - 1)
    if (skip > 0) {
      missed += skip
      stalls++
      series += skip
    } else series = 0
    longest = Math.max(longest, series)
  }
  return { ...stats, hz, missed, stalls, longest }
}

export function describe(frames: number[][]) {
  assert(
    frames.every((row) => row.length === 12 && row.every(Number.isFinite)),
    'Missing frame sample',
  )
  const column = (i: number) => frames.map((f) => f[i])
  return {
    intervals: callbacks(column(0)),
    step: distribution(column(1)),
    submit: distribution(column(2)),
    work: distribution(frames.map((f) => f[1] + f[2])),
    draws: distribution(column(3)),
    triangles: distribution(column(4)),
    snow: distribution(column(5)),
  }
}

// The timer and the wall clock cover the same draws. Allow 0.1 ms of
// clock rounding over at least 16 draws. Some drivers report several
// times the elapsed time. Keep both sides of each comparison or neither.
export function timerBatch(samples: { total: number; gpu: number | null }[]) {
  assert(samples.length > 0)
  const times: number[] = []
  let exceeded = 0,
    unavailable = 0
  for (const { total, gpu } of samples) {
    assert(Number.isFinite(total) && total > 0, 'Invalid elapsed time')
    if (gpu == null || !Number.isFinite(gpu) || gpu <= 0) unavailable++
    else if (gpu > total + 0.01) exceeded++
    else times.push(gpu)
  }
  return { exceeded, unavailable, times: times.length === samples.length ? times : null }
}

export function runs(trials: number[][][]) {
  const all = describe(trials.flat())
  const each = trials.map(describe)
  all.intervals.longest = Math.max(...each.map((s) => s.intervals.longest))
  return { all, each }
}
