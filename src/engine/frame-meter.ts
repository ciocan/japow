// Count actual browser animation intervals. The step Blood plays back
// is capped and can slow down during a fall.
import type { Readout } from './module'
import type { Renderer } from './render'

type Picture = Pick<Renderer, 'level' | 'calls' | 'tris'> & {
  canvas: { width: number; height: number }
  quality: { detail: number }
}

type Contact = Pick<Readout, 'sink' | 'air' | 'grind' | 'tumble'>

const WINDOW = 30

function rate(n: number, ms: number) {
  return n + (n === 1 ? ' frame at ' : ' frames at ') + ((n * 1000) / ms).toFixed(1) + ' FPS'
}

export class FrameMeter {
  private readonly recent = new Float64Array(WINDOW)
  private cursor = 0
  private filled = 0
  private duration = 0
  private worst = 0
  private late = 0
  private streak = 0
  private deep = false
  private deepFrames = 0
  private deepTime = 0
  private deepSlow = 0
  private previousStep = 0
  private previousDraw = 0
  private last = -1
  private readonly gaps = new Float64Array(256)
  private readonly counts = new Uint32Array(5)
  private readonly elapsed = new Float64Array(5)
  private switches = 0
  private head = 0
  private used = 0
  private span = 0
  private next = 0
  private time = 0
  private frames = 0
  private slow = 0
  private longest = 0
  private step = 0
  private draw = 0
  private level = 0
  private detail = 0
  private width = 0
  private height = 0
  private calls = 0
  private tris = 0

  pause() {
    this.last = -1
    this.cursor = this.filled = this.duration = this.late = 0
    this.used = this.span = this.head = 0
    this.next = this.time
  }

  // A slow turn can end as the board leaves the snow. Count the picture
  // that started the interval, down to its CPU times and detail setting.
  private count(ms: number, level: number) {
    this.step += this.previousStep
    this.draw += this.previousDraw
    const late = ms > 25
    if (this.deep) {
      this.deepFrames++
      this.deepTime += ms
      if (late) this.deepSlow++
    }
    this.time += ms
    this.frames++
    if (late) this.slow++
    this.longest = Math.max(this.longest, ms)
    this.late = late ? this.late + 1 : 0
    this.streak = Math.max(this.streak, this.late)
    // An uninterrupted stretch of 30 frames can span more than a second.
    if (this.filled === WINDOW) this.duration -= this.recent[this.cursor]
    else this.filled++
    this.recent[this.cursor] = ms
    this.cursor = (this.cursor + 1) % WINDOW
    this.duration += ms
    if (this.filled === WINDOW) this.worst = Math.max(this.worst, this.duration)
    this.counts[this.level]++
    this.elapsed[this.level] += ms
    if (level !== this.level) this.switches++
  }

  // Keep the last second for the corner. Keep totals for the whole
  // attempt, including the slowest frames. Never count the pause.
  frame(now: number, step: number, draw: number, r: Picture, h?: Contact) {
    if (now <= this.last) return null
    const first = this.last < 0
    const ms = now - this.last
    if (!first) this.count(ms, r.level)
    this.last = now
    this.previousStep = step
    this.previousDraw = draw
    // Use the depth at which the nose starts splitting the snow in powder.blood.
    this.deep = !!h && h.sink > Math.fround(0.18) && h.air <= 0 && h.tumble <= 0 && h.grind <= 0
    this.width = r.canvas.width
    this.height = r.canvas.height
    this.level = r.level
    this.detail = r.quality.detail
    this.calls = r.calls
    this.tris = r.tris
    if (first) return null

    const q = this.gaps
    while (this.used && (this.used === q.length || this.span + ms - q[this.head] >= 1000)) {
      this.span -= q[this.head]
      this.head = (this.head + 1) % q.length
      this.used--
    }
    q[(this.head + this.used) % q.length] = ms
    this.used++
    this.span += ms
    if (this.span < 250 || this.time < this.next) return null
    this.next = this.time + 250
    const mean = this.span / this.used
    return Math.round(1000 / mean) + ' FPS · ' + mean.toFixed(1) + ' ms'
  }

  report() {
    if (!this.frames) return null
    const mean = this.time / this.frames
    return {
      fps: (1000 / mean).toFixed(1),
      mean: mean.toFixed(1),
      seconds: (this.time / 1000).toFixed(1),
      frames: this.frames,
      slow: this.slow,
      slowest: this.worst ? ((1000 * WINDOW) / this.worst).toFixed(1) : null,
      streak: this.streak,
      powder: this.deepFrames ? rate(this.deepFrames, this.deepTime) + ' · ' + this.deepSlow + ' over 25 ms' : null,
      longest: this.longest.toFixed(1),
      step: (this.step / this.frames).toFixed(2),
      draw: (this.draw / this.frames).toFixed(2),
      width: this.width,
      height: this.height,
      level: this.level,
      switches: this.switches,
      rates: Array.from(this.counts, (n, i) => (n ? i + ' · ' + rate(n, this.elapsed[i]) : '')).filter(Boolean),
      detail: Math.round(this.detail * 100),
      calls: this.calls,
      tris: this.tris,
    }
  }
}

export type FrameReport = NonNullable<ReturnType<FrameMeter['report']>>

export function slowestFrames(r: FrameReport) {
  return r.slowest && 'Slowest ' + WINDOW + ' frames · ' + r.slowest + ' FPS'
}

export function describeFrames(r: FrameReport) {
  return [
    'Japow · Practice · Browser frames',
    r.fps + ' FPS · ' + r.mean + ' ms average · ' + r.seconds + ' s',
    r.slow + ' of ' + r.frames + ' intervals over 25 ms · ' + r.longest + ' ms longest',
    slowestFrames(r),
    r.streak ? 'Most in a row over 25 ms · ' + r.streak : null,
    r.powder && 'Deep snow · ' + r.powder,
    'CPU averages · ' + r.step + ' ms update · ' + r.draw + ' ms draw submission',
    'Last frame · ' + r.width + ' × ' + r.height + ' · detail ' + r.detail + '% (preset ' + r.level + ')',
    r.calls + ' draws · ' + r.tris + ' triangles',
    'Detail changes · ' + r.switches,
    ...r.rates.map((row) => 'Preset ' + row),
  ]
    .filter(Boolean)
    .join('\n')
}
