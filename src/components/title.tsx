import { Link } from '@tanstack/react-router'
import { lazy, Suspense, useState, type ReactNode, type Ref } from 'react'
import { shortcut } from '../engine/menu'
import { RAIL_LINE } from '../engine/module'
import { OPENINGS, type Setup, type Mode } from '../engine/mode'
import { dayName, type Records } from '../engine/records'
import { FoxButtons } from './fox-buttons'
import { BigButton } from './big-button'
import { SMALL } from './small-button'

const Equipment = lazy(() => import('./equipment'))

const loading = (
  <button type="button" disabled className={`${SMALL} w-[142px] max-[350px]:w-[128px]`}>
    Setup
  </button>
)

const GLOW =
  '[filter:drop-shadow(0_0_1.4px_var(--color-ai))_drop-shadow(0_0_1.4px_var(--color-ai))_drop-shadow(0_0_1.4px_var(--color-ai))]'

function How({ path, y = 32, touch, keys }: { path: string; y?: number; touch: ReactNode; keys: ReactNode }) {
  return (
    <li className="w-full text-center text-[clamp(13px,3.8vw,15px)] leading-[1.2] font-black text-balance text-white ink-[4.5px]">
      <svg viewBox="0 0 64 64" aria-hidden="true" className="mx-auto mb-1 w-[clamp(27px,5.7vh,50px)] overflow-visible">
        <path d={path} className={`line-[6] ${GLOW}`} />
        <circle cx="32" cy={y} r="8" className="fill-shu stroke-white stroke-3" />
      </svg>
      <span className="hidden pointer-coarse:inline group-data-keys/app:hidden!">{touch}</span>
      <span className="pointer-coarse:hidden group-data-keys/app:inline!">{keys}</span>
    </li>
  )
}

interface Props {
  logo: Ref<HTMLCanvasElement>
  mode: Mode
  records: Records
  day: string | null // null until the page is running, since it is built on another day
  onGo: () => void
  onDaily: () => void
  onOpening: (index: number) => void
  onFit: (setup: Setup) => void
  active: boolean
}

const CHOICE = `${SMALL} min-w-[158px] text-center max-[350px]:min-w-0 max-[350px]:px-3.5 max-[350px]:text-[15px]`,
  UNDER = 'mt-1.5 block text-[14px] text-shu-deep max-[350px]:text-[13px]'

const PAGE_LINK =
  'focus-ring pointer-events-auto flex h-12 min-w-11 touch-manipulation items-center justify-center px-1.5 text-[17px] font-black text-white ink-[4.5px] max-[380px]:px-1 max-[380px]:text-[16px]'

/** The day's mountain, the same one for everybody who shares the date. */
function Daily({ records, day, onDaily }: Pick<Props, 'records' | 'day' | 'onDaily'>) {
  const ridden = records.day === day && records.dayBest > 0
  return (
    <button id="daily" {...shortcut('D')} type="button" onClick={onDaily} className={CHOICE}>
      Daily mountain
      <span className={UNDER}>
        {ridden ? `Best ${records.dayBest.toLocaleString('en')}` : day ? dayName(day) : '\u00a0'}
      </span>
    </button>
  )
}

