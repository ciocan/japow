import { type FoxRun, type Point, prepare, place } from '../src/engine/fox-line'
import { heightAt } from '../src/engine/resort'
import { E, GRAB, U, type Game } from '../src/engine/module'
import { Scenery } from '../src/engine/scenery'
import { type Mountain, rusutsu, turn } from './hill'
import { clamp } from './ride'

export function foxRider(run: FoxRun) {
  return foxRiderOn(rusutsu, run)
}

/** One board on the real survey. The same solid trees load around it as on a phone. */
export async function foxRiderOn(hill: Mountain, run: FoxRun) {
  const { ride: game, resort: map } = hill
  const { line, finish, start, birds } = prepare(run, map)
  const { instance } = await WebAssembly.instantiate(
    await Bun.file(new URL('../src/engine/resort.wasm', import.meta.url)).arrayBuffer(),
  )
  const scene = new Scenery(instance, map)
  const distance = [0]
  for (let j = 2; j < line.length; j += 2)
    distance.push(distance.at(-1)! + Math.hypot(line[j] - line[j - 2], line[j + 1] - line[j - 1]))

  function drive(steer: number, hold: number, flags: number) {
    game.fillHill()
    const trees = scene.nearby(game.boardX, game.boardZ)
    if (trees) game.plantHill(trees)
    game.observe(1 / 60, steer, hold, flags, 390 / 844, 'none')
  }
  function step(steer = 0, brake = false) {
    drive(steer, brake ? 2 : 0, brake ? GRAB : 0)
  }
  function begin(from = start, waiting = birds, end = finish, jumps = run.rolls[0]) {
    scene.reset()
    game.startHill(from.x, from.z, from.dir)
    const n = game.foxRun(line, waiting, end, jumps, run.splits)
    for (let i = 0; i < 6; i++) step()
    return n
  }
  function singles(s: number) {
    for (const [at] of run.spots) if (s >= at - 45 && s <= at - 1.6) return place(line, at, 0)
    return null
  }
  function pairs(s: number): Point | null {
    for (const [at, side] of run.spots) {
      if (s < at - 45 || s > at + 6) continue
      // Point between the two birds until the nose of the board reaches them.
      const [x, z] = place(line, at, side)
      const h = game.hud
      if ((x - h.x) * Math.sin(h.dir) + (h.z - z) * Math.cos(h.dir) >= 1.9) return [x, z]
    }
    return null
  }
  function from(s: number) {
    const [x, z] = place(line, s, 0),
      [a, b] = place(line, s + 15, 0)
    return { x, z, dir: Math.atan2(a - x, z - b) }
  }
  const seen = (p: number[]) => picture(game, p)
  function choice(index: number) {
    const u = game.uni
    for (let i = 9 * index; i < 9 * (index + 1); i += 3) {
      const p = [0, 1, 2].map((j) => birds[i + j] - u[U.org + j])
      const { x, y, depth } = seen(p)
      if (depth < 0 || Math.abs(x) > 0.91 || Math.abs(y) > 0.82) return false
      for (let j = 1; j < 12; j++) {
        const at = (k: number) => u[U.org + k] + u[U.eye + k] + ((p[k] - u[U.eye + k]) * j) / 12
        if (at(1) < heightAt(map, at(0), at(2)) + 0.15) return false
      }
    }
    return true
  }
  function nearest(x: number, z: number, at = -1) {
    let d = Infinity,
      along = 0,
      next = at
    for (let j = Math.max(at - 5, 0); j <= Math.min(at < 0 ? Infinity : at + 25, distance.length - 2); j++) {
      const a = line[2 * j],
        b = line[2 * j + 1],
        dx = line[2 * j + 2] - a,
        dz = line[2 * j + 3] - b
      const f = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz), 0, 1)
      const gap = (x - a - f * dx) ** 2 + (z - b - f * dz) ** 2
      if (gap < d) {
        d = gap
        along = distance[j] + f * (distance[j + 1] - distance[j])
        next = j
      }
    }
    return { d: Math.sqrt(d), along, at: next }
  }
  // Birds clustered together let us choose the size of the flock before a real crash.
  function hit(s: number, count: number, trunk: Point) {
    const [x, z] = place(line, s - 125, 0)
    const flock = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) flock.set([x, heightAt(map, x, z) + 1.15, z], 3 * i)
    begin(from(s - 165), flock)
    let at = -1
    for (let i = 0; i < 45 * 60; i++) {
      const h = game.hud,
        p = nearest(h.x, h.z, at)
      at = p.at
      const [a, b] =
        p.along < s - 127 ? [x, z] : p.along >= s - 50 ? trunk : place(line, p.along + 7 + 0.8 * h.speed, 0)
      step(clamp(turn(Math.atan2(a - h.x, h.z - b) - h.dir) * 2.2))
      for (const [code, lost] of game.events) {
        if (code === E.crash) return { before: h.flock, after: game.hud.flock, lost, along: p.along }
      }
    }
    throw new Error('Missed the tree')
  }
  function follow(most: number, aim?: (s: number) => Point | null, secondsLeft = 400) {
    let seconds = 0,
      off = 0,
      at = -1,
      falls = 0,
      brushes = 0,
      brake = false,
      reached = false,
      boarded = false
    for (let i = 0; i < secondsLeft * 60; i++) {
      const h = game.hud,
        p = nearest(h.x, h.z, at)
      at = p.at
      seconds = (i + 6) / 60
      off = Math.max(off, p.d)
      for (const [code] of game.events) {
        if (code === E.crash) falls++
        if (code === E.brush) brushes++
      }
      if (h.chair >= 0) {
        boarded = true
        break
      }
      if (Math.hypot(h.x - finish[0], h.z - finish[1]) < 12) {
        reached = true
        break
      }
      const [a, b] = aim?.(p.along) ?? place(line, p.along + 7 + 0.8 * h.speed, 0)
      const error = turn(Math.atan2(a - h.x, h.z - b) - h.dir)
      // Braking turns the board across the slope. Release it before trying to steer.
      brake = h.speed > (brake ? most - 1.3 : most) && Math.abs(error) < (brake ? 0.14 : 0.08)
      step(clamp(error * 2.2), brake)
    }
    return { seconds, off, falls, brushes, reached, boarded, flock: game.hud.flock }
  }
  function lateThumb(slow: boolean) {
    const { e } = game
    const controls = game.reserve(e.jp_controls_size())
    const hand = game.reserve(e.jp_thumb_size())
    const reach = e.jp_reach(390)
    begin()
    e.jp_setup_controls(controls, 1)
    e.jp_down(controls, hand, 0, 0, 90, 600, 0)
    // A turn every seven frames, using where the fox was fifteen frames ago.
    const past: { angle: number; speed: number }[] = []
    let low = Infinity,
      x = 90,
      brake = false,
      falls = 0
    for (let i = 0; i < 240 * 60 && !game.way.home; i++) {
      const h = game.hud,
        f = game.way.fox
      if (game.way.along >= 155 && game.way.along <= 380) low = Math.min(low, h.speed * 3.6)
      past.push({ angle: turn(Math.atan2(f.x - h.x, h.z - f.z) - h.dir), speed: h.speed })
      if (i % 7 === 0) {
        const { angle, speed } = past[Math.max(0, i - 15)]
        const lean = Math.max(-1, Math.min(1, angle * 2.2))
        // The middle six percent of the thumb ring does not turn the board.
        x = 90 + reach * (0.06 * Math.sign(lean) + 0.94 * lean)
        brake = slow && speed > (brake ? 11.2 : 12.5) && Math.abs(angle) < (brake ? 0.14 : 0.08)
      }
      const air = Number(h.air > 0)
      e.jp_drag(controls, hand, 0, air, x, brake ? 688 : 600, (i * 1000) / 60, reach)
      const bits = e.jp_input(controls, hand, 1 / 60, 1, 0, air, reach)
      drive(e.jp_steer(controls), bits & 3, bits >>> 2)
      if (game.events.some(([event]) => event === E.crash)) falls++
    }
    return { falls, low, reached: game.way.home }
  }
  return {
    game,
    lateThumb,
    distance,
    drive,
    begin,
    follow,
    pairs,
    singles,
    step,
    line,
    finish,
    start,
    birds,
    scene,
    nearest,
    from,
    hit,
    seen,
    choice,
  }
}

// Use the lens that followed the actual ride, including its roll and the phone aspect.
export function picture(game: Game, p: number[]) {
  const u = game.uni
  const dot = (i: number) => p.reduce((sum, v, j) => sum + (v - u[U.eye + j]) * u[U.basis + j + i], 0)
  const depth = dot(8),
    tall = u[U.basis + 3] * depth
  return { x: dot(0) / (tall * u[U.basis + 7]), y: dot(4) / tall, depth }
}
