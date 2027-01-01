// Check the walls and trim against the boots, the board and
// the whole clothed rider, from the queue through the exit.
import assert from 'node:assert/strict'
import { U, RIDER_BONES, RIDER_FLOATS } from '../../src/engine/module'
import { station } from '../../src/engine/station'
import { Shape } from '../../src/engine/shape'
import { travel } from '../../src/engine/lift'
import { Workspace } from '../../src/engine/resort-module'
import { lineup, platform, type LiftMap } from '../../src/engine/resort'
import { liftAxes, mountain, rusutsu } from '../../tests/hill'
import { skin } from './skin'

const work = new Workspace()
const bones = new Float32Array(RIDER_BONES * 12)
type Wall = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
function walls(l: LiftMap, k: number, lifts: LiftMap[]) {
  const s = l.sheds[k]
  if (!['hall','gable','stilts','deck','roof'].includes(s.kind)) return
  // Only the letters need a canvas.
  const m=new Shape()
  m.words=()=>{}
  for(const close of [false,true])station(m,l,k,close,lifts[lifts.indexOf(l)+1],lifts)
  const {v,ix}=m.build(work)
  const { local } = liftAxes(l, k),
    [, along] = local(s.x, s.z)
  const wall: Wall[] = []
  let panels=0
  for (let i = 0; i < ix.length; i += 3) {
    const rows = Array.from(ix.subarray(i, i + 3), (j) => [...local(v[j * 10], v[j * 10 + 2]), v[j * 10 + 1] - s.floor])
    // Use the whole box of the face, including any projecting trim.
    const xs = rows.map((r) => r[0]),
      zs = rows.map((r) => r[1] - along),
      ys = rows.map((r) => r[2])
    const y0 = Math.min(...ys),
      y1 = Math.max(...ys)
    if (y0 > 2.26 || y1 < 0.1) continue
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs),
      z0 = Math.min(...zs),
      z1 = Math.max(...zs)
    if ((x1-x0<.002&&Math.abs(Math.abs(x0)-s.wide/2)<.002)||(z1-z0<.002&&Math.abs(Math.abs(z0)-s.long/2)<.002)) panels++
    wall.push({ x0, x1, y0, y1, z0: z0 + along, z1: z1 + along })
  }
  if(s.kind==='hall'||s.kind==='gable'||s.kind==='stilts')assert(panels>=12, l.name+' incomplete at '+k)
  assert(wall.length >= 8, l.name + ' missing walls at ' + k)
  return { local, floor: s.floor, wall }
}

let trials = 0,
  frames = 0,
  checked = 0,
  low = Infinity,
  closest = ''
for (const { resort, made, ride: g } of [rusutsu, await mountain('hirafu')]) {
  assert(made)
  const model = g.body(2),
    { v, ix } = model
  const positions=new Float64Array(2*v.length/RIDER_FLOATS)
  const indices = travel(model).map(({ first, count }) =>
    Array.from(new Set(ix.slice(first / 2, first / 2 + count))).map((i) => i * RIDER_FLOATS),
  )
  for (const [id, l] of resort.lifts.entries()) {
    if (l.way === 'back') continue
    for (const k of [0, 1]) {
      const s = l.sheds[k]
      // Both directions of Gondola 1 share the gable at East Gondola 2.
      const host =
        s.kind === 'none'
          ? resort.lifts.find((other) => {
              const h = other.sheds[0]
              return h.kind === 'gable' && Math.hypot(s.x - h.x, s.z - h.z) < h.long / 2
            })
          : null
      if (s.kind === 'none') assert(host)
      const room = host ? walls(host, 0, resort.lifts) : walls(l, k, resort.lifts)
      if (!room) continue
      const { local, floor, wall } = room
      const across = l.way === 'both' ? resort.lifts[id + 1] : null
      for (const selected of [l, ...(across ? [across] : [])]) {
        const front = selected === l ? k === 0 : k === 1
        const menu = lineup(
          resort,
          resort.names.find((p) => p.lift && p.text === selected.name)!,
        )
        const p = platform(selected, 0),
          side = Math.sign(selected.gauge)
        const { at } = liftAxes(selected, 0)
        for (const shift of front ? [null, 0, -1, 1] : [null]) {
          const entry = shift !== null
          if(entry&&!p.gate)g.startHill(...at(p.readers[0]+shift*.30,p.rear-2.25,0))
          else if (entry) g.startHill(...at(side * (p.reach + 2.35), p.gate + shift, (-side * Math.PI) / 2 + shift * 0.24))
          else g.startHill(menu.x, menu.z, menu.dir)
          g.setLifts(1000 * (12 / selected.creep - 1.23), true)
          const name = selected.name + (front ? (entry ? ' reader ' + shift : ' map') : ' exit')
          let seated = 0,
            off = 0,
            nearest = Infinity
          const hz = 30
          for (let i = 0; i < hz * 72; i++) {
            if (seated === hz * 3) g.skipLift()
            g.fillHill()
            g.frame(1 / hz, 0, 0, 0, 390 / 844, 300, 1)
            const h = g.hud
            if (h.chair >= 0) {
              seated++
              if (front) break
              continue
            }
            if (!front && !seated) continue
            if (seated && ++off > hz * 22) break
            bones.set(g.uni.subarray(U.rider, U.rider + bones.length))
            const range = indices[g.onBench(bones)]
            const origin = g.uni.subarray(U.org, U.org + 3)
            // Bound the posed rider and board, including a hand or loose
            // boot sticking out. Only test individual points at close range.
            let left=Infinity,right=-Infinity,back=Infinity,ahead=-Infinity
            let n=0
            for(const j of range){
              const [x,z]=local(skin(bones,v,j,0)+origin[0],skin(bones,v,j,8)+origin[2])
              positions[n++]=x
              positions[n++]=z
              left=Math.min(left,x)
              right=Math.max(right,x)
              back=Math.min(back,z)
              ahead=Math.max(ahead,z)
            }
            for(const w of wall){
              const d=Math.max(w.x0-right,left-w.x1,w.z0-ahead,back-w.z1)
              if(d>=nearest)continue
              if(d>.7){
                nearest=d
                continue
              }
              for(let j=0;j<n;j+=2){
                const x=positions[j],z=positions[j+1]
                const edge=Math.max(w.x0-x,x-w.x1,w.z0-z,z-w.z1)
                if(edge>=nearest)continue
                const y=skin(bones,v,range[j/2],4)+origin[1]-floor
                nearest=Math.min(nearest,Math.max(edge,w.y0-y,y-w.y1))
              }
            }
            frames++
            checked+=range.length
          }
          assert(seated > 0 && (front || off>0), name + ' missed the lift')
          assert(Number.isFinite(nearest)&&nearest>.01,name+' reached a wall at '+nearest+' m')
          if (nearest < low) closest = name
          low = Math.min(low, nearest)
          trials++
        }
      }
    }
  }
}
console.log({ trials, frames, checked, closest, mm: Math.floor(low * 1000) })
assert(trials === 65 && frames > 100 && checked > 100000 && Number.isFinite(low) && low > 0.01)
