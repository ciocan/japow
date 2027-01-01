// Count the picture that began a gap. A deep turn can end with the
// board out of the snow or a detail change on the following frame.
export type Frame = {
  ms: number
  level: number
  detail: number
  width: number
  height: number
  speed: number
  sink: number
  lean: number
  ground: boolean
  metres: number
  draws: number
  triangles: number
}

export const seconds = 64
const deep = (x: Frame) => x.ground && x.sink > Math.fround(0.18)
const turn = (x: Frame) => deep(x) && x.speed >= 15 && Math.abs(x.lean) > 0.45

function summary(frames: Frame[]) {
  if (!frames.length) return null
  const sorted = frames.map((x) => x.ms).sort((a, b) => a - b)
  const n = sorted.length
  const ms = sorted.reduce((a, b) => a + b, 0)
  return {
    n,
    fps: ((n * 1000) / ms).toFixed(1),
    p50: sorted[Math.ceil(n * 0.5) - 1].toFixed(1),
    p95: sorted[Math.ceil(n * 0.95) - 1].toFixed(1),
    p99: sorted[Math.ceil(n * 0.99) - 1].toFixed(1),
    slow: sorted.filter((t) => t > 25).length,
    max: sorted[n - 1].toFixed(1),
  }
}

function row(name: string, s: ReturnType<typeof summary>) {
  return (
    name +
    ' · ' +
    (s ? s.fps + ' FPS · ' + s.slow + ' of ' + s.n + ' over 25 ms · ' + s.max + ' ms peak' : 'No samples')
  )
}

export function score(frames: Frame[]) {
  if (!frames.length || frames.some((x) => !Number.isFinite(x.ms) || x.ms <= 0)) throw Error('Missing frame intervals')
  let span = 0,
    worst = 0,
    first = 0,
    elapsed = 0,
    changes = 0,
    streak = 0,
    longest = 0
  const marks = Array<number>(seconds).fill(0)
  const groups = new Map<number, Frame[]>()
  for (const [i, x] of frames.entries()) {
    if (i && frames[i - 1].level !== x.level) changes++
    let group = groups.get(x.level)
    if (!group) groups.set(x.level, (group = []))
    group.push(x)
    // Keep windows contiguous, including frames outside a turn.
    span += x.ms
    if (i >= 30) span -= frames[i - 30].ms
    if (i >= 29 && span > worst) {
      worst = span
      first = i - 29
    }
    streak = x.ms > 25 ? streak + 1 : 0
    longest = Math.max(longest, streak)
    // Count callbacks in half-open one-second bins. Leave empty
    // seconds empty if a stall ran right through them.
    if (elapsed < seconds * 1000) marks[Math.floor(elapsed / 1000)]++
    elapsed += x.ms
  }
  const whole = summary(frames)!
  const powder = summary(frames.filter(deep))
  const turns = summary(frames.filter(turn))
  const worst30 = worst ? summary(frames.slice(first, first + 30)) : null
  const presets = [...groups].map(([key, group]) => {
    const { width, height, detail } = group[0]
    const s = summary(group)!
    return (
      'Preset ' + key + ' · ' + width + ' × ' + height + ' · ' + detail + '% · ' + s.n + ' frames at ' + s.fps + ' FPS'
    )
  })
  const last = frames[frames.length - 1]
  const report = [
    'Japow · Practice · Automatic turns · Browser frames',
    (elapsed / 1000).toFixed(1) + ' s · ' + Math.round(last.metres) + ' m · ' + changes + ' detail changes',
    row('Full ride', whole),
    'Frame gaps · p50 ' + whole.p50 + ' · p95 ' + whole.p95 + ' · p99 ' + whole.p99 + ' ms',
    'Most in a row over 25 ms · ' + longest,
    row('Deep snow', powder),
    row('Fast turns in deep snow', turns),
    row('Slowest 30 frames', worst30),
    worst30 &&
      'Slow stretch from ' + Math.round(frames[first].metres) + ' to ' + Math.round(frames[first + 29].metres) + ' m',
    worst30 && row('Fast turns in those 30', summary(frames.slice(first, first + 30).filter(turn))),
    ...presets,
    'Last frame · ' + last.draws + ' draws · ' + last.triangles + ' triangles',
  ]
    .filter(Boolean)
    .join('\n')
  return { whole, turns, powder, worst30, changes, marks, elapsed, report }
}

export function steering(assist: number, turnSeconds: number | null) {
  const follow = Math.min(0.6, Math.max(-0.6, assist * 2.6))
  if (turnSeconds == null) return follow
  const phase = turnSeconds % 1.76
  return (phase < 0.39 || phase > 1.27 ? 0.97 : -0.97) + follow * 0.03
}
