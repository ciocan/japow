// Measure the board against the rail the page actually draws.
import { D, E, JUMP, M, RAIL_LINE, RIDING, RUN, TRAINING, U, type Game } from '../src/engine/module'
import type { Recorder } from '../src/engine/recording'
import { account, baseOf } from './deck'
import { boardAt, start, clamp } from './ride'

export const railMode = RAIL_LINE + TRAINING + RUN + RIDING
export const slides = ['straight', 'across', 'other', 'pop', 'hang', 'miss', 'slip', 'diagonal', 'late'] as const
export type Slide = (typeof slides)[number]

function top(g: Game) {
  let at = 0
  const rail = 9 * 3
  for (let b = 0; b < rail; b++) at += g.draws[D.counts + b]
  if (![0, 1, 2].some((i) => g.draws[D.counts + rail + i])) throw new Error('missing practice rail')
  const [x, y, z, scale, yaw, , tilt] = g.inst.subarray(at * 8, at * 8 + 8)
  const a = x + g.uni[U.org],
    b = y + g.uni[U.org + 1] + 0.5 * scale,
    c = z + g.uni[U.org + 2]
  const fx = -Math.sin(yaw),
    fz = -Math.cos(yaw),
    k = Math.hypot(1, tilt)
  return {
    length: 9 * scale,
    span: 9 * scale * k,
    slope: k,
    fx,
    fz,
    tilt,
    at(p: number[]) {
      const dx = p[0] - a,
        dz = p[2] - c
      const along = dx * fx + dz * fz
      return { along, across: dx * -fz + dz * fx, gap: (p[1] - b + tilt * along) / k }
    },
    speed(v: number[]) {
      return { into: (v[1] + tilt * (v[0] * fx + v[2] * fz)) / k, cross: v[0] * -fz + v[2] * fx }
    },
  }
}

export function recordRail(
  game: Game,
  tape: Recorder,
  name: Slide,
  hz: number,
  inspect?: (feature: ReturnType<typeof top>, frame: number) => void,
) {
  const seed = 4242
  tape.reset()
  start(game, seed, railMode)
  const moves: number[][] = [],
    marks: Record<string, number> = {}
  const path = ['frame,metres,along,across,gap,base,normal,centre,angle,twist,speed,into,cross,air,skid,fall,energy']
  let bar: ReturnType<typeof top> | undefined
  let steer = 0,
    flags = 0
  let paid = 0,
    awards = 0,
    length = 0
  const frames = []
  for (let i = 0; i < 7 * hz; i++) {
    game.build(6)
    game.frame(1 / hz, steer, 0, flags, 1.6, 330, 1, tape.at)
    const m = game.motion(),
      h = game.hud
    moves.push([game.e.jp_record_steer(tape.at), 0, flags, game.e.jp_record_dt(tape.at)])
    bar ??= top(game)
    inspect?.(bar, i)
    const { along, across, gap } = bar.at([m[M.x], m[M.y], m[M.z]])
    const deck = bar.at(boardAt(game))
    const base = deck.gap - 0.0115
    const centre = bar.at([m[M.com_x], m[M.com_y], m[M.com_z]]).across
    const b = U.rider + 16 * 12,
      u = game.uni
    const normal = (u[b + 1] * bar.tilt * bar.fx + u[b + 5] + u[b + 9] * bar.tilt * bar.fz) / Math.hypot(1, bar.tilt)
    const { into, cross } = bar.speed([m[M.vx], m[M.vy], m[M.vz]])
    const x = u[b],
      z = u[b + 8]
    const angle = Math.atan2(-x * bar.fz + z * bar.fx, (x * bar.fx + z * bar.fz) * Math.hypot(1, bar.tilt))
    const chest = U.rider + 12
    const twist = Math.acos(Math.min(1, Math.abs(u[chest] * x + u[chest + 4] * u[b + 4] + u[chest + 8] * z)))
    const grind = h.grind
    const speed = m[M.speed]
    const energy =
      m[M.kinetic] +
      m[M.potential] +
      m[M.stored] +
      m[M.wind] +
      m[M.snow] +
      m[M.damper] +
      m[M.brake] +
      m[M.impact] +
      m[M.brush] -
      m[M.work]
    const frame = {
      energy,
      deck,
      along,
      across,
      gap,
      base,
      normal,
      centre,
      angle,
      twist,
      speed,
      into,
      cross,
      grind,
      air: h.air,
      skid: h.skid,
      fall: h.how,
    }
    frames.push(frame)
    path.push(
      [
        i,
        h.metres,
        along,
        across,
        gap,
        base,
        normal,
        centre,
        angle,
        twist,
        speed,
        into,
        cross,
        h.air,
        h.skid,
        h.how,
        energy,
      ].join(','),
    )
    if (along >= -1.6) marks.approach ??= i
    if (grind > 0) {
      marks.entry ??= i
      if (grind >= 0.32) marks.balance ??= i
    } else if (marks.entry !== undefined) {
      marks.exit ??= i
      if (h.air <= 0) marks.land ??= i
    }
    for (const [code, a, b] of game.events)
      if (code === E.slide) {
        paid = a
        length = b
        awards++
        marks.paid = i
      }
    if (h.how) {
      marks.fall ??= i
      if (i >= marks.fall + 0.4 * hz) break
    }
    if (along > bar.length + 13) break
    steer = 0
    flags = 0
    if (name === 'miss' && h.metres > 5 && h.metres < 11) steer = -0.16
    if (name === 'slip' && h.metres > 22 && h.metres < 26) steer = 0.105
    if (grind > 0) {
      if (name === 'hang' || ((name === 'across' || name === 'other') && grind < 0.44))
        steer = name === 'other' ? -1 : 1
      if (name === 'late' && grind < 0.638) steer = 1
      if (name === 'diagonal' && grind < 0.44) steer = 0.34
      if (name === 'pop' && grind > 0.36) flags = JUMP
    }
  }
  return {
    seed,
    mode: railMode,
    name,
    moves,
    marks,
    frames,
    path,
    paid,
    length,
    awards,
    span: bar!.span,
    slope: bar!.slope,
  }
}

