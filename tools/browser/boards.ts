// A controlled crossing on each side of the piste. A straight exit can hit
// a tree. Keep the end of each recording as well as the matched intervals.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import {
  RIGHT_FOOT,
  FORWARD_STANCE,
  POWDER_NOSE,
  TAPERED_TAIL,
  SET_BACK,
  DIRECTIONAL_FLEX,
} from '../../src/engine/module'
import { cross, game } from '../../tests/shoulder'
import { quantile } from '../../tests/ride'
const folder = Bun.argv[2] ?? 'tools/shots/boards'
mkdirSync(folder, { recursive: true })

const trials = [
  { name: 'nose', from: 0, to: POWDER_NOSE },
  { name: 'tail', from: POWDER_NOSE, to: POWDER_NOSE + TAPERED_TAIL },
  { name: 'setback', from: POWDER_NOSE + TAPERED_TAIL, to: POWDER_NOSE + TAPERED_TAIL + SET_BACK },
  {
    name: 'flex',
    from: POWDER_NOSE + TAPERED_TAIL + SET_BACK,
    to: POWDER_NOSE + TAPERED_TAIL + SET_BACK + DIRECTIONAL_FLEX,
  },
]
const only = Bun.argv[3]
if (only)
  assert(
    trials.some((t) => t.name === only),
    'unknown equipment',
  )
type Frame = ReturnType<typeof cross>[number]
for (const { name, from, to } of trials) {
  if (only && only !== name) continue
  const rows = []
  for (const hz of [30, 60, 90, 120, 144, 240])
    for (const seed of [1, 2, 7, 9, 13, 35, 43, 59]) {
      const feet = (hz === 60 || hz === 120 || hz === 240 ? RIGHT_FOOT : 0) + (seed % 3 === 1 ? FORWARD_STANCE : 0)
      for (const back of [false, true])
        for (const flat of [false, true]) {
          const end = flat ? (hz === 30 ? 455 : 476) : Infinity
          const a = cross(feet + from, back, seed, hz, end)
          const was = game.hud.how
          const b = cross(feet + to, back, seed, hz, end)
          const now = game.hud.how
          const soft = (f: Frame) => f.i > 5 * hz && f.firm < 0.45 && f.normal > 0 && !f.air
          const common = a.filter((p) => soft(p) && b[p.i] && soft(b[p.i]))
          const sample = common.filter((f) => !flat || Math.abs(f.roll) < 0.2)
          const drift = Math.max(...b.slice(1).map((f) => Math.abs(f.energy - b[f.i - 1].energy)))
          assert(drift < 0.02, 'Work at ' + name + ' ' + seed + ' ' + hz)
          const difference = (key: keyof Frame) =>
            sample.length ? quantile(sample.map((f) => b[f.i][key] - f[key])) : null
          if ((name === 'nose' && back) || (name === 'tail' && !back)) {
            for (const f of common)
              for (const key of ['depth', 'speed', 'x', 'normal', 'balance'] as const) assert.equal(f[key], b[f.i][key])
          }
          rows.push({
            seed,
            hz,
            feet,
            back,
            flat,
            matched: common.length,
            ticks: sample.length,
            before: a.length,
            after: b.length,
            was,
            now,
            drift,
            depth: difference('depth'),
            nose: difference('noseGap'),
            tail: difference('tailGap'),
            speed: difference('speed'),
            balance: difference('balance'),
            tipBend: difference('tipBend'),
            tailBend: difference('tailBend'),
          })
        }
    }
  writeFileSync(
    folder + '/' + name + '.csv',
    [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).join(','))].join('\n') + '\n',
  )
  console.log(
    name,
    rows.length,
    'comparisons',
    rows.reduce((s, r) => s + r.after, 0),
    'frames',
    rows.reduce((s, r) => s + r.matched, 0),
    'in powder',
    rows.filter((r) => r.was !== r.now).length,
    'changed outcomes',
    Math.max(...rows.map((r) => r.drift)),
    'J/kg',
  )
  for (const back of [false, true])
    for (const flat of [false, true]) {
      const sample = rows.filter((r) => r.back === back && r.flat === flat && r.ticks >= r.hz * 0.12)
      const median = (k: 'nose' | 'tail' | 'depth' | 'balance' | 'speed' | 'tipBend' | 'tailBend') =>
        quantile(sample.map((r) => r[k]!))
      console.log(
        back ? 'switch' : 'forward',
        flat ? 'glide' : 'carve',
        sample.length,
        JSON.stringify({
          depth: median('depth'),
          nose: median('nose'),
          tail: median('tail'),
          balance: median('balance'),
          speed: median('speed'),
          tipBend: median('tipBend'),
          tailBend: median('tailBend'),
        }),
      )
      assert(sample.length > 30)
      if (name === 'flex') {
        assert(median('tipBend') > 0.001 && median('tailBend') < -0.0004)
        assert(median('nose') > 0 && median('tail') < 0)
      }
      if (name === 'setback') {
        assert(Math.abs(median('balance') + 0.018) < 0.0001)
        assert(median('nose') > 0.003 && median('tail') < -0.003)
      }
      if (name === 'tail') {
        assert(median('tail') < (flat ? -0.005 : -0.002))
        if (back) assert(median('depth') > 0.0007)
      }
      if (name === 'nose' && !back) {
        assert(median('depth') < (flat ? -0.008 : -0.003))
        assert(median('nose') > (flat ? 0.03 : 0.012))
      }
    }
}
