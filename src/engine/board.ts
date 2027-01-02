// The leaderboard as the page and the server both see it.

/** Raise this when changes to the ride or points make old scores unfair. Personal bests start over too. */
export const SEASON = 2
export const TOP = 10
export const BOARD_TABS = ['tab-today', 'tab-ever', 'tab-past', 'tab-fox'] as const
export type Device = 'mobile' | 'desktop'

export interface Score {
  name: string
  score: number
  device: Device
}
export interface Entry extends Score {
  id: string
}
/** The daily mountain of one date, and every mountain this season. Best first. */
export interface Boards {
  /** The Daily fox run has its own ten places and no season standings. */
  fox?: boolean
  day: string
  today: Entry[]
  ever: Entry[]
}
/** Where a run stands on each list, or null where it does not. */
export interface Place {
  today: number | null
  ever: number | null
}
export const NOWHERE: Place = { today: null, ever: null }

/** Where `score` would go. Whoever got there first keeps the higher place. */
export function placeOn(list: Pick<Entry, 'score'>[], score: number) {
  if (score <= 0) return null
  const beaten = list.findIndex((e) => score > e.score),
    place = (beaten < 0 ? list.length : beaten) + 1
  return place > TOP ? null : place
}

/** Where a run stands, as far as these lists know. */
export function placeIn(boards: Boards | null, score: number, day: string | null): Place {
  if (!boards) return NOWHERE
  return {
    today: day === boards.day ? placeOn(boards.today, score) : null,
    ever: boards.fox ? null : placeOn(boards.ever, score),
  }
}

export const placed = (p: Place) => p.today !== null || p.ever !== null

export function ordinal(n: number) {
  const last = n % 100 > 10 && n % 100 < 14 ? 0 : n % 10
  return `${n}${['th', 'st', 'nd', 'rd'][last] ?? 'th'}`
}

/** "3rd today, 9th in Season 2" */
export function standing({ today, ever }: Place) {
  const parts = [today && `${ordinal(today)} today`, ever && `${ordinal(ever)} in Season ${SEASON}`]
  return parts.filter(Boolean).join(', ')
}

/** What the server says about a finished run. */
export type Finished =
  | { place: Place; why?: undefined }
  /** `old`: ridden on a version the server no longer has. `bad`: the run did not check out. `busy`: too many at once.
   *  `pass`: Turnstile did not take the browser for a real one, or that was too long ago. */
  | { place?: undefined; why: 'old' | 'bad' | 'busy' | 'pass' }

export type Signed = { ok: true } | { ok: false; why: 'name' | 'late' | 'bad' | 'busy' }
