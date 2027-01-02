import { Fragment, memo, type ReactNode, useEffect, useRef, useState } from 'react'
import type { Home } from '../engine/fox-run'
import { ordinal } from '../engine/board'
import { shortcut } from '../engine/menu'
import type { Choice } from '../engine/fox-book'
import { FoxIcon, FoxMarks } from './fox-buttons'
import { Modal } from './modal'
import { SMALL } from './small-button'

/** Keep a stray tap or a held jump key from starting over during a graphics reset. */
export function FoxReset({ message }: { message: string }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const panel = box.current!
    panel.showModal()
    panel.querySelector('h2')?.focus()
    return () => panel.close()
  }, [])
  return (
    <dialog
      id="trouble"
      ref={box}
      aria-labelledby="picture"
      onCancel={(event) => event.preventDefault()}
      className="panel pointer-events-auto! size-full max-h-none max-w-none justify-center gap-4 bg-ai-deep/95 text-center text-white not-open:hidden"
    >
      <FoxIcon />
      <h2 id="picture" tabIndex={-1} className="font-pop text-[22px] font-normal text-yuzu outline-none">
        {message}
      </h2>
      <p>Reloading takes you back to the start.</p>
      <button type="button" className={SMALL} onClick={() => location.reload()}>
        Reload
      </button>
    </dialog>
  )
}

/** RunHud updates the numbers as the board moves. */
export const FoxHud = memo(function FoxHud({ line, choice }: { line: number; choice: Choice }) {
  return (
    <>
      <div
        key={choice.line.id}
        className="fox-arrival pointer-events-none absolute top-[calc(var(--top)+132px)] left-1/2 hidden w-max max-w-[74vw] -translate-x-1/2 text-center font-pop text-[17px] leading-snug ink-[4px] group-data-[screen=riding]/app:block landscape:top-auto landscape:bottom-(--bottom) short:text-[16px]"
      >
        {choice.day ? 'Daily fox run · ' : ''}
        {choice.line.name}
      </div>
      <div
        id="fox-flock"
        data-line={line}
        data-course={choice.line.id}
        data-path={choice.path}
        data-day={choice.day}
        className="pointer-events-none absolute top-(--top) left-1/2 hidden -translate-x-1/2 flex-col items-center font-pop leading-[1.15] text-white tabular-nums group-data-[screen=riding]/app:flex"
      >
        <div
          id="fox-line"
          className="flex items-center gap-[.2em] text-[clamp(18px,6.15vmin,44px)] ink-[.19em] data-on:text-yuzu"
        >
          <svg
            aria-hidden="true"
            viewBox="-6 -7 46 46"
            className="size-[1.14em] overflow-visible fill-current stroke-ai stroke-[3] [paint-order:stroke]"
          >
            <g id="fox-ring" fill="none" transform="rotate(-90 17 16)" className="hidden data-on:block">
              <circle cx="17" cy="16" r="21" strokeWidth="8" />
              <circle
                id="fox-progress"
                cx="17"
                cy="16"
                r="21"
                pathLength="100"
                strokeDasharray="100"
                strokeDashoffset="100"
                strokeWidth="4"
                strokeLinecap="round"
                className="stroke-yuzu data-full:stroke-[#92ffe2]"
              />
            </g>
            <ellipse cx="4" cy="12" rx="3.3" ry="4.3" transform="rotate(-20 4 12)" />
            <ellipse cx="12" cy="6" rx="3.5" ry="4.9" transform="rotate(-9 12 6)" />
            <ellipse cx="22" cy="6" rx="3.5" ry="4.9" transform="rotate(9 22 6)" />
            <ellipse cx="30" cy="12" rx="3.3" ry="4.3" transform="rotate(20 30 12)" />
            <path d="M17 13c5 0 11 8 11 12 0 8-7 4-11 4S6 33 6 25c0-4 6-12 11-12Z" />
          </svg>
          <output id="fox-score" aria-label="Score" aria-live="off" className="data-on:animate-earned">
            0
          </output>
        </div>
        <div className="mt-1.5 flex items-center gap-1 text-[clamp(15px,4.2vmin,23px)] ink-[.22em]">
          <i aria-hidden="true" className="bird size-[1.3em]" />
          <output id="fox-birds" aria-label="Birds" className="data-on:animate-earned">
            0
          </output>
          <span id="fox-bonus" className="ml-1 text-yuzu empty:hidden" />
        </div>
        <output
          id="fox-centre"
          className="absolute top-[calc(100%+8px)] w-max self-center text-[clamp(15px,4.2vmin,22px)] whitespace-nowrap text-[#92ffe2] opacity-0 ink-[4px] [--call-end:0px] data-on:animate-call portrait:max-[620px]:top-[clamp(102px,26vmin,140px)]"
        />
      </div>
      <div
        id="fox-chain"
        className="pointer-events-none absolute left-(--side) hidden text-center font-pop text-[clamp(13px,3.8vmin,22px)] leading-tight whitespace-nowrap text-white ink-[.22em]"
      >
        Tricks <output id="fox-rate" aria-live="off" className="inline-block text-yuzu data-on:animate-earned" />
        <div className="mx-auto mt-1 w-[82%] overflow-hidden rounded-full bg-ai shadow-[0_0_0_2px_var(--color-ai)]">
          <div id="fox-time" className="h-[.24em] origin-left rounded-full bg-yuzu" />
        </div>
      </div>
      <output
        id="fox-hint"
        className="pointer-events-none absolute inset-x-0 top-[calc(var(--top)+250px)] mx-auto hidden w-max text-center text-[clamp(17px,4.8vmin,22px)] font-black text-white ink-[5px] group-data-[screen=riding]/app:block empty:hidden!"
      />
    </>
  )
})

