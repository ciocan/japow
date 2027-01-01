import { useEffect, useState } from 'react'
import { SEASON, TOP, type Device, type Score } from '../engine/board'
import { dayName, NOTHING, readRecords } from '../engine/records'
import { readArchive } from '../server/functions'

const PICTURES: Record<Device, string> = {
  mobile: 'M8 3.5h8a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM11 17.8h2',
  desktop: 'M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM12 16v3.5M8.5 19.5h7',
}

function Row({ place, entry: e, mine }: { place: number; entry: Score; mine: boolean }) {
  return (
    <li
      data-mine={mine ? '' : undefined}
      className="flex h-[34px] items-center gap-2.5 rounded-xl px-2.5 text-[17px] leading-none data-mine:bg-yuzu data-mine:text-ai short:h-[30px] short:text-[16px] max-[350px]:h-[31px]"
    >
      <span className="w-[22px] shrink-0 text-right font-pop text-[15px] tabular-nums opacity-80">{place}</span>
      <span className="min-w-0 grow truncate py-1 text-left font-black">{e.name}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[17px] shrink-0 opacity-75">
        <path d={PICTURES[e.device]} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="sr-only">on {e.device}</span>
      <span className="shrink-0 font-pop tabular-nums">{e.score.toLocaleString('en')}</span>
    </li>
  )
}

export const WIDTH = 'w-[min(100%,360px)] short:w-[min(100%,680px)]'

/** Past scores have no run ids. Their place is enough to draw each row. */
export function Scores({ list, mine = -1, message }: { list?: Score[]; mine?: number; message: string }) {
  if (!list?.length)
    return <output className="block px-4 pt-[80px] text-center text-[18px] leading-snug short:pt-8">{message}</output>
  return (
    <ol id="best-runs" className="short:grid short:grid-flow-col short:grid-cols-2 short:grid-rows-5 short:gap-x-6">
      {list.map((entry, i) => {
        const place = i + 1
        return <Row key={place} place={place} entry={entry} mine={i === mine} />
      })}
    </ol>
  )
}

const PICK =
  'focus-ring h-11 min-w-0 cursor-pointer rounded-xl bg-white/15 px-2 text-[16px] font-black [&>option]:text-ai'

/** Ask only when the player opens an earlier season. A late answer must not replace a different date. */
export function PastScores({ initial = SEASON - 1 }: { initial?: number }) {
  const [query, setQuery] = useState<{ season: number; day: string | null }>({ season: initial, day: null })
  const { season, day } = query
  const [days, setDays] = useState<string[]>([])
  const [list, setList] = useState<Score[] | null>()
  const [records, setRecords] = useState(() => readRecords(NOTHING, initial))

  useEffect(() => {
    const stop = new AbortController()
    const timer = setTimeout(() => {
      stop.abort()
      setList(null)
    }, 15_000)
    async function load() {
      try {
        const reply = await readArchive({ data: query, signal: stop.signal })
        if (stop.signal.aborted) return
        setList(reply?.scores ?? null)
        if (reply?.days) setDays(reply.days)
      } catch {
        if (!stop.signal.aborted) setList(null)
      } finally {
        clearTimeout(timer)
      }
    }
    void load()
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [query])

  function choose(date: string | null, next = season) {
    setList(undefined)
    setQuery({ season: next, day: date })
    if (next !== season) {
      setRecords(readRecords(NOTHING, next))
      setDays([])
    }
  }
  const best = day === null ? records.best : day === records.day ? records.dayBest : 0
  return (
    <div id="past-scores">
      <div className="mb-2 flex min-h-11 items-center justify-between gap-2 text-[16px] font-black short:mb-1">
        {SEASON > 2 && (
          <select
            className={PICK}
            aria-label="Past season"
            value={season}
            onChange={(e) => choose(null, Number(e.currentTarget.value))}
          >
            {Array.from({ length: SEASON - 1 }, (_, i) => SEASON - 1 - i).map((n) => (
              <option key={n} value={n}>
                Season {n}
              </option>
            ))}
          </select>
        )}
        {days.length ? (
          <select
            id="past-day"
            className={PICK}
            aria-label="Final standings or daily mountain"
            value={day ?? ''}
            onChange={(e) => choose(e.currentTarget.value || null)}
          >
            <option value="">Final top {TOP}</option>
            <optgroup label="Daily mountains">
              {days.map((date) => (
                <option key={date} value={date}>
                  {dayName(date)} {date.slice(0, 4)}
                </option>
              ))}
            </optgroup>
          </select>
        ) : (
          <span className="px-2">Final top {TOP}</span>
        )}
        {Number.isSafeInteger(best) && best > 0 && (
          <p id="past-best" className="text-right leading-tight text-yuzu">
            Your best <span className="sr-only">in this browser</span>{' '}
            <span className="inline-block">{best.toLocaleString('en')}</span>
          </p>
        )}
      </div>
      {list === null ? (
        <div className="pt-12 text-center short:pt-3">
          <output className="block">Season {season} scores are out of reach.</output>
          <button
            id="retry-scores"
            type="button"
            className="focus-ring mt-2 h-11 cursor-pointer px-4 font-black text-yuzu underline underline-offset-4"
            onClick={() => choose(day)}
          >
            Try again
          </button>
        </div>
      ) : (
        <Scores
          list={list}
          message={
            list
              ? day
                ? 'No scores for this day.'
                : `No scores were published in Season ${season}.`
              : 'Fetching scores'
          }
        />
      )}
    </div>
  )
}
