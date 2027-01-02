import { useEffect, useState } from 'react'
import { shortcut } from '../engine/menu'
import { BOARD_TABS as TABS, SEASON, TOP, type Boards, type Entry } from '../engine/board'
import { dayName, today } from '../engine/records'
import { dailyFox } from '../engine/fox-book'
import { LINES } from '../engine/fox-index'
import { inTime } from '../engine/in-time'
import { readBoards } from '../server/functions'
import { Sign } from './ending'
import type { Rank } from '../engine/game'
import { Modal } from './modal'
import { PastScores, Scores, WIDTH } from './scores'

const EDGE =
  '[filter:drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1.5px_var(--color-ai))]'

/** The way to the leaderboard, in the corner across from the sound. */
export function BoardButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      id="top"
      {...shortcut('T')}
      aria-haspopup="dialog"
      type="button"
      onClick={onOpen}
      className="focus-ring absolute top-[calc(var(--top)-4px)] left-[calc(var(--side)-6px)] hidden h-12 min-w-11 cursor-pointer touch-manipulation items-center justify-center gap-1.5 px-1.5 text-[17px] font-black text-white ink-[4.5px] group-data-[screen=over]/app:flex group-data-[screen=title]/app:flex"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-[26px] line-[2.4] ${EDGE}`}>
        <path d="M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0zM7.5 6H4.2c0 3 1.2 4.6 3.6 4.9M16.5 6h3.3c0 3-1.2 4.6-3.6 4.9M12 14v3.4M8.4 19.5h7.2" />
      </svg>
      <span className="max-[382px]:sr-only max-[444px]:group-data-fills/app:sr-only">Top {TOP}</span>
    </button>
  )
}

interface Props {
  boards: Boards | null
  mine: string
  lost: boolean // the server could not be reached
  onClose: () => void
}

/** Open on the list the player just reached. Past seasons never decide where a new run places. */
export function BoardView({ boards, mine, lost, onClose }: Props) {
  const isMine = (e: Entry) => e.id === mine
  const [tab, setTab] = useState(() => (boards && !boards.today.some(isMine) && boards.ever.some(isMine) ? 1 : 0))
  const list = tab === 0 ? boards?.today : boards?.ever
  const labels = [
    <>Today{boards && <span className="max-[550px]:sr-only">, {dayName(boards.day)}</span>}</>,
    `Season ${SEASON}`,
    SEASON > 2 ? 'Past seasons' : 'Season 1',
    'Fox',
  ]
  return (
    <Modal id="board" title="Leaderboard" onClose={onClose}>
      <h2 className="font-pop text-[clamp(26px,8vmin,38px)] leading-none font-normal short:sr-only">Leaderboard</h2>
      <div role="tablist" aria-label="Leaderboard" className="flex rounded-2xl bg-white/14 p-1">
        {TABS.map((id, i) => (
          <button
            key={id}
            id={id}
            type="button"
            role="tab"
            {...shortcut(String(i + 1))}
            aria-selected={tab === i}
            aria-controls="scores"
            aria-label={i === 3 ? 'Daily fox run' : undefined}
            tabIndex={tab === i ? 0 : -1}
            onKeyDown={(e) => {
              if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return
              const key = e.key
              if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return
              e.preventDefault()
              const next =
                key === 'Home'
                  ? 0
                  : key === 'End'
                    ? TABS.length - 1
                    : (i + (key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length
              const button = document.getElementById(TABS[next])
              button?.focus()
              button?.click()
            }}
            onClick={() => setTab(i)}
            className="focus-ring h-11 cursor-pointer touch-manipulation rounded-xl px-3 text-[16px] leading-none font-black whitespace-nowrap aria-selected:bg-white aria-selected:text-ai max-[390px]:px-2 max-[356px]:px-1.5 max-[356px]:text-[14px]"
          >
            {labels[i]}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="scores"
        aria-labelledby={TABS[tab]}
        className={`${WIDTH} min-h-[392px] max-[350px]:min-h-[362px] short:min-h-[198px]`}
      >
        {tab === 3 ? (
          <FoxToday />
        ) : tab === 2 ? (
          <PastScores />
        ) : (
          <Scores
            list={list}
            mine={list?.findIndex(isMine)}
            message={
              list
                ? tab === 1
                  ? 'Nobody is on the board yet.'
                  : 'Nobody is on the board today. Ride the daily mountain to be the first.'
                : lost
                  ? 'The leaderboard is out of reach. Check your connection.'
                  : 'Fetching the leaderboard'
            }
          />
        )}
      </div>
    </Modal>
  )
}

/** Only the Fox tab needs this list. */
function FoxScores({
  day,
  list,
  mine,
  lost,
  invitation,
}: {
  day: string
  list?: Entry[]
  mine: string
  lost: boolean
  invitation?: boolean
}) {
  const { line } = dailyFox(LINES, day)
  const name = line.resort === 'rusutsu' ? 'Rusutsu' : 'Grand Hirafu'
  return (
    <section aria-label="Daily fox run" className={WIDTH}>
      <p
        id="fox-standings"
        className="mb-2 text-center font-black leading-snug text-yuzu max-[355px]:text-[14px] short:mb-1"
      >
        {line.name} · {name} · {dayName(day)}
      </p>
      <Scores
        list={list}
        mine={list?.findIndex((e) => e.id === mine)}
        message={
          list
            ? invitation
              ? 'Ride the Daily fox run to be first on the board.'
              : 'Nobody has signed yet.'
            : lost
              ? 'The leaderboard is out of reach. Check your connection.'
              : 'Fetching the leaderboard'
        }
      />
    </section>
  )
}

function FoxToday() {
  const [scores, setScores] = useState<Boards | null>()
  const day = today()
  useEffect(() => {
    const stop = new AbortController()
    async function read() {
      const reply = await inTime(readBoards({ data: { day, fox: true }, signal: stop.signal }), 15_000).catch(
        () => null,
      )
      if (!stop.signal.aborted) setScores(reply)
    }
    void read()
    return () => stop.abort()
  }, [day])
  return <FoxScores day={day} list={scores?.today} lost={scores === null} mine="" invitation />
}

interface DailyProps extends Props {
  day: string
  rank: Rank
  onSign: (name: string) => Promise<string | null>
}

/** Leave the score and the next line alone while a rider decides whether to sign. */
export function DailyBoard({ day, rank, onSign, boards, mine, lost, onClose }: DailyProps) {
  const list = boards?.fox && boards.day === day ? boards.today : undefined
  return (
    <Modal id="board" title="Daily fox run" onClose={onClose}>
      <div id="fox-ranking" className="flex shrink-0 flex-col items-center gap-1">
        <h2 className="font-pop text-[clamp(23px,7vmin,36px)] leading-tight font-normal">Daily fox run</h2>
        {rank.place.today !== null && <Sign place={rank.place} onSign={onSign} />}
        {rank.note && <p className="px-3 text-center font-black">{rank.note}</p>}
      </div>
      <FoxScores day={day} list={list} mine={mine} lost={lost} />
    </Modal>
  )
}