function DetailButton({
  id,
  onOpen,
  children,
}: {
  id: 'fox-how' | 'fox-compare'
  onOpen: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      id={id}
      aria-haspopup="dialog"
      {...shortcut('C')}
      onClick={onOpen}
      className="focus-ring pointer-events-auto flex h-11 cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-2xl bg-ai px-4 font-black text-white tabular-nums shadow-[0_3px_0_#0f225060] active:translate-y-0.5 active:shadow-none"
    >
      {children}
      <svg aria-hidden="true" viewBox="0 0 10 16" className="h-3.5 w-2.5 fill-none stroke-current stroke-[2.5]">
        <path d="m2 2 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

const ROLLS = [
  ['180', 'Flick across', 'J or L'],
  ['360', 'Flick across and hold', 'Shift + J or L'],
  ['Backflip', 'Flick up', 'I'],
  ['Front flip', 'Flick down', 'K'],
  ['Flip + 180', 'Flick diagonally', 'I or K with J or L'],
  ['Add a grab', 'Hold the flick', 'Hold Shift'],
] as const

export function FoxGuide({ line }: { line: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div id="fox-tip" className="col-span-full text-center text-[17px] font-black leading-snug text-white ink-[4px]">
        <strong className="block text-yuzu">{line} · Each bird adds 2%</strong>
        <span>
          Link carves along the prints for more.
          <br />
          Hold the centre 3 s for +2 per metre.
        </span>
        <DetailButton id="fox-how" onOpen={() => setOpen(true)}>
          Tricks &amp; scoring
        </DetailButton>
      </div>
      {open && (
        <Modal
          id="fox-help"
          title="Tricks and scoring"
          onClose={() => {
            setOpen(false)
            document.getElementById('resume')?.focus({ preventScroll: true })
          }}
        >
          <h2 className="font-pop leading-tight">Tricks &amp; scoring</h2>
          <section
            aria-label="Fox run guide"
            className="grid gap-5 px-1 font-black min-[560px]:grid-cols-2 min-[660px]:gap-7"
          >
            <section>
              <h3>At the gold arrows</h3>
              <p>Ease off the brake early. Ride flat and start your trick at the arrows.</p>
              <dl className="my-3">
                {ROLLS.map(([move, touch, keys]) => (
                  <div key={move} className="flex items-baseline justify-between gap-2 border-b border-white/15 py-1">
                    <dt>{move}</dt>
                    <dd className="text-right text-yuzu">
                      <span className="hidden group-data-touched/app:inline pointer-coarse:inline group-data-keys/app:hidden!">
                        {touch}
                      </span>
                      <span className="group-data-touched/app:hidden pointer-coarse:hidden group-data-keys/app:inline!">
                        {keys}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
              <p>Let go when you see the grab. Land flat.</p>
            </section>
            <section>
              <h3>Link tricks for up to ×3</h3>
              <p>
                Combine a spin, flip and grab. Two earn <strong>×1.5</strong>. All three earn <strong>×2</strong>.
              </p>
              <p>
                Land a different trick in <strong>8 seconds</strong> to add 0.5 per move. Presses and butters count.
                Carve cleanly to refill the bar. Repeats reset it.
              </p>
              <h3>On the prints</h3>
              <p>Aim for the prints halfway to the fox. Stay close to carry speed across the flats.</p>
              <p>
                Carve a bend with the fox for <strong>+50</strong>. Change edges for <strong>+75</strong> on the next
                bend, then <strong>+100</strong> each. Three clean carves in a row bring a bird.
              </p>
              <p>
                Carves and tricks pay double within <strong>2 m</strong>. Hold the centre (<strong>75 cm</strong>) for 3
                seconds to earn +2 per metre from the start.
              </p>
              <p>
                Pass within <strong>1.25 m</strong> of a bird for +2%.
              </p>
              <h3>Falls</h3>
              <p>
                Lose <strong>15%</strong>, at least <strong>500 points</strong>. Your score stops at zero. The chain
                breaks and half the flock flies ahead.
              </p>
            </section>
          </section>
        </Modal>
      )}
    </>
  )
}

interface Props {
  line: number
  choice: Choice
  home: Home
  onRetry: () => void
  onLines: () => void
  onAgain: () => void
  onGhost?: () => void
  onLook: () => void
  onTop: () => void
  place: number | null
}

const POINTS = ['Distance', 'Tracks', 'Carves', 'Tricks']
// On the snow the centre bonus is part of Tracks. Split it out here once.
function points({ points, centre = 0, lost = 0 }: Home['card']) {
  const [distance, tracks, carves, tricks] = points
  return [distance, tracks - centre, centre, carves, tricks, -lost]
}

const DETAILS = ['Distance', 'Tracks', 'Centre', 'Carves', 'Tricks', 'Falls']
const SECTIONS = ['First pitch', 'Second', 'Third', 'Finish']
const number = (n: number) => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en')

function Change({ by }: { by: number }) {
  const sign = by < 0 ? '−' : by > 0 ? '+' : ''
  return (
    <span className={by < 0 ? 'text-[#ffb19a]' : by > 0 ? 'text-[#91f1da]' : 'text-shade'}>
      {sign}
      {number(Math.abs(by))}
    </span>
  )
}

function Table({ title, labels, run, best }: { title: string; labels: string[]; run: number[]; best?: number[] }) {
  return (
    <table aria-label={title} className="w-full text-right font-black whitespace-nowrap tabular-nums">
      <thead>
        <tr className="text-shade">
          <th scope="col" className="text-left text-white">
            {title}
          </th>
          <th scope="col">This run</th>
          {best && (
            <>
              <th scope="col">Best</th>
              <th scope="col">Change</th>
            </>
          )}
        </tr>
      </thead>
      <tbody>
        {labels.map((label, i) => (
          <tr key={label} className="border-t border-white/15">
            <th scope="row" className="text-left">
              {label}
            </th>
            <td className={run[i] < 0 ? 'text-[#ffb19a]' : 'text-yuzu'}>{number(run[i])}</td>
            {best && (
              <>
                <td className="text-shade">{number(best[i])}</td>
                <td>
                  <Change by={run[i] - best[i]} />
                </td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Scorecard({ home, choice }: Pick<Props, 'home' | 'choice'>) {
  const [open, setOpen] = useState(false)
  const { card, score, previous, prior } = home
  const difference = previous > 0 && <Change by={score - previous} />
  return (
    <>
      <DetailButton id="fox-compare" onOpen={() => setOpen(true)}>
        Scorecard
        {!choice.day && difference}
      </DetailButton>
      {open && (
        <Modal
          id="fox-card"
          title={`${choice.line.name} scorecard`}
          onClose={() => {
            setOpen(false)
            // Enter starts the next line once the rider has read the score.
            document.getElementById('again')?.focus({ preventScroll: true })
          }}
        >
          <header className="text-center font-black">
            <h2 className="flex items-center justify-center gap-[.45em] font-pop leading-tight font-normal tabular-nums">
              {choice.line.name} <strong className="font-normal text-yuzu">{number(score)}</strong> {difference}
            </h2>
            <p>
              {previous
                ? `Best on these turns ${number(previous)}`
                : home.first
                  ? 'First finish on this line'
                  : 'First finish on these turns'}
            </p>
            <FoxMarks progress={home} label="Marks on this run" />
          </header>
          <div className="grid w-full max-w-[390px] gap-5">
            <Table title="Section" labels={SECTIONS} run={card.sections} best={prior?.sections} />
            <Table title="Points" labels={DETAILS} run={points(card)} best={prior && points(prior)} />
          </div>
        </Modal>
      )}
    </>
  )
}

/** Leave the snow between the rider and the fox clear while the birds come down. */
export function FoxHome({ line, choice, home, onAgain, onRetry, onLines, onGhost, onLook, onTop, place }: Props) {
  const { birds, best, record, score, accuracy, card, next } = home
  const resort = next.resort === 'rusutsu' ? 'Rusutsu' : 'Grand Hirafu'
  return (
    <>
      <section
        id="fox-home"
        data-line={line}
        className="pointer-events-none absolute inset-x-0 top-[max(9%,var(--top)+52px)] bottom-(--bottom) flex flex-col items-center justify-between text-center motion-safe:animate-rise landscape:inset-y-(--bottom) landscape:right-auto landscape:left-[max(var(--side),6vw)] landscape:w-[max(228px,27vw)] landscape:justify-center landscape:gap-[clamp(22px,6vh,54px)]"
      >
        <header aria-live="polite">
          {choice.day && <p className="text-[16px] font-black text-white ink-[4px]">Daily fox run</p>}
          <h1 className="font-pop text-[clamp(41px,13vmin,72px)] leading-[1.2] font-normal text-yuzu ink-[.16em] landscape:text-[clamp(30px,5vw,62px)]">
            <span className="sr-only">Score </span>
            {score.toLocaleString('en')}
          </h1>
          <p className="mt-2 text-[clamp(17px,4.7vmin,25px)] font-black text-white ink-[4.5px]">
            {choice.line.name} · {record ? 'New best!' : `Best ${best.toLocaleString('en')}`}
          </p>
          <div
            id="fox-summary"
            className="mt-4 flex items-center justify-center gap-2 text-[clamp(16px,4vmin,23px)] font-black text-white ink-[4px]"
          >
            <i aria-hidden="true" className="bird size-[1.35em]" />
            <span>{birds === 1 ? '1 bird' : `${birds} birds`}</span>
            <span aria-hidden="true">·</span>
            <span>{accuracy}% on track</span>
          </div>
          <dl
            id="fox-results"
            className="mt-3 grid grid-cols-[auto_auto] gap-x-8 gap-y-1 text-left text-[clamp(16px,4vmin,21px)] leading-[1.24] font-black text-white tabular-nums ink-[4px]"
          >
            {POINTS.map((label, i) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd>{number(card.points[i])}</dd>
              </Fragment>
            ))}
            {!!card.lost && (
              <>
                <dt>Falls</dt>
                <dd className="text-[#ffb19a]!">{number(-card.lost)}</dd>
              </>
            )}
          </dl>
        </header>
        <div id="fox-actions" className="grid w-[min(90vw,312px)] grid-cols-2 gap-3">
          <button
            type="button"
            className="focus-ring pointer-events-auto relative col-span-full flex min-h-14 cursor-pointer touch-manipulation flex-col items-center justify-center rounded-[17px] bg-linear-to-b from-[#ffdf88] to-yuzu px-2 py-2 text-ai shadow-[0_4px_0_#b5551e,0_8px_15px_#0f225044] active:translate-y-0.5 active:shadow-none"
            {...shortcut('Enter')}
            id="again"
            onClick={onAgain}
          >
            <strong className="font-pop text-[20px] leading-tight font-normal">Next line</strong>
            <span className="mt-1 text-[15px] leading-tight font-black">
              {next.name} · {next.resort === choice.line.resort ? next.style : resort} · {next.difficulty}
            </span>
          </button>
          <button id="fox-retry" type="button" {...shortcut('R')} className={SMALL} onClick={onRetry}>
            Ride again
          </button>
          {onGhost && (
            <button id="fox-ghost" {...shortcut('G')} type="button" className={SMALL} onClick={onGhost}>
              Ride with ghost
            </button>
          )}
          <button id="fox-choose" type="button" {...shortcut('L')} className={SMALL} onClick={onLines}>
            Choose a line
          </button>
          <button id="fox-look" {...shortcut('O')} type="button" className={SMALL} onClick={onLook}>
            Look around
          </button>
        </div>
      </section>
      <div id="fox-recap" className="flex items-center gap-3 landscape:flex-col landscape:items-end">
        {choice.day && (
          <button
            type="button"
            id="top"
            {...shortcut('T')}
            aria-haspopup="dialog"
            onClick={onTop}
            className={`focus-ring pointer-events-auto relative flex min-h-11 cursor-pointer touch-manipulation items-center justify-center rounded-2xl px-4 font-black shadow-[0_3px_0_#0f225060] ${place ? 'bg-yuzu text-ai' : 'bg-ai text-white'}`}
          >
            {place ? 'Save ' + ordinal(place) : 'Top 10'}
          </button>
        )}
        <Scorecard home={home} choice={choice} />
      </div>
    </>
  )
}
