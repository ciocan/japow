// Look after the leaderboard: list it with the marks the server left, and take entries off or put them back.
//
//   bun run board                 the lists on japow.run, for today and for all time
//   bun run board hide <id>       take an entry off both lists
//   bun run board show <id>       put it back

import { TOP } from '../src/engine/board'
import { today } from '../src/engine/records'
import { SEASON } from '../src/server/board'

interface Line {
  id: string
  name: string
  score: number
  device: string
  secs: number
  day: string | null
  marks: string
  hidden: number
}

const id = process.env.D1_DATABASE_ID
if (!id) throw new Error('Set D1_DATABASE_ID in .env')

async function ask(sql: string) {
  const cf = Bun.spawn(['npx', 'cf', 'd1', 'query', id, '--quiet', '--sql', sql], { stderr: 'inherit' }),
    said = await new Response(cf.stdout).text()
  if (await cf.exited) throw new Error(said || 'cf failed')
  const [first] = JSON.parse(said.slice(said.indexOf('['))) as { results?: Line[]; meta?: { changes?: number } }[]
  return first
}

const [what, run] = Bun.argv.slice(2)
if (what === 'hide' || what === 'show') {
  if (!/^[0-9a-f]{24}$/.test(run ?? '')) throw new Error('give the id of an entry')
  const { meta } = await ask(`UPDATE runs SET hidden = ${what === 'hide' ? 1 : 0} WHERE id = '${run}'`)
  console.log(meta?.changes ? `${run}: ${what === 'hide' ? 'off the board' : 'back on the board'}` : `no run ${run}`)
} else {
  for (const [title, only] of [
    [`Today, ${today()}`, `AND day = '${today()}'`],
    ['All time', ''],
  ]) {
    // Hidden ones are listed too, so that they can be put back.
    // oxlint-disable-next-line no-await-in-loop
    const { results = [] } = await ask(
      `SELECT id, name, score, device, secs, day, marks, hidden FROM runs
       WHERE season = ${SEASON} AND name IS NOT NULL ${only} ORDER BY hidden, score DESC, at LIMIT ${TOP * 2}`,
    )
    console.log(`\n${title}`)
    for (const [i, e] of results.entries())
      console.log(
        `${e.hidden ? 'hidden' : String(i + 1).padStart(6)}  ${e.name.padEnd(12)} ${String(e.score).padStart(8)}  ${e.device.padEnd(7)} ${e.secs.toFixed(0).padStart(4)} s  ${e.day ?? 'any mountain'}  ${e.id}  ${e.marks}`,
      )
    if (!results.length) console.log('  nobody yet')
  }
}
