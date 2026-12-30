import { useState } from 'react'
import { shortcut } from '../engine/menu'
import { TOP, type Boards, type Device, type Entry } from '../engine/board'
import { dayName } from '../engine/records'
import { Modal } from './modal'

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
      <span className="max-[365px]:sr-only">Top {TOP}</span>
    </button>
  )
}

const PICTURES: Record<Device, string> = {
  mobile: 'M8 3.5h8a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1zM11 17.8h2',
  desktop: 'M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM12 16v3.5M8.5 19.5h7',
}

function Row({ place, entry: e, mine }: { place: number; entry: Entry; mine: boolean }) {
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

interface Props {
  boards: Boards | null
  mine: string
  lost: boolean // the server could not be reached
  onClose: () => void
}

/** The best runs: on the daily mountain of today, and on any mountain ever. */
export function BoardView({ boards, mine, lost, onClose }: Props) {
  const isMine = (e: Entry) => e.id === mine
  // It opens on the list that the player has just got onto.
  const [ever, setEver] = useState(() => !!boards && !boards.today.some(isMine) && boards.ever.some(isMine)),
    list = ever ? boards?.ever : boards?.today

  const tab = (id: string, on: boolean, name: string, all: boolean) => (
    <button
      id={id}
      type="button"
      role="tab"
      {...shortcut(all ? '2' : '1')}
      aria-selected={on}
      aria-controls="scores"
      tabIndex={on ? 0 : -1}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return
        const key = e.key
        if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return
        e.preventDefault()
        const next = key === 'Home' ? false : key === 'End' ? true : !all
        setEver(next)
        document.getElementById(next ? 'tab-ever' : 'tab-today')?.focus()
      }}
      onClick={() => setEver(all)}
      className="focus-ring cursor-pointer touch-manipulation rounded-xl px-4 py-2.5 text-[16px] leading-none font-black aria-selected:bg-white aria-selected:text-ai"
    >
      {name}
    </button>
  )
  return (
    <Modal id="board" title="Leaderboard" onClose={onClose}>
      <h2 className="font-pop text-[clamp(26px,8vmin,38px)] leading-none font-normal short:sr-only">Leaderboard</h2>
      <div role="tablist" className="flex rounded-2xl bg-white/14 p-1">
        {tab('tab-today', !ever, boards ? `Today, ${dayName(boards.day)}` : 'Today', false)}
        {tab('tab-ever', ever, 'All-time', true)}
      </div>
      <div
        role="tabpanel"
        id="scores"
        aria-labelledby={ever ? 'tab-ever' : 'tab-today'}
        className="min-h-[340px] w-[min(100%,360px)] max-[350px]:min-h-[310px] short:min-h-[150px] short:w-[min(100%,680px)]"
      >
        {list && list.length > 0 && (
          <ol
            id="best-runs"
            className="short:grid short:grid-flow-col short:grid-cols-2 short:grid-rows-5 short:gap-x-6"
          >
            {list.map((e, i) => (
              <Row key={e.id} place={i + 1} entry={e} mine={isMine(e)} />
            ))}
          </ol>
        )}
        {(!list || !list.length) && (
          <p className="px-4 pt-[90px] text-center text-[18px] leading-snug short:pt-12">
            {list
              ? ever
                ? 'Nobody is on the board yet.'
                : 'Nobody is on the board today. Ride the daily mountain to be the first.'
              : lost
                ? 'The leaderboard is out of reach. Check your connection.'
                : 'Fetching the leaderboard'}
          </p>
        )}
      </div>
    </Modal>
  )
}