// Cut the running surface in the vertical plane through the pipe.
export function clearance(base: ReturnType<typeof baseOf>, bar: ReturnType<typeof top>) {
  let gap = Infinity
  const points = base.points().map((p) => bar.at(p))
  for (const [a, b] of base.edges) {
    const left = points[a],
      right = points[b]
    if (left.across * right.across > 0 || left.across === right.across) continue
    const t = left.across / (left.across - right.across)
    const along = left.along + t * (right.along - left.along)
    if (along < 0 || along > bar.length) continue
    gap = Math.min(gap, left.gap + t * (right.gap - left.gap))
  }
  return gap
}

// The steel is a circle before stretching the mesh along the slope.
// Clip each edge to the length of the pipe and measure its closest point.
export function pipeClearance(base: ReturnType<typeof baseOf>, bar: ReturnType<typeof top>) {
  const rim = (0.055 * bar.length) / 9
  let gap = Infinity
  const p = base.points().map((q) => bar.at(q))
  for (const [i, j] of base.edges) {
    const a = p[i],
      b = p[j],
      dz = b.along - a.along
    if (Math.max(a.along, b.along) < 0 || Math.min(a.along, b.along) > bar.length) continue
    const x = a.across,
      y = a.gap * bar.slope + rim
    const dx = b.across - x,
      dy = (b.gap - a.gap) * bar.slope
    const t0 = dz ? -a.along / dz : 0
    const t1 = dz ? (bar.length - a.along) / dz : 1
    const s = -(x * dx + y * dy) / (dx * dx + dy * dy || 1)
    const t = clamp(s, Math.max(0, Math.min(t0, t1)), Math.min(1, Math.max(t0, t1)))
    gap = Math.min(gap, Math.hypot(x + t * dx, y + t * dy) - rim)
  }
  return gap
}

// A pair of turns on each mountain. The last two values are the
// recorded steering in 127ths. Let go ten metres before the pipe.
export const approaches = [
  [4242, 14, 41, 5],
  [285529, 10, -21, 51],
  [1581985, 14, -52, 33],
  [123472, 17, 55, -26],
  [254661, 16, 65, -7],
  [300963, 38, 15, -22],
  [1504815, 10, 35, 14],
  [3233423, 17, -33, 1],
] as const

// Start from the top with the ordinary fences and falls in practice.
export function fullApproach(
  g: Game,
  tape: Recorder,
  seed = 4242,
  first = 41,
  second = 5,
  at = 807.2,
  hz = 60,
  gear = 0,
) {
  const mode = RIDING + RUN + TRAINING + gear
  start(g, seed, mode)
  tape.reset()
  const base = baseOf(g)
  const moves: number[][] = []
  const marks: Record<string, number> = {}
  let bar: ReturnType<typeof top> | undefined
  let steer = 0,
    paid = 0,
    caught = 0
  const frames = []
  for (let i = 0; i < hz * 180; i++) {
    g.prepare()
    // Use the same rounded moves all the way down. Start drawing
    // before we need the first view of the rail at 13 metres.
    if (!i || at - g.hud.metres > 18) {
      const move = tape.take(1 / hz, steer, 0, 0)
      g.observe(move.dt, move.steer, 0, 0, 1.6, 'none')
    } else g.frame(1 / hz, steer, 0, 0, 1.6, 330, 1, tape.at)
    const h = g.hud,
      left = at - h.metres
    moves.push([g.e.jp_record_steer(tape.at), 0, 0, g.e.jp_record_dt(tape.at)])
    if (h.mode !== RIDING && !bar) break
    steer =
      left > 65
        ? clamp(g.aim(h.speed * 0.75, false) * 2.6, -0.6, 0.6)
        : left > 34
          ? first / 127
          : left > 10
            ? second / 127
            : 0
    if (left > 13) continue
    bar ??= top(g)
    const m = g.motion()
    const { across, along, gap } = bar.at([m[M.x], m[M.y], m[M.z]])
    const { into, cross } = bar.speed([m[M.vx], m[M.vy], m[M.vz]])
    const low = along >= -1 && along < bar.length + 1 ? clearance(base, bar) : Infinity
    const rim = along >= -1 && along < bar.length + 1 ? pipeClearance(base, bar) : Infinity
    frames.push({
      i,
      along,
      across,
      gap,
      cross,
      into,
      low,
      rim,
      deck: bar.at(boardAt(g)),
      energy: account(m),
      grind: h.grind,
      air: h.air,
      speed: h.speed,
      groom: h.groom,
    })
    if (along >= -1.6) marks.approach ??= i
    if (h.grind > 0) {
      marks.entry ??= i
      if (along > bar.length * 0.5) marks.middle ??= i
    } else if (marks.entry !== undefined) {
      marks.exit ??= i
      if (h.air <= 0) marks.land ??= i
    }
    for (const [code, , metres] of g.events) {
      if (code === E.slide) {
        marks.paid = i
        paid = metres
      }
      if (code === E.bird) caught++
    }
    if (h.mode !== RIDING) {
      marks.fall ??= i
      if (i - marks.fall >= 0.25 * hz) break
    }
    if (left < -26) break
  }
  return { seed, mode, moves, marks, frames, paid, caught, how: g.hud.how, span: bar?.span ?? 0 }
}
