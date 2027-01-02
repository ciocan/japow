import { archive, type Archive } from './fox-archive'
import { FoxBest, type Records, type Scorecard } from './fox-best'
import { dailyFox, FoxBook, pathId, type Choice, type FoxLine, type Progress } from './fox-book'
import { LINES } from './fox-index'
import { type FoxRun, prepare } from './fox-line'
import { today } from './records'
import type { Resort } from './resort'

export type Entry = {
  choice: Choice
  progress: Progress
  best: number
  ghost?: Choice
}

export type Menu = {
  entries: Entry[]
  index: number
  finished: number
  total: number
}

export type Home = ReturnType<FoxBest['finish']> & {
  birds: number
  accuracy: number
  card: Scorecard
  next: FoxLine
  clean: boolean
  chain: boolean
  first: boolean
}

/** Null on a free ride. Only the start and end of a run change the page. */
export type FoxRide = { line: number; choice: Choice; ghost?: boolean; home?: Home } | null

export async function paths(resort: string) {
  if (resort === 'rusutsu') return (await import('./fox-rusutsu')).runs
  if (resort === 'hirafu') return (await import('./fox-hirafu')).runs
  throw Error('There is no fox run here')
}

/** Open while the resort loads. Closing a tab during either download must also release the ghosts. */
export async function visit(resort: string, signal: AbortSignal, shared?: number) {
  const runs = await paths(resort)
  if (shared !== undefined) return { runs, shared }
  const saved = await archive([...runs.map((r) => r.id), 'daily-' + today()])
  if (signal.aborted) saved?.close()
  else if (saved) signal.addEventListener('abort', saved.close, { once: true })
  return { runs, saved }
}

type Options = {
  runs: FoxRun[]
  shared?: number
  saved?: Archive
  storage?: Records
  random?: () => number
  lines?: FoxLine[]
}

function slot({ line, path, day }: Choice) {
  return day ? 'daily-' + day : pathId(line, path)
}

// A private group leaves the rider's solo choices, best scores and ghosts alone.
const temporary: Records = { getItem: () => null, setItem() {} }
export function solo(resort: string, map: Resort, { runs, saved, storage, random, shared, lines = LINES }: Options) {
  if (shared !== undefined) {
    storage = temporary
    saved = undefined
  }
  const here = lines.filter((l) => l.resort === resort)
  const book = new FoxBook(lines, storage, random)
  const best = new FoxBest(storage, saved)
  const routes = new Map(runs.map((r) => [r.id, r]))
  const route = ({ line, path }: Choice) => {
    const run = routes.get(pathId(line, path))
    if (!run || line.resort !== resort || run.resort !== resort) throw Error('Missing fox run')
    return run
  }
  let current: Choice | undefined,
    set = 0,
    clean = true,
    chain = false,
    across = false
  let next: FoxLine | undefined

  // The score can outlast the jump layout. Only offer a ghost when we can set up its ride.
  function canReplay(choice: Choice) {
    const jumps = best.rolls(slot(choice), route(choice).revision)
    return jumps !== undefined && (choice.day ? jumps === set : !!route(choice).rolls[jumps])
  }

  function leader(line: FoxLine) {
    let high = 0,
      ghost: Choice | undefined
    for (let path = 0; path < line.paths; path++) {
      const choice = { line, path }
      const info = best.info(slot(choice))
      if (info.score > high) {
        high = info.score
        ghost = info.ghost && canReplay(choice) ? choice : undefined
      }
    }
    return { best: high, ghost }
  }

  function menu(prefer?: string): Menu {
    const featured = prefer ?? next?.id ?? book.choose(resort).id
    const entries = here.map((line) => ({ choice: book.pick(line), progress: book.progress(line), ...leader(line) }))
    return {
      entries,
      index: Math.max(
        0,
        entries.findIndex((e) => e.choice.line.id === featured),
      ),
      finished: lines.filter((l) => book.progress(l).done).length,
      total: lines.length,
    }
  }

  function arrival(search: string, hash: string) {
    const from = new URLSearchParams(search).get('fox')
    across = from === 'any'
    if (from === 'daily') return dailyFox(lines, today())
    if (from !== 'go' && !across) return undefined
    const name = new URLSearchParams(hash.slice(1)).get('line')
    return book.pick(here.find((l) => l.id === name) ?? book.choose(resort))
  }

  function start(same = false, replay = false, choice?: Choice) {
    const again = same ? current : undefined
    if (current && choice) across = false // A rider who picks a line has chosen this resort.
    current = again ?? choice ?? book.pick(next ?? book.choose(resort))
    const run = route(current)
    const savedSet = best.begin(slot(current), replay || (same && best.ghost.on), run.revision)
    // Retry keeps the jumps. With a ghost they are the five jumps on the recorded ride.
    const recorded = replay && !current.day && savedSet !== undefined && run.rolls[savedSet] ? savedSet : undefined
    // The low bits choose the turns. Use different bits for the five rolls.
    if (shared !== undefined) set = (shared >>> 8) % run.rolls.length
    else if (!again) set = book.start(current, run.rolls.length, recorded)
    else if (recorded !== undefined) set = recorded
    // A fresh draw can move the jumps on the same path. Save that ghost for the finish.
    if (best.ghost.ready && set !== savedSet) best.ghost.load(null)
    clean = true
    chain = false
    next = undefined
    return prepare(run, map, run.rolls[set])
  }

  function status() {
    if (!current) return null
    return {
      line: runs.indexOf(route(current)) + 1,
      choice: current,
      ghost: best.ghost.ready ? best.ghost.on : undefined,
    }
  }

  function finish(score: number, birds: number, accuracy: number, card: Scorecard): FoxRide {
    if (!current) return null
    const { line } = current
    const first = !book.progress(line).done
    book.finish(line, accuracy, clean, chain)
    // Compare sections on the same path. The number beside the name is the best across the line.
    const high = current.day ? 0 : leader(line).best
    const saved = best.finish(score, { ...card, revision: route(current).revision })
    if (best.ghost.ready && !canReplay(current)) best.ghost.load(null)
    next = book.choose(across ? undefined : resort)
    const home = {
      ...saved,
      best: Math.max(high, saved.best),
      record: saved.record && score > high,
      card,
      accuracy,
      birds,
      first,
      clean,
      chain,
      next,
    }
    return { ...status()!, home }
  }

  return {
    map,
    start,
    status,
    finish,
    best,
    menu,
    route,
    arrival,
    fell() {
      clean = false
    },
    linked() {
      chain = true
    },
    get current() {
      return current
    },
    get next() {
      return next
    },
    get jumps() {
      return current ? route(current).rolls[set] : undefined
    },
    get rolls() {
      return set
    },
    get number() {
      return status()?.line ?? 0
    },
  }
}
