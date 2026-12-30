import type { Game } from '../src/engine/module'
import { button } from '../src/engine/input'

export type Point = [ms: number, x: number, y: number]

/** Send timestamped events at their own rate, then sample with the frame clock. */
export function controller(g: Game) {
  const { e } = g
  const at = g.reserve(e.jp_controls_size())
  const left = g.reserve(e.jp_thumb_size())
  const right = g.reserve(e.jp_thumb_size())

  const reset = (practice = true) => e.jp_setup_controls(at, Number(practice))
  const key = (name: string, down = true, air = false, repeat = false, practice = true) => {
    const bit = button(name, practice)
    if (!bit) throw Error('unmapped key ' + name)
    e.jp_key(at, bit, Number(down), Number(repeat), Number(air))
  }
  const read = (dt: number, l = false, r = false, air = false, lock = 50) => {
    const bits = e.jp_input(at, left, dt, Number(l), Number(r), Number(air), lock)
    return { steer: e.jp_steer(at), hold: bits & 3, flags: bits >>> 2 }
  }

  function pointer(
    points: Point[],
    hz: number,
    phase: number,
    rightSide = true,
    air = false,
    cancel = false,
    short = 390,
  ) {
    reset()
    const hand = rightSide ? right : left
    const a = Number(air),
      side = Number(rightSide),
      lock = e.jp_reach(short)
    let i = 0,
      down = false
    const step = 1000 / hz,
      events: number[] = [],
      holds: number[] = [],
      frames: number[][] = []
    for (let time = phase * step; time <= points.at(-1)![0] + 3 * step; time += step) {
      while (i < points.length && points[i][0] <= time) {
        const [ms, x, y] = points[i]
        if (i === 0) {
          e.jp_down(at, hand, side, a, x, y, ms)
          down = true
        } else if (i === points.length - 1) {
          if (side) e.jp_right_up(at, x, y, ms, a, Number(cancel))
          else e.jp_touch(at, 0, a)
          down = false
        } else e.jp_drag(at, hand, side, a, x, y, ms, lock)
        i++
      }
      const { steer, hold, flags } = read(1 / hz, down && !side, down && rightSide, air, lock)
      if (flags) events.push(flags)
      if (hold !== holds.at(-1)) holds.push(hold)
      frames.push([time, steer, hold, flags])
    }
    return { events, holds, frames }
  }
  return { at, reset, key, read, pointer }
}
