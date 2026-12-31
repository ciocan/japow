// Count actual browser animation intervals. The step Blood plays back
// is capped and can slow down during a fall.
import type { Renderer } from './render'

type Picture = Pick<Renderer, 'level' | 'calls' | 'tris'> & {
  canvas: { width: number; height: number }
  quality: { detail: number }
}

export class FrameMeter {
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
    this.used = this.span = this.head = 0
    this.next = this.time
  }

  // Keep the last second for the corner. Keep totals for the whole
  // attempt, including the slowest frames. Never count the pause.
  frame(now: number, step: number, draw: number, r: Picture) {
    if (this.last < 0) {
      this.last = now
      this.level = r.level
      return null
    }
    const ms = now - this.last
    if (ms <= 0) return null
    this.last = now
    this.time += ms
    this.frames++
    if (ms > 25) this.slow++
    this.longest = Math.max(this.longest, ms)
    this.step += step
    this.draw += draw
    // The interval just ended belongs to the previous picture.
    this.counts[this.level]++
    this.elapsed[this.level] += ms
    if (r.level !== this.level) this.switches++
    this.width = r.canvas.width
    this.height = r.canvas.height
    this.level = r.level
    this.detail = r.quality.detail
    this.calls = r.calls
    this.tris = r.tris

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
      longest: this.longest.toFixed(1),
      step: (this.step / this.frames).toFixed(2),
      draw: (this.draw / this.frames).toFixed(2),
      width: this.width,
      height: this.height,
      level: this.level,
      switches: this.switches,
      rates: Array.from(this.counts, (n, i) =>
        n
          ? i +
            ' · ' +
            n +
            (n === 1 ? ' frame at ' : ' frames at ') +
            ((n * 1000) / this.elapsed[i]).toFixed(1) +
            ' FPS'
          : '',
      ).filter(Boolean),
      detail: Math.round(this.detail * 100),
      calls: this.calls,
      tris: this.tris,
    }
  }
}

export type FrameReport = NonNullable<ReturnType<FrameMeter['report']>>

export function describeFrames(r: FrameReport) {
  return [
    'Japow · Practice · Browser frames',
    r.fps + ' FPS · ' + r.mean + ' ms average · ' + r.seconds + ' s',
    r.slow + ' of ' + r.frames + ' intervals over 25 ms · ' + r.longest + ' ms longest',
    'CPU averages · ' + r.step + ' ms update · ' + r.draw + ' ms draw submission',
    'Last frame · ' + r.width + ' × ' + r.height + ' · detail ' + r.detail + '% (preset ' + r.level + ')',
    r.calls + ' draws · ' + r.tris + ' triangles',
    'Detail changes · ' + r.switches,
    ...r.rates.map((row) => 'Preset ' + row),
  ].join('\n')
}