/** The way in: the logo, how to play, and a button or two. The mountain is already moving behind it. */
export function Title({ logo, mode, records, day, onGo, onDaily, onOpening, onFit, active }: Props) {
  const [opening, setOpening] = useState(0)
  const rail = mode === 'practice' && OPENINGS[opening].flag === RAIL_LINE
  function select(index: number) {
    setOpening(index)
    onOpening(index)
  }
  return (
    <main
      id="title"
      inert={!active}
      className="panel invisible -translate-y-3.5 opacity-0 transition-[opacity,translate,visibility] duration-350 group-data-[screen=title]/app:visible group-data-[screen=title]/app:translate-y-0 group-data-[screen=title]/app:opacity-100"
    >
      {(mode === 'play' || mode === 'practice') && (
        <a
          id="practice-link"
          {...shortcut(mode === 'play' ? 'P' : 'Escape')}
          href={mode === 'play' ? '/?practice' : '/'}
          className={`${PAGE_LINK} absolute top-[calc(var(--top)-4px)] ${mode === 'play' ? 'left-[calc(var(--side)+88px)] max-[382px]:left-[calc(var(--side)+42px)] max-[444px]:group-data-fills/app:left-[calc(var(--side)+42px)]' : 'left-[calc(var(--side)-6px)]'}`}
        >
          {mode === 'play' ? 'Practice' : 'Back to Japow'}
        </a>
      )}
      <nav className="absolute top-[calc(var(--top)-4px)] right-[calc(var(--side)+42px)] flex min-[480px]:gap-3 group-data-fills/app:right-[calc(var(--side)+90px)]">
        <Link id="updates-link" {...shortcut('U')} to="/updates" className={PAGE_LINK}>
          <span className="max-[354px]:sr-only">Updates</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 line-[2.4] min-[354px]:hidden ${GLOW}`}>
            <path d="M5 5h14v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9h2m2-4v12M10 9h6m-6 4h6m-6 4h3" />
          </svg>
        </Link>
        <Link id="about-link" {...shortcut('A')} to="/about" className={PAGE_LINK}>
          <span className="max-[382px]:sr-only">About</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 line-[2.4] min-[382px]:hidden ${GLOW}`}>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5m0-9v.1" />
          </svg>
        </Link>
      </nav>
      <h1 aria-label="Japow" className="w-[min(86vw,49vh,540px)]">
        <canvas id="logo" ref={logo} className="w-full" />
      </h1>
      {mode === 'practice' && (
        <p id="unranked" className="font-pop text-[19px] text-yuzu ink-[4.5px]">
          Practice · Unranked
        </p>
      )}
      {mode === 'play' && records.best > 0 && (
        <p id="best" className="font-pop text-[19px] text-yuzu ink-[4.5px]">
          Best {records.best.toLocaleString('en')}
        </p>
      )}
      <ul className="flex justify-center short:max-[780px]:hidden">
        {rail ? (
          <>
            <How path="M32 54V9M20 21L32 9l12 12" touch="Ride straight" keys="Ride straight" />
            <How path="M32 56V8M9 32h46M45 22l10 10-10 10" touch="Drag on the rail" keys="Lean on the rail" />
            <How path="M14 54V42q0-10 9-10h9V10M22 20l10-10 10 10" touch="Let go halfway" keys="Let go halfway" />
          </>
        ) : (
          <>
            <How path="M18 22L8 32l10 10M46 22l10 10-10 10" touch="Left thumb leans" keys="Left, right to lean" />
            <How path="M32 50V20M21 29l11-11 11 11" y={52} touch="Right thumb jumps" keys="Space jumps" />
            <How path="M47 41a18 18 0 1 1 1-15M50 14l-1 13-12-3" touch="Flick for tricks" keys="I J K L for tricks" />
          </>
        )}
      </ul>
      <div className="flex flex-col items-center gap-5">
        <BigButton id="go" onClick={onGo}>
          Drop in
        </BigButton>
        {mode === 'play' && (
          <>
            <FoxButtons day={day} />
            <a
              id="friends-link"
              {...shortcut('W')}
              href="/friends"
              className="focus-ring pointer-events-auto flex w-[328px] max-w-full items-center justify-center gap-2 rounded-2xl bg-ai font-pop text-[16px] text-white shadow-[0_4px_0_#0f2250,0_8px_15px_#0f225038] active:translate-y-[3px] active:shadow-none max-[350px]:w-[284px]"
            >
              <svg viewBox="0 0 38 25" className="w-8 shrink-0" fill="#ffc94d" aria-hidden="true">
                <g>
                  <circle cx="8" cy="9" r="4" />
                  <path d="M1 22v-3a7 5 0 0 1 14 0v3z" />
                  <circle cx="30" cy="9" r="4" />
                  <path d="M23 22v-3a7 5 0 0 1 14 0v3z" />
                </g>
                <g fill="white" stroke="#17326b" strokeWidth="2">
                  <circle cx="19" cy="7" r="6" />
                  <path d="M9 24v-4a10 7 0 0 1 20 0v4z" />
                </g>
              </svg>
              Ride with friends
            </a>
          </>
        )}
        {mode === 'practice' && (
          <div className="flex items-stretch gap-3 max-[350px]:gap-2">
            <label className="pointer-events-auto relative block">
              <span className="sr-only">Where to start</span>
              <select
                id="opening"
                {...shortcut('O')}
                className={`${SMALL} h-[54px] w-[164px] appearance-none pr-8 pl-2 text-center max-[350px]:w-[150px] max-[350px]:text-[16px]`}
                value={opening}
                onChange={(e) => select(e.currentTarget.selectedIndex)}
                onKeyDown={(e) => {
                  // Some browsers open a system menu on the first arrow.
                  if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return
                  const last = OPENINGS.length - 1
                  if (e.key === 'Home') select(0)
                  else if (e.key === 'End') select(last)
                  else if (e.key === 'ArrowUp') select(Math.max(opening - 1, 0))
                  else if (e.key === 'ArrowDown') select(Math.min(opening + 1, last))
                  else return
                  e.preventDefault()
                }}
              >
                {OPENINGS.map(({ title, flag }, i) => (
                  <option value={i} key={flag}>
                    {title}
                  </option>
                ))}
              </select>
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2 size-6 -translate-y-1/2 fill-none stroke-shu stroke-[3.5] [stroke-linecap:round] [stroke-linejoin:round]"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </label>
            <Suspense fallback={loading}>
              <Equipment onFit={onFit} active={active} />
            </Suspense>
          </div>
        )}
        {mode === 'play' && (
          <div className="flex items-stretch gap-3">
            <Daily records={records} day={day} onDaily={onDaily} />
            <Link id="real" {...shortcut('R')} to="/resorts" className={CHOICE}>
              Real resorts
              <span className={UNDER}>Rusutsu and Hirafu</span>
            </Link>
          </div>
        )}
      </div>
    </main>
  )
}
