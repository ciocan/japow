import type { Readout } from './module'
import { Ghost, FoxRecording, decodeRide, encodeRide } from './fox-ghost'

export type Scorecard = { points: number[]; sections: number[]; rolls?: number; centre?: number; lost?: number }
type Best = { score: number; frames: Uint8Array<ArrayBuffer> | null; card?: Scorecard }
const KEY = 'japow-fox-ride-v1-'

function addsUp(row: unknown, total: number, losses: number): row is number[] {
  if (!Array.isArray(row) || row.length !== 4) return false
  let sum = 0
  for (const n of row) {
    if (!Number.isSafeInteger(n)) return false
    // Only a section can go below zero. The running total never can.
    if (n < 0) losses += n
    sum += n
    if (losses < 0 || sum < 0 || !Number.isSafeInteger(sum)) return false
  }
  return sum === total
}

function valid(card: unknown, score: number): card is Scorecard {
  if (!card || typeof card !== 'object' || !('points' in card) || !('sections' in card)) return false
  const lost = 'lost' in card ? card.lost : 0
  if (typeof lost !== 'number' || !Number.isSafeInteger(lost) || lost < 0 || !Number.isSafeInteger(score + lost))
    return false
  return (
    addsUp(card.points, score + lost, 0) &&
    addsUp(card.sections, score, lost) &&
    (!('centre' in card) ||
      (typeof card.centre === 'number' &&
        Number.isSafeInteger(card.centre) &&
        card.centre >= 0 &&
        card.centre <= card.points[1]))
  )
}

/** One best per line. A score from before ghosts can stand on its own. */
export class FoxBest {
  readonly ghost = new Ghost()
  private recording = new FoxRecording()
  private cache = new Map<string, Best>()
  private id = ''
  constructor(private storage?: Records) {}

  private read(id: string, score: number) {
    const kept = this.cache.get(id)
    if (kept && kept.score >= score) return kept
    if (!score) return undefined
    try {
      const row: unknown = JSON.parse((this.storage ?? localStorage).getItem(KEY + id) ?? 'null')
      if (row && typeof row === 'object' && 'score' in row && row.score === score) {
        const frames = 'frames' in row ? decodeRide(row.frames) : null
        const card = 'card' in row && valid(row.card, score) ? row.card : undefined
        if (frames || card) return { score, frames, card }
      }
    } catch {
      // The score still counts if the picture cannot be read.
    }
    return undefined
  }

  begin(id: string, on: boolean) {
    const { best } = keepBest(id, 0, this.storage)
    const saved = this.read(id, best)
    if (saved) this.cache.set(id, saved)
    else this.cache.delete(id)
    this.id = id
    this.recording.reset()
    this.ghost.load(saved?.frames ?? null, on)
    const rolls = saved?.card?.rolls
    return Number.isInteger(rolls) ? rolls : undefined
  }

  step(h: Readout, uni: Float32Array) {
    if (!this.id) return
    this.recording.sample(h, uni)
    this.ghost.frame(h, uni)
  }

  leave() {
    this.id = ''
    this.ghost.load(null)
  }

  finish(score: number, card?: Scorecard) {
    const { id } = this
    const result = compare(id, score, this.storage, this.cache.get(id)?.score)
    // Keep the previous card for the finish, even if this ride replaces it.
    const old = this.read(id, result.previous)
    let winner = old
    if (result.record || (!winner && score === result.best && score > 0)) {
      const frames = this.recording.finish()
      winner = { score, frames, card }
      this.cache.set(id, winner)
      try {
        const row = { score, card, frames: frames && encodeRide(frames) }
        ;(this.storage ?? localStorage).setItem(KEY + id, JSON.stringify(row))
      } catch {
        // A full or private browser can still play the best on this page.
      }
    }
    this.id = ''
    this.ghost.load(winner?.frames ?? null)
    return { ...result, prior: old?.card }
  }
}

// The earlier key holds a bird count. It cannot be compared to points.
const KEPT = 'japow-fox-score'
export type Records = Pick<Storage, 'getItem' | 'setItem'>

/** The number at the finish belongs to this run alone. It never goes to the leaderboard. */
export function keepBest(id: string, score: number, storage?: Records) {
  const { best, record } = compare(id, score, storage)
  return { score, best, record }
}

function compare(id: string, score: number, storage?: Records, earlier = 0) {
  const saved = new Map<string, number>()
  try {
    const read: unknown = JSON.parse((storage ?? localStorage).getItem(KEPT) ?? '{}')
    if (read && typeof read === 'object' && !Array.isArray(read)) {
      for (const [run, count] of Object.entries(read))
        if (typeof count === 'number' && Number.isSafeInteger(count) && count > 0) saved.set(run, count)
    }
  } catch {
    // A private window may refuse even to read.
  }
  const last = Math.max(earlier, saved.get(id) ?? 0)
  if (score > last) {
    saved.set(id, score)
    try {
      ;(storage ?? localStorage).setItem(KEPT, JSON.stringify(Object.fromEntries(saved)))
    } catch {
      // The rider still gets this score.
    }
  }
  return { score, best: Math.max(last, score), record: score > last, previous: last }
}
