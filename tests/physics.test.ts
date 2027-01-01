// Does the riding obey physics? Rides the module and measures what the forces must be from how the rider moves.

import { expect, setDefaultTimeout, test } from 'bun:test'
import { E, OVER, U, type Readout } from '../src/engine/module'
import { boardAt, loadGame, quantile, seedOf, standing, start, type Move } from './ride'

setDefaultTimeout(60_000)
const G = 9.81,
  DT = 1 / 120
const g = await loadGame()

/** One moment of a ride: the readout, where the board is, and seconds since the start. */
type Moment = Readout & { p: number[]; t: number }

/** Ride a mountain, giving each moment along with the one before it. */
function* ride(mountain: number, seconds: number, steer: (h: Readout, t: number) => Move): Generator<[Moment, Moment]> {
  start(g, seedOf(mountain))
  let was: Moment | null = null
  for (let t = 0; t < seconds / DT; t++) {
    const [s, hold, flags] = steer(g.hud, t * DT)
    g.build(2)
    g.observe(DT, s, hold, flags, 0.46, 'none')
    const h: Moment = { ...g.hud, p: boardAt(g), t: t * DT }
    if (h.mode === OVER) return
    if (was) yield [h, was]
    was = h
  }
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const speed3 = (h: Moment, w: Moment) => h.p.map((x, i) => (x - w.p[i]) / DT)

// A turn: the push sideways must hold up a body leaning at that angle, so v * turn rate = g * tan(lean).
test('a turn pushes as hard as its lean can balance', () => {
  const share: Record<string, number[]> = { gentle: [], middling: [], hard: [] }
  for (let m = 1; m <= 6; m++) {
    let settled = 0
    for (const [h, w] of ride(m, 60, (_h, t) => [[0.25, 0.5, 1][m % 3] * (Math.sin(t * 2) > 0 ? 1 : -1), 1, 0])) {
      settled =
        h.air === 0 &&
        standing(h) &&
        Math.abs(h.lean - w.lean) < 0.004 &&
        Math.abs(h.dir) < 1.2 &&
        Math.abs(h.u) < 28 &&
        h.speed > 9
          ? settled + 1
          : 0
      if (settled < 8 || Math.abs(h.lean) < 0.12) continue
      const real = (h.speed * (h.dir - w.dir)) / DT,
        need = G * Math.tan(h.lean)
      share[Math.abs(h.lean) < 0.45 ? 'gentle' : Math.abs(h.lean) < 0.85 ? 'middling' : 'hard'].push(real / need)
    }
  }
  for (const [k, v] of Object.entries(share)) {
    console.log(`a ${k} turn pushes ${quantile(v).toFixed(2)} times what its lean can balance (n ${v.length})`)
    expect(v.length).toBeGreaterThan(30)
    expect(Math.abs(quantile(v) - 1)).toBeLessThan(0.15)
  }
})

// In the air nothing pushes on the rider but gravity and a little wind.
test('only gravity and a little wind act in the air', () => {
  const fall: number[] = [],
    bend: number[] = []
  for (let m = 1; m <= 6; m++) {
    let prev: number[] | null = null
    for (const [h, w] of ride(m, 60, (h, t) => [h.air > 0 ? 0.8 : g.guide(), 1, h.air === 0 && t % 2 < DT ? 1 : 0])) {
      if (h.air > 0.1 && w.air > 0.1 && standing(h) && Math.abs(h.u) < 30) {
        const v = speed3(h, w)
        if (prev) {
          fall.push((prev[1] - v[1]) / DT)
          bend.push(Math.abs(wrap(Math.atan2(v[0], -v[2]) - Math.atan2(prev[0], -prev[2]))) / DT)
        }
        prev = v
      } else prev = null
    }
  }
  console.log(
    `in the air the rider falls at ${quantile(fall).toFixed(2)} m/s2, and holding the thumb over bends the flight by ${(quantile(bend) * 57.3).toFixed(0)} degrees a second`,
  )
  expect(Math.abs(quantile(fall) - G)).toBeLessThan(0.7)
  expect(quantile(bend)).toBeLessThan(0.05)
})
// Height and speed are traded, never made. Skating off slowly, jumps and gates are the only motors.
test('height and speed are traded, never made', () => {
  let made = 0,
    fell = 0
  for (let m = 1; m <= 6; m++) {
    let past: number[] = [],
      quiet = 0
    for (const [h, w] of ride(m, 90, () => [g.guide(), 1, 0])) {
      const v = speed3(h, w)
      if (h.speed < 10.5 || h.grind > 0 || h.tumble > 0 || g.events.some(([code]) => code === E.pop || code === E.gate))
        quiet = 0.4
      fell += Math.max(w.p[1] - h.p[1], 0) * G
      quiet -= DT
      if (quiet > 0) {
        past = []
        continue
      }
      past.push((v[0] ** 2 + v[1] ** 2 + v[2] ** 2) / 2 + G * h.p[1])
      if (past.length === 31) {
        made += Math.max(past[30] - past[0], 0)
        past = []
      }
    }
  }
  console.log(`riding makes ${((made / fell) * 100).toFixed(1)}% of its energy out of nothing`)
  expect(made / fell).toBeLessThan(0.03)
})

// A drop on to a steep landing turns into speed; the same drop on to the flat does not.
test('a steep landing turns into speed and a flat one does not', () => {
  const steep: number[] = [],
    flat: number[] = []
  for (let m = 1; m <= 8; m++) {
    let mark: { t: number; v: number; p: number[] } | null = null
    for (const [h, w] of ride(m, 90, (h, t) => [h.air > 0 ? 0 : g.guide(), 1, h.air === 0 && t % 3 < DT ? 1 : 0])) {
      const hit = g.events.some(([code, , b]) => code === E.land && b > 0.6)
      if (hit && standing(h)) mark = { t: h.t, v: w.speed, p: h.p }
      if (mark && (h.air > 0 || !standing(h))) mark = null
      if (mark && h.t - mark.t > 0.2) {
        const slope = (mark.p[1] - h.p[1]) / Math.hypot(h.p[0] - mark.p[0], h.p[2] - mark.p[2])
        if (slope > 0.45) steep.push(h.speed - mark.v)
        else if (slope < 0.25) flat.push(h.speed - mark.v)
        mark = null
      }
    }
  }
  console.log(
    `landing on a steep slope changes speed by ${quantile(steep).toFixed(1)} m/s, on the flat ${quantile(flat).toFixed(1)} (n ${steep.length}, ${flat.length})`,
  )
  expect(quantile(steep)).toBeGreaterThan(quantile(flat) + 0.8)
})

// Skidding costs speed: the harder the turns, the slower the run.
test('skidding costs speed', () => {
  const [straight, easy, hard] = [0, 0.45, 1].map((how) => {
    const v: number[] = []
    for (let m = 1; m <= 4; m++)
      for (const [h] of ride(m, 14, (_h, t) => [how * (Math.sin(t * 2.4) > 0 ? 1 : -1), 1, 0]))
        if (h.t > 5 && standing(h)) v.push(h.speed)
    return quantile(v)
  })
  console.log(`straight ${straight.toFixed(1)} m/s, easy turns ${easy.toFixed(1)}, hard turns ${hard.toFixed(1)}`)
  expect(straight).toBeGreaterThan(easy)
  expect(easy).toBeGreaterThan(hard + 1)
})

// A flick throws a spin. Nothing can turn it round in the air, and it comes round in time to land.
test('a flick throws a spin that nothing can turn round', () => {
  const kept: number[] = [],
    turned: number[] = []
  let spun = 0,
    fell = 0,
    back = 0
  for (let m = 1; m <= 8; m++) {
    let next = 3,
      way = 1,
      early = 0,
      cut = false,
      sent = false
    for (const [h, w] of ride(m, 60, (h, t) => {
      // Every second spin gets a flick the other way once it is turning.
      if (h.air > 0) {
        const late = cut && !sent && h.air > 0.44
        if (late) sent = true
        return [0, 1, late ? (way > 0 ? 8 : 16) : 0]
      }
      if (t > next && Math.abs(h.u) < 20) {
        next = t + 3.5
        way = -way
        cut = !cut
        sent = false
        return [0, 1, 1 | (way > 0 ? 16 : 8)]
      }
      return [g.guide(), 1, 0]
    })) {
      const rate = (h.spin - w.spin) / DT
      if (h.air > 0.4 && w.air <= 0.4) early = rate
      if (h.air > 0.62 && w.air <= 0.62 && Math.abs(early) > 3 && cut) kept.push(rate / early)
      for (const [code, a, b] of g.events) {
        if (code === E.land && b > 0.7 && Math.abs(early) > 3) spun++
        if (code === E.crash && Math.abs(early) > 3 && w.air > 0.7) fell++
        if (code === E.trick) {
          if (Math.abs(early) > 3) {
            turned.push(Math.abs(a) * 180)
            if (a * early < 0) back++
          }
        }
      }
      if (h.air === 0) early = 0
    }
  }
  console.log(
    `a spin keeps ${(quantile(kept) * 100).toFixed(0)}% of its speed when a second flick goes against it, and ${back} of ${turned.length} came down turned the other way`,
  )
  console.log(`${spun} spins, ${fell} falls, half turns to ${Math.max(...turned)} degrees`)
  expect(kept.length).toBeGreaterThan(10)
  expect(quantile(kept)).toBeGreaterThan(0.8)
  expect(back).toBe(0)
  expect(spun).toBeGreaterThan(20)
  expect(fell / spun).toBeLessThan(0.15)
})

// A flip turns steadily through the whole jump, and one thrown in good time comes round.
test('a flip turns through the whole jump and comes round', () => {
  const share: number[] = [],
    rate: number[] = []
  let thrown = 0,
    fell = 0,
    done = 0
  for (let m = 1; m <= 8; m++) {
    let next = 3,
      sent = false,
      up = false
    for (const [h, w] of ride(m, 60, (h, t) => {
      if (h.air === 0) {
        sent = false
        if (t > next && Math.abs(h.u) < 20) {
          next = t + 3.5
          return [0, 1, 1]
        }
        return [g.guide(), 1, 0]
      }
      if (!sent && h.air > 0.2 && h.air < 0.3) {
        sent = true
        return [0, 1, m % 2 ? 2 : 4]
      }
      return [0, 1, 0]
    })) {
      if (h.air > 0 && Math.abs(h.flip) > 0.3) rate.push(Math.abs(h.flip - w.flip) / DT)
      if (w.air > 0.2 && w.air < 0.4 && Math.abs(w.flip) > 0.4 && standing(h)) up = true
      if (up && (h.air === 0 || h.tumble > 0)) {
        up = false
        thrown++
        share.push(w.air)
        if (h.tumble > 0) fell++
      }
      for (const [code, , b] of g.events) if (code === E.trick && Math.abs(b) >= 9) done++
    }
  }
  console.log(
    `${thrown} flips thrown, ${done} landed, ${fell} falls, turning at ${quantile(rate).toFixed(1)} rad/s in jumps of ${quantile(share).toFixed(1)} s`,
  )
  expect(thrown).toBeGreaterThan(20)
  expect(done / thrown).toBeGreaterThan(0.85)
})

// A flick from the snow is answered. The thumb comes down, and the flick follows up to a tenth of a second later.
test('a flick from the snow is answered', () => {
  let asked = 0,
    got = 0,
    fell = 0
  for (let m = 1; m <= 10; m++) {
    let next = 3,
      at = -9,
      code = 2,
      most = 0,
      open = false
    const close = () => {
      if (open) {
        asked++
        if (most > (code < 8 ? 5.5 : 2.8)) got++
        open = false
      }
    }
    for (const [h] of ride(m, 80, (h, t) => {
      if (h.air === 0 && t > next && Math.abs(h.u) < 25 && standing(h) && h.speed > 6) {
        close()
        next = t + 2.6
        at = t + (((asked * 7) % 12) + 1) * DT
        code = [2, 4, 8, 16][asked % 4]
        most = 0
        open = true
        return [0, 1, 1]
      }
      if (at > 0 && t >= at) {
        at = -9
        return [0, 1, code]
      }
      return [h.air > 0 ? 0 : g.guide(), 1, 0]
    })) {
      if (open && h.t < next - 0.9) most = Math.max(most, Math.abs(code < 8 ? h.flip : h.spin))
      if (open && h.tumble > 0) {
        fell++
        open = false
      }
    }
  }
  console.log(`${asked} flicks from the snow: ${((got / asked) * 100).toFixed(1)}% answered, ${fell} falls`)
  expect(asked).toBeGreaterThan(100)
  expect(got / asked).toBeGreaterThan(0.96)
})

// Legs: a landing folds the knees at once and lets them up slowly.
test('a landing folds the legs at once and lets them up slowly', () => {
  const down: number[] = [],
    up: number[] = [],
    deep: number[] = []
  for (let m = 1; m <= 12; m++) {
    let next = 3,
      landed = -1,
      tall: number[] = []
    for (const [h] of ride(m, 60, (h, t) => {
      if (h.air === 0 && t > next) {
        next = t + 4
        return [0, 1, 1]
      }
      return [g.guide() * (h.air > 0 ? 0 : 1), 1, 0]
    })) {
      // Hips over the board, in metres.
      const B = g.uni.subarray(U.rider, U.rider + 204),
        hips = Math.hypot(B[3] + B[1] * 0.95 - B[195], B[7] + B[5] * 0.95 - B[199], B[11] + B[9] * 0.95 - B[203])
      const hit = g.events.find(([code, , b]) => code === E.land && b > 0.5)
      if (hit && h.tumble <= 0 && h.groom < 0.5) {
        if (hit[1] > 0.4) {
          landed = h.t
          tall = []
        }
      }
      if (landed >= 0) {
        tall.push(hips)
        if (h.air > 0 || h.tumble > 0) landed = -1
        else if (h.t - landed > 0.9) {
          const low = Math.min(...tall.slice(0, 60)),
            i = tall.indexOf(low),
            end = quantile(tall.slice(-20))
          deep.push(tall[0] - low)
          if (end - low > 0.08) {
            down.push(i * DT)
            up.push(tall.findIndex((x, j) => j > i && x > low + 0.8 * (end - low)) * DT - i * DT)
          }
          landed = -1
        }
      }
    }
  }
  console.log(
    `after a landing the hips drop ${(quantile(deep) * 100).toFixed(0)} cm in ${quantile(down).toFixed(2)} s and rise in ${quantile(up).toFixed(2)} s (n ${down.length})`,
  )
  expect(down.length).toBeGreaterThan(5)
  expect(quantile(deep)).toBeGreaterThan(0.15)
  expect(quantile(down)).toBeLessThan(0.35)
  expect(quantile(up)).toBeGreaterThan(quantile(down))
})
