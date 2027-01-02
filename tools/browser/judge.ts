// Ask the local judge about every synthetic run kept during rehearsal.
// A score that misses the top ten is stored without a second ride.
import { load, MOVE } from '../../src/engine/module'
import { RANKED } from '../../src/engine/mode'
import { foxJudge } from '../../src/server/fox'
import { unpack } from '../../src/engine/recording'

type Attempt = {
  foxDay?: string | null
  packed: string
  shown: number
  seconds: number
  seed: number
  score: number | null
  metres: number | null
  how: number | null
}
const runs: Attempt[] = JSON.parse(await Bun.stdin.text())
const judge = await load(await Bun.file('src/server/judge.wasm').arrayBuffer())
const checkFox=foxJudge(judge, (path)=>Promise.resolve(new Response(Bun.file('public'+path))))
let accepted = 0,
  corrected = 0,
  outside = 0,
  frames = 0
for (const run of runs) {
  const moves = await unpack(judge, new Uint8Array(Buffer.from(run.packed, 'base64')))
  const time = judge.measure(moves)
  if (time.secs !== run.seconds) throw Error('Recording length changed')
  const result = run.foxDay ? await checkFox(run.foxDay,moves) : judge.replay(run.seed, RANKED, moves)
  if (!result.ended || result.frames * MOVE !== moves.length) throw Error('Missing finish')
  frames += result.frames
  const score = Math.floor(result.score)
  if (run.score === null) {
    if (score !== run.shown || run.metres !== null || run.how !== null) throw Error('Bad unplaced run')
    outside++
    continue
  }
  if (score !== run.score || result.how !== run.how || Math.floor(result.metres) !== run.metres)
    throw Error('Result changed')
  if (run.shown === score) accepted++
  else if (run.shown === score + 500000) corrected++
  else throw Error('Unexpected score')
}
console.log(JSON.stringify({ accepted, corrected, outside, frames }))
