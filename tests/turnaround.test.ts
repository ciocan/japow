import { expect, test } from 'bun:test'
import { liftAxes, mountain, rusutsu } from './hill'
import { bullwheel, ends, wheels } from '../src/engine/wheel'
import { Workspace } from '../src/engine/resort-module'
import { CABIN } from '../src/engine/resort'
import { DAY_S, HANGER, WHEEL_CM } from '../src/engine/layout.gen'

for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  if (!made) continue
  for (const [id, l] of resort.lifts.entries()) {
    test(l.name + ' runs round the wheel without dropping an empty seat', () => {
      const radius = Math.abs(l.gauge) / 2
      const base = liftAxes(l, 0),
        summit = liftAxes(l, 1)
      // Each direction on a two-way cable has just its own top turn.
      // In one beat a seat passes through every point on the cable.
      const hub = [ends(l, 0), ends(l, 1)]
      const headings = [base, summit].map((axes) => axes.at(0, 0, 0)[2])
      const link = l.way === 'up' ? id : id + (l.way === 'back' ? -1 : 1)
      const previous = g.chairs(id, 0, -1).slice()
      const other = link === id ? previous : g.chairs(link, 0, -1).slice()
      expect(previous.length).toBeGreaterThan(HANGER)
      const hz = 30
      let atTop = 0,
        atBase = 0,
        fastest = 0,
        spin = 0,
        room = Infinity
      for (let i = 1; i <= l.every * hz; i++) {
        const now = g.chairs(id, i / hz, -1)
        if (now.length !== previous.length) throw Error('lost a seat at frame ' + i)
        // A new clock interval can move the last seat to the first slot.
        const wrapped = Math.hypot(now[0] - previous[0], now[2] - previous[2]) > 1
        for (let j = 0; j < now.length; j += HANGER) {
          const x = now[j],
            z = now[j + 2],
            a = now[j + 3]
          const src = j === 0 && wrapped ? other : previous
          const first = wrapped ? (j + src.length - HANGER) % src.length : j
          const speed = Math.hypot(x - src[first], z - src[first + 2]) * hz
          const diff = a - src[first + 3]
          const yaw = Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))) * hz
          fastest = Math.max(fastest, speed)
          spin = Math.max(spin, yaw)
          if (speed < l.creep * 0.69 || speed > l.full * 1.12 + 0.05)
            throw Error('speed ' + speed + ' at ' + i + ' ' + j / HANGER)
          if (Math.abs(Math.sin(a - headings[0])) < 0.003) continue
          const top = Math.hypot(x - l.line[0], z - l.line[2]) > 20
          if (top) atTop++
          else atBase++
          if (now[j + 5] || (l.seat === CABIN && now[j + 6] !== 0)) throw Error('rider or open door on a bend')
          const k = Number(top)
          const [u, b] = (top ? summit : base).local(x, z)
          const delta = a - headings[k]
          const across = Math.abs(u - Math.sign(l.gauge) * radius * Math.cos(delta))
          const along = Math.abs(b - WHEEL_CM / 100 + radius * Math.abs(Math.sin(delta)))
          if (Math.max(across, along) > 0.002) throw Error('off the wheel ' + across + 'm, at ' + b)
          const height = hub[k].centre[1]
          if (Math.abs(height - now[j + 1]) > 0.001) throw Error('off the rail vertically')
          const next = (j + HANGER) % now.length
          if (l.way === 'up' || next > j) room = Math.min(room, Math.hypot(x - now[next], z - now[next + 2]))
        }
        previous.set(now)
        if (other !== previous) other.set(g.chairs(link, i / hz, -1))
      }
      expect(atTop).toBeGreaterThan(30)
      if (l.way === 'up') expect(atBase).toBeGreaterThan(30)
      else expect(atBase).toBe(0)
      expect(fastest).toBeGreaterThan(0.9 * l.full)
      expect(spin * radius).toBeLessThan(1.34 * l.creep)
      expect(room).toBeGreaterThan(3.38)
      const [rim, spinRate, ...points] = wheels(l)
      if (l.way === 'back') expect(rim).toBe(0)
      else {
        expect(radius - rim).toBeGreaterThan(0.03)
        expect(radius - rim).toBeLessThan(0.12)
        expect(Math.abs(spinRate * radius - l.full * Math.sign(l.gauge))).toBeLessThan(0.011)
        const spokes = (spinRate * DAY_S * 12) / (2 * Math.PI)
        expect(Math.abs(spokes - Math.round(spokes))).toBeLessThan(0.0001)
        for (const [k, h] of hub.entries()) {
          const [u, b] = (k ? summit : base).local(points[k * 3], points[k * 3 + 2])
          expect(Math.hypot(u, b - WHEEL_CM / 100)).toBeLessThan(0.002)
          expect(points[k * 3 + 1] - h.centre[1]).toBeCloseTo(l.creep < l.full ? 0.51 : 0, 4)
        }
      }
    })
  }
}

test('the spokes finish inside the rubber lining', () => {
  const wheel = bullwheel().build(new Workspace())
  let rim = 0,
    spoke = 0
  for (let i = 0; i < wheel.v.length; i += 10) {
    const v = wheel.v,
      r = Math.hypot(v[i], v[i + 2])
    if (v[i + 9] === 42) rim = Math.max(r, rim)
    if (v[i + 9] === 43) spoke = Math.max(r, spoke)
  }
  expect(spoke).toBeGreaterThan(0.91)
  expect(spoke).toBeLessThan(rim - 0.04)
  expect(rim).toBeCloseTo(1, 2)
  expect(wheel.v.every(Number.isFinite)).toBe(true)
  expect(wheel.ix.length / 3).toBeLessThan(2600)
})
