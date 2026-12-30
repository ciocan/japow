import { Link } from '@tanstack/react-router'
import { lazy, Suspense, useState, type ReactNode, type Ref } from 'react'
import { RAIL_LINE } from '../engine/module'
import { OPENINGS, RULES, type Setup, type Mode } from '../engine/mode'
import { dayName, type Records } from '../engine/records'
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
    <li className="w-[106px] text-center text-[15px] leading-[1.2] font-black text-white ink-[4.5px] max-[350px]:w-[92px] max-[350px]:text-[14px]">
      <svg viewBox="0 0 64 64" aria-hidden="true" className="mx-auto mb-1 size-[50px] overflow-visible">
        <path d={path} className={`line-[6] ${GLOW}`} />
        <circle cx="32" cy={y} r="8" className="fill-shu stroke-white stroke-3" />
      </svg>
      <span className="hidden pointer-coarse:inline">{touch}</span>
      <span className="pointer-coarse:hidden">{keys}</span>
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
  UNDER = 'mt-1.5 block text-[14px] text-shu max-[350px]:text-[13px]'

/** The day's mountain, the same one for everybody who shares the date. */
function Daily({ records, day, onDaily }: Pick<Props, 'records' | 'day' | 'onDaily'>) {
  const ridden = records.day === day && records.dayBest > 0
  return (
    <button id="daily" type="button" onClick={onDaily} className={CHOICE}>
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
  return (
    <main
      id="title"
      className="panel invisible -translate-y-3.5 opacity-0 transition-[opacity,translate,visibility] duration-350 group-data-[screen=title]/app:visible group-data-[screen=title]/app:translate-y-0 group-data-[screen=title]/app:opacity-100"
    >
      {(mode === 'play' || mode === 'practice') && (
        <a
          id="practice-link"
          href={mode === 'play' ? '/?practice' : '/'}
          className={`focus-ring pointer-events-auto absolute top-[calc(var(--top)-4px)] flex h-12 touch-manipulation items-center px-1.5 text-[17px] font-black text-white ink-[4.5px] ${mode === 'play' ? 'left-[calc(var(--side)+88px)] max-[365px]:left-[calc(var(--side)+36px)]' : 'left-[calc(var(--side)-6px)]'}`}
        >
          {mode === 'play' ? 'Practice' : 'Back to Japow'}
        </a>
      )}
      <Link
        id="about-link"
        to="/about"
        className="focus-ring pointer-events-auto absolute top-[calc(var(--top)-4px)] right-[calc(var(--side)+42px)] group-data-fills/app:right-[calc(var(--side)+90px)] flex h-12 touch-manipulation items-center px-1.5 text-[17px] font-black text-white ink-[4.5px]"
      >
        About
      </Link>
      <h1 aria-label="Japow" className="mt-[7.5vh] w-[min(92vw,60vh,560px)] short:mt-[1vh] short:w-[min(46vw,78vh)]">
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
      <div className="mt-auto flex w-full flex-col items-center gap-[26px] short:flex-row short:items-end short:justify-between short:px-3">
        <ul className="flex justify-center gap-[clamp(6px,3vw,30px)] short:max-[780px]:hidden">
          {rail ? (
            <>
              <How path="M32 54V9M20 21L32 9l12 12" touch="Ride straight" keys="Ride straight" />
              <How path="M32 56V8M9 32h46M45 22l10 10-10 10" touch="Drag on the rail" keys="Lean on the rail" />
              <How path="M14 54V42q0-10 9-10h9V10M22 20l10-10 10 10" touch="Let go halfway" keys="Let go halfway" />
            </>
          ) : (
            <>
              <How path="M18 22L8 32l10 10M46 22l10 10-10 10" touch="Left thumb leans" keys="Arrows lean" />
              {RULES[mode].jumps && (
                <>
                  <How path="M32 50V20M21 29l11-11 11 11" y={52} touch="Right thumb jumps" keys="Space jumps" />
                  <How
                    path="M47 41a18 18 0 1 1 1-15M50 14l-1 13-12-3"
                    touch={mode === 'practice' ? 'Flick for tricks' : 'Flick it for tricks'}
                    keys={mode === 'practice' ? 'I J K L for tricks' : 'Arrows in the air for tricks'}
                  />
                </>
              )}
            </>
          )}
        </ul>
        <div className="flex flex-col items-center gap-5 short:ml-auto short:gap-4">
          <BigButton id="go" onClick={onGo}>
            Drop in
          </BigButton>
          {mode === 'practice' && (
            <div className="flex items-stretch gap-3 max-[350px]:gap-2">
              <label className="pointer-events-auto relative block">
                <span className="sr-only">Where to start</span>
                <select
                  id="opening"
                  className={`${SMALL} h-[54px] w-[164px] appearance-none pr-8 pl-2 text-center max-[350px]:w-[150px] max-[350px]:text-[16px]`}
                  value={opening}
                  onChange={(e) => {
                    const i = e.currentTarget.selectedIndex
                    setOpening(i)
                    onOpening(i)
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
                  className="pointer-events-none absolute top-[15px] right-2 size-6 fill-none stroke-shu stroke-[3.5] [stroke-linecap:round] [stroke-linejoin:round]"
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
              <Link id="real" to="/resorts" className={CHOICE}>
                Real resorts
                <span className={UNDER}>Rusutsu and Hirafu</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
