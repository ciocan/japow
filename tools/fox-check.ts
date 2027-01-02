// Ride each line with the trees, thumb controls and input precision of the browser.
// This is a longer check for a change to the survey, routes or physics. Run it on its own.
import { mountain, rusutsu, turn, type Mountain } from '../tests/hill'
import { BACK, E, FRONT, GRAB, JUMP, SPIN_LEFT, SPIN_RIGHT } from '../src/engine/module'
import { place, prepare, type FoxRun, type Jumps } from '../src/engine/fox-line'
import { Scenery } from '../src/engine/scenery'
import { runs as west } from '../src/engine/fox-rusutsu'
import { runs as east } from '../src/engine/fox-hirafu'

const dt = 1 / 60
type Aim = 'fox' | 'prints' | 'thumb' | 'one' | 'pair' | 'jumps'
const limit = (x: number) => Math.min(1, Math.max(-1, x))

async function rider({ ride: game, resort, made }: Mountain) {
  if (!made) throw Error('Bake the map before checking it')
  const { instance } = await WebAssembly.instantiate(
    await Bun.file(new URL('../src/engine/resort.wasm', import.meta.url)).arrayBuffer(),
  )
  const scene = new Scenery(instance, resort)
  const { e } = game,
    record = game.reserve(e.jp_record_size()),
    controls = game.reserve(e.jp_controls_size()),
    thumb = game.reserve(e.jp_thumb_size()),
    reach = e.jp_reach(390)
  function step(steer = 0, hold = 0, flags = 0) {
    game.fillHill()
    const trees = scene.nearby(game.boardX, game.boardZ)
    if (trees) game.plantHill(trees)
    e.jp_capture(record, dt, steer, hold, flags)
    game.observe(e.jp_record_dt(record), e.jp_record_steer(record), hold, flags, 390 / 844, 'none')
  }

  return function follow(run: FoxRun, aim: Aim, speed: number, jumps: Jumps = run.rolls[0]) {
    const { start, line, finish, birds } = prepare(run, resort)
    const targets = run.spots.map(([s, u]) => [s, ...place(line, s, aim === 'pair' ? u : 0)])
    scene.reset()
    e.jp_record_reset(record)
    e.jp_setup_controls(controls, 1)
    game.startHill(start.x, start.z, start.dir)
    if (game.foxRun(line, birds, finish, jumps, run.splits) !== birds.length / 3) throw Error(run.id)
    for (let i = 0; i < 6; i++) step()
    let brake = false,
      moves = 90,
      off = 0,
      speedAtEnd = 100,
      collected = 0,
      speedSum = 0,
      frames = 0,
      bends = 0,
      linked = 0,
      turnAt = 0,
      jumped = 0
    let down = false,
      press = -100,
      last = -100,
      release = 0,
      dx = 0,
      dy = 0,
      flags = 0
    const cues = new Set<number>(),
      landed = new Set<number>()
    const reached = targets.map(() => 0)
    const history: number[][] = [],
      faults = new Set<string>()
    const length = game.way.long
    if (aim === 'thumb') e.jp_down(controls, thumb, 0, 0, 90, 600, 0)
    for (let i = 0; i < (100 + length / 5) * 60; i++) {
      const way = game.way,
        h = game.hud,
        s = way.along,
        ms = (i * 1000) / 60,
        air = Number(h.air > 0)
      if (!way.on || way.home || h.chair >= 0) break
      if (!turnAt && h.speed > 8.34) turnAt = i * dt
      // Carry speed across each traverse whether the rider watches the fox or the prints.
      if ((aim === 'fox' || aim === 'prints') && speed === 30 && h.clock > 6 && h.speed < 30 / 3.6)
        faults.add('below 30 km/h after the first six seconds')
      if (aim === 'prints' && s >= 60 && s <= length - 30) {
        speedSum += h.speed
        frames++
      }
      if (s > length - 60) speedAtEnd = Math.min(h.speed, speedAtEnd)
      const [x, z] = place(line, s, 0)
      off = Math.max(off, Math.hypot(x - h.x, z - h.z))
      let [a, b] = aim === 'jumps' || aim === 'prints' ? place(line, s + 6 + 0.35 * h.speed, 0) : [way.fox.x, way.fox.z]
      if (aim === 'one' || aim === 'pair')
        for (const [at, u, v] of targets) {
          if (s < at - 45 || s >= at + 6) continue
          if ((u - h.x) * Math.sin(h.dir) + (h.z - v) * Math.cos(h.dir) < 1.9) continue
          a = u
          b = v
          break
        }
      const angle = turn(Math.atan2(a - h.x, h.z - b) - h.dir)
      const slow = (error: number, v: number) =>
        v > (brake ? speed - 1.3 : speed) && Math.abs(error) < (brake ? 0.14 : 0.08)
      let steer = limit(angle * 2.2),
        hold = 0,
        keys = 0
      if (aim === 'thumb') {
        // A rider reacts a quarter of a second late, then moves seven frames at a time.
        history.push([angle, h.speed])
        if (i % 7 === 0) {
          const [error, v] = history[Math.max(0, i - 15)]
          steer = limit(error * 2.2)
          moves = 90 + reach * (0.06 * Math.sign(steer) + 0.94 * steer)
          brake = slow(error, v)
        }
        e.jp_drag(controls, thumb, 0, air, moves, brake ? 688 : 600, ms, reach)
        const bits = e.jp_input(controls, thumb, dt, 1, 0, air, reach)
        steer = e.jp_steer(controls)
        hold = bits & 3
        keys = bits >>> 2
      } else if (aim === 'jumps') {
        const lip = jumps[jumped] ?? Infinity,
          near = s >= lip - 5.5 || s - last < 3.6
        if (s >= lip) {
          press = i
          down = true
          release = Infinity
          dx = jumped % 2 === 0 ? -56 : 52
          dy = jumped < 2 ? -54 : jumped < 4 ? 50 : 0
          e.jp_down(controls, thumb, 1, 0, 290, 400, ms)
          game.foxFlick(controls)
          last = lip
          flags = 0
          jumped++
        }
        const age = i - press
        if (down && age > 0 && age <= 6)
          e.jp_drag(
            controls,
            thumb,
            1,
            air,
            290 + (dx * age) / 6 + Math.sin(age),
            400 + (dy * age) / 6 + 1.5 * Math.cos(age),
            ms,
            50,
          )
        if (down && (i >= release || age > 65)) {
          down = false
          e.jp_right_up(controls, 290 + dx, 400 + dy, ms, air, 0)
        }
        const bits = e.jp_input(controls, thumb, dt, 0, +down, air, 50)
        brake = s < lip - 9 && s - last > 20 && !near && !air && slow(angle, h.speed)
        if (near) steer = 0
        hold = brake ? 2 : bits & 3
        keys = brake ? GRAB : bits >>> 2
        if (down) flags |= bits >>> 2
      } else {
        brake = slow(angle, h.speed)
        if (brake) {
          hold = 2
          keys = GRAB
        }
      }
      step(steer, hold, keys)
      for (const [code, turns, extra, points] of game.events) {
        if (aim === 'prints' && code === E.carve && points > 0) {
          const count = game.way.bends
          if (count > 0) bends++
          linked = Math.max(linked, count)
        }
        if (code === E.bird && extra === 0) {
          const index = targets.findIndex(([at]) => Math.abs(at - s) < 7)
          if (index >= 0) reached[index]++
          collected++
        }
        if (code === E.crash || code === E.brush)
          faults.add((code === E.crash ? 'fall' : 'brush') + ' at ' + Math.round(s))
        if (aim !== 'jumps') continue
        if (code === E.foxGrab) {
          cues.add(jumped)
          release = i + 16
        }
        // A bank can also spin the board between two rolls. Count only a landing
        // after the grab cue on this roll. Every swipe has to land on its own.
        if (code === E.trick && cues.has(jumped) && !landed.has(jumped)) {
          const expected = JUMP | (dx < 0 ? SPIN_LEFT : SPIN_RIGHT) | (dy ? (dy < 0 ? BACK : FRONT) : 0)
          if (flags !== expected) faults.add('wrong trick')
          if (!turns || extra % 10 === 0 || !!dy !== Math.abs(extra) > 5) faults.add('incomplete trick at ' + last)
          landed.add(jumped)
        }
      }
    }
    if (!game.way.home) faults.add('did not finish')
    if (aim === 'fox' && speed === 30 && (!turnAt || turnAt > 5.3 || speedAtEnd < 8.33))
      faults.add(
        'slow start or finish, 30 km/h in ' +
          turnAt.toFixed(2) +
          ' s, last 60 m above ' +
          (speedAtEnd * 3.6).toFixed(2) +
          ' km/h',
      )
    if (aim === 'prints') {
      const kmh = (3.6 * speedSum) / Math.max(1, frames)
      if (kmh < 45) faults.add('only ' + kmh.toFixed(1) + ' km/h between the start and finish')
      if (bends < 4 || linked < 2) faults.add(bends + ' bends paid, longest link ' + linked)
    }
    if (aim === 'jumps' && (cues.size !== 5 || landed.size !== 5))
      faults.add('landed ' + landed.size + ' with ' + cues.size + ' cues')
    if ((aim === 'pair' || aim === 'one') && reached.some((n) => n < (aim === 'pair' ? 2 : 1)))
      faults.add('reached ' + collected + ' birds, ' + reached.join('/'))
    return { faults: [...faults], off, turnAt, speedAtEnd, points: game.hud.score, carves: game.foxScore().carves }
  }
}

