// Plays riders on a resort for testing, from poses of a real ride: bun tools/riders.ts [--resort rusutsu] [--riders 36]
// [--x -520 --z 245] [--gap 1.5] [--lift 0] [--spread] [--random] [--seconds 600]
//
// They ride one after the other down from x, z, `gap` seconds apart, and start again at the bottom. With --lift they sit
// on that lift instead, up to four to a chair. --spread puts each at the top of another lift. --random sends random bytes as poses. It only talks to a server on this
// computer: cd live && LIVE_UNLIMITED=127.0.0.1 cargo run --release. Set LIVE_WATCH_PORT too where the real one runs.

import { parseArgs } from 'node:util'
import { U } from '../src/engine/module'
import { pack } from '../src/engine/pose'
import { heightAt } from '../src/engine/resort'
import * as wire from '../src/engine/wire'
import { mountain, turn } from '../tests/hill'

const { values: o } = parseArgs({
  options: {
    resort: { type: 'string', default: 'rusutsu' },
    riders: { type: 'string', default: '36' },
    x: { type: 'string' },
    z: { type: 'string' },
    gap: { type: 'string', default: '1.5' },
    lift: { type: 'string' },
    random: { type: 'boolean', default: false },
    spread: { type: 'boolean', default: false },
    seconds: { type: 'string', default: '600' },
    port: { type: 'string', default: '9410' },
  },
})
const { ride, resort, put, go } = await mountain(o.resort),
  LONG = 60 // seconds of the ride

/** The way straight down at a place. */
const down = (x: number, z: number) =>
  Math.atan2(
    heightAt(resort, x - 4, z) - heightAt(resort, x + 4, z),
    heightAt(resort, x, z + 4) - heightAt(resort, x, z - 4),
  )

const poses: Omit<wire.Pose, 'time'>[] = [],
  from = { x: Number(o.x ?? resort.start.x), z: Number(o.z ?? resort.start.z) }
put(from.x, from.z, o.x ? down(from.x, from.z) : resort.start.dir)
let frame = 0
go(
  LONG,
  (h, t) => {
    // Turns to both sides of the way down, and a jump now and then.
    const off = turn(down(h.x, h.z) + Math.sin(t * 1.5) * 0.9 - h.dir)
    return [Math.max(-1, Math.min(1, off * 1.6)), h.speed > 17]
  },
  (h) => {
    if (frame++ % 6) return
    const at = [0, 1, 2].map((i) => ride.uni[U.org + i] + ride.uni[U.rider + 195 + i * 4])
    poses.push({
      flags: (h.air > 0 ? wire.FLYING : 0) | (h.tumble > 0 ? wire.FALLING : 0),
      at,
      pose: pack(ride.uni, U.rider),
    })
  },
)
const [endX, , endZ] = Array.from(poses.at(-1)!.at, (v) => Math.round(v))
console.log(`${poses.length} poses from ${from.x}, ${from.z} to ${endX}, ${endZ}`)

const NAMES = ['Aki', 'Yuki', 'Mika', 'Radu', 'Ömer', '雪山', 'Longest Name', ''],
  every = o.lift === undefined ? 0 : resort.lifts[Number(o.lift)].every * 1000
let there = 0

/** Random bytes. Most of those put the hips metres from the board, where the page draws nobody, so half keep their hips. */
function nonsense(pose: Uint8Array, hips: boolean) {
  const b = crypto.getRandomValues(new Uint8Array(80))
  if (hips) b.set(pose.subarray(0, 6))
  return b
}

function rider(i: number) {
  const s = new WebSocket(`ws://127.0.0.1:${o.port}/ws/${o.resort}`, {
    headers: { origin: 'http://localhost:4173' },
  } as unknown as string[])
  s.binaryType = 'arraybuffer'
  s.addEventListener('close', ({ code }) => {
    there--
    console.log(`rider ${i} is gone, ${code}`)
  })
  s.addEventListener('open', () => {
    there++
    s.send(wire.hello(i % 16, NAMES[i % NAMES.length]))
    if (every) {
      // Each chair takes up to four, and there are some that have just left.
      const lift = Number(o.lift),
        chair = Math.floor((Date.now() - 4000) / every) - Math.floor(i / 4),
        said = wire.chair(lift, wire.low(chair * every), resort.lifts[lift].line)
      s.send(said)
      setInterval(() => s.send(said), 1000)
      return
    }
    // At the top of a lift, a few metres from the last one.
    const { line } = resort.lifts[i % resort.lifts.length],
      top = [line.at(-3)! + (i % 7) * 3, line.at(-1)! + (i % 5) * 3],
      still = [top[0], heightAt(resort, top[0], top[1]), top[1]]
    let last = -1
    const at = () => Math.floor(Date.now() / 100 + (i * Number(o.gap) * 1000) / 100)
    setInterval(() => {
      const n = at(),
        two = [n - 1, n].map((k): wire.Pose => {
          const j = k % poses.length,
            p = poses[j]
          return {
            at: o.spread ? still : p.at,
            time: wire.low(Date.now() - (n - k) * 100),
            flags: p.flags | (last < 0 || j === 0 ? wire.MOVED : 0),
            pose: o.random ? nonsense(p.pose, i % 2 === 0) : p.pose,
          }
        })
      last = n
      s.send(wire.move(two))
    }, 200)
  })
}
for (let i = 0; i < Number(o.riders); i++) rider(i)
setTimeout(() => {
  console.log(`${there} riders are there`)
}, 2000)
setTimeout(() => process.exit(0), Number(o.seconds) * 1000)
