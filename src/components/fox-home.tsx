import { Fragment, memo, type ReactNode, useState } from 'react'
import type { Home } from '../engine/fox-run'
import { shortcut } from '../engine/menu'
import { BigButton } from './big-button'
import { Modal } from './modal'
import { SMALL } from './small-button'

const FOX_BUTTON =
  'focus-ring pointer-events-auto relative flex h-[54px] w-[228px] shrink-0 touch-manipulation items-center justify-center gap-2 rounded-2xl bg-linear-to-b from-[#ffdb74] to-yuzu px-3 font-pop text-[18px] whitespace-nowrap text-ai shadow-[0_4px_0_#b5551e,0_8px_15px_#0f225044] active:translate-y-[3px] active:shadow-none'

function FoxLabel() {
  return (
    <>
      <svg aria-hidden="true" viewBox="0 0 42 38" className="size-9 shrink-0 overflow-visible">
        <path
          d="M5 17Q2 8 4 2Q11 4 16 10Q21 9 26 10Q31 4 38 2Q40 8 37 17L40 25Q29 28 24 34Q21 36 18 34Q13 28 2 25Z"
          className="fill-fox stroke-ai stroke-[2.4] [stroke-linejoin:round]"
        />
        <path d="m7 7 6 5-5 3zm28 0-6 5 5 3z" className="fill-ai" />
        <path d="M5 24Q14 20 21 29Q28 20 37 24Q29 26 24 32Q21 35 18 32Q13 26 5 24Z" fill="white" />
        <path
          d="M12 19q1 0 3 2m15-2q-1 0-3 2m-8 9h4l-2 2z"
          className="fill-ai stroke-ai stroke-[2.5] [stroke-linecap:round] [stroke-linejoin:round]"
        />
      </svg>
      Follow the fox
    </>
  )
}

/** From the title or the ordinary resort, skip the map. On the fox
 *  run map itself, fly down to the waiting rider. */
export function FoxDrop({ onGo }: { onGo?: () => void }) {
  return onGo ? (
    <button id="drop" type="button" {...shortcut('X')} className={FOX_BUTTON} onClick={onGo}>
      <FoxLabel />
    </button>
  ) : (
    <a id="fox-go" {...shortcut('X')} href="/rusutsu?fox=go" className={FOX_BUTTON}>
      <FoxLabel />
    </a>
  )
}

/** RunHud updates the numbers as the board moves. */
export const FoxHud = memo(function FoxHud({ line }: { line: number }) {
  return (
    <>
      <div
        id="fox-flock"
        data-line={line}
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

export function FoxGuide({ line }: { line: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <div id="fox-tip" className="col-span-full text-center text-[17px] font-black leading-snug text-white ink-[4px]">
        <strong className="block text-yuzu">Line {line} · Each bird adds 2%</strong>
        <span>
          Gold paw doubles carves and tricks.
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
  home: Home
  onAgain: () => void
  onGhost?: () => void
  onLook: () => void
}

const POINTS = ['Distance', 'Tracks', 'Carves', 'Tricks']
// On the snow the centre bonus is part of Tracks. Split it out here once.
function points({ points, centre = 0, lost = 0 }: Home['card']) {
  const [distance, tracks, carves, tricks] = points
  return [distance, tracks - centre, centre, carves, tricks, -lost]
}

const DETAILS = ['Distance', 'Tracks', 'Centre', 'Carves', 'Tricks', 'Falls']
const SECTIONS = ['First pitch', 'Open turns', 'Trees', 'Finish']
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

function Scorecard({ home, line }: Pick<Props, 'home' | 'line'>) {
  const [open, setOpen] = useState(false)
  const { card, score, previous, prior } = home
  const difference = previous > 0 && <Change by={score - previous} />
  return (
    <>
      <DetailButton id="fox-compare" onOpen={() => setOpen(true)}>
        Scorecard
        {difference}
      </DetailButton>
      {open && (
        <Modal
          id="fox-card"
          title={`Line ${line} scorecard`}
          onClose={() => {
            setOpen(false)
            // Enter starts the next line once the rider has read the score.
            document.getElementById('again')?.focus({ preventScroll: true })
          }}
        >
          <header className="text-center font-black">
            <h2 className="flex items-center justify-center gap-[.45em] font-pop leading-tight font-normal tabular-nums">
              Line {line} <strong className="font-normal text-yuzu">{number(score)}</strong> {difference}
            </h2>
            <p>{previous ? `Previous best ${number(previous)}` : 'First finish on this line'}</p>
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
export function FoxHome({ line, home, onAgain, onGhost, onLook }: Props) {
  const { birds, best, record, score, accuracy, card } = home
  return (
    <>
      <section
        id="fox-home"
        data-line={line}
        className="pointer-events-none absolute inset-x-0 top-[max(9%,var(--top)+52px)] bottom-(--bottom) flex flex-col items-center justify-between text-center motion-safe:animate-rise landscape:inset-y-(--bottom) landscape:right-auto landscape:left-[max(var(--side),6vw)] landscape:w-[max(228px,27vw)] landscape:justify-center landscape:gap-[clamp(22px,6vh,54px)]"
      >
        <header aria-live="polite">
          <h1 className="font-pop text-[clamp(41px,13vmin,72px)] leading-[1.2] font-normal text-yuzu ink-[.16em] landscape:text-[clamp(30px,5vw,62px)]">
            <span className="sr-only">Score </span>
            {score.toLocaleString('en')}
          </h1>
          <p className="mt-2 text-[clamp(17px,4.7vmin,25px)] font-black text-white ink-[4.5px]">
            Line {line} · {record ? 'New best!' : `Best ${best.toLocaleString('en')}`}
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
        <div className="flex flex-col items-center gap-5">
          <BigButton id="again" onClick={onAgain}>
            Next line
          </BigButton>
          <div id="fox-actions" className="flex items-center gap-3">
            {onGhost && (
              <button id="fox-ghost" {...shortcut('G')} type="button" className={SMALL} onClick={onGhost}>
                Ride with ghost
              </button>
            )}
            <button id="fox-look" {...shortcut('O')} type="button" className={SMALL} onClick={onLook}>
              Look around
            </button>
          </div>
        </div>
      </section>
      <Scorecard home={home} line={line} />
    </>
  )
}