let checked = 0,
  rides = 0,
  failures = 0,
  sets = 0
async function checkMap(resort: string, runs: FoxRun[]) {
  const selected = runs.filter((r) => Bun.argv.length <= 2 || Bun.argv.slice(2).includes(r.id))
  if (!selected.length) return
  const follow = await rider(resort === 'rusutsu' ? rusutsu : await mountain(resort))
  for (const run of selected) {
    function check(aim: Aim, speed: number, jumps?: Jumps) {
      rides++
      const result = follow(run, aim, speed, jumps)
      if (result.faults.length) {
        failures++
        console.error(run.id, aim, speed, jumps ?? '', result.faults.join(', '))
      }
      return result
    }
    // A rider looking just ahead of the board follows the same turns on every draw.
    const prints = check('prints', 30)
    let points = 0,
      carves = 0
    // The fox lands farther down a bend than it would have run. Test
    // steering and bird placement against each flight, even if the rider stays down.
    for (const jumps of run.rolls) {
      const chase = check('fox', 30, jumps)
      points += chase.points
      carves += chase.carves
      check('thumb', 30, jumps)
      check('fox', 12.5, jumps)
      check('thumb', 12.5, jumps)
      check('one', 12.5, jumps)
      check('pair', 12.5, jumps)
      check('jumps', 10.5, jumps)
      check('jumps', 16, jumps)
      sets++
    }
    // Cutting the bends can pick up different birds on each draw. Compare the whole line.
    const draws = run.rolls.length
    if (prints.points * draws <= points || prints.carves * draws <= carves) {
      failures++
      console.error(
        run.id,
        'prints vs chasing the fox',
        prints.points,
        points / draws,
        'in carves',
        prints.carves,
        carves / draws,
      )
    }
    checked++
  }
  console.log(resort, selected.length, 'paths')
}
await checkMap('rusutsu', west)
await checkMap('hirafu', east)
if (!checked) throw Error('No matching path')
console.log(checked, 'paths,', sets, 'sets of five jumps,', rides, 'rides,', failures, 'failed')
if (failures) process.exitCode = 1
