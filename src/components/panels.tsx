import { Link } from '@tanstack/react-router'
import { Fragment } from 'react'
import { shortcut } from '../engine/menu'
import type { Attempt } from '../engine/game'
import { FALL } from '../engine/module'
import { FALLS } from '../engine/records'
import type { Result } from '../engine/hud'
import { BigButton } from './big-button'
import { FoxGuide } from './fox-home'
import { SMALL } from './small-button'

const HEADING =
  'font-pop text-[clamp(38px,11.5vmin,60px)] leading-[1.1] font-normal text-white ink-[.22em] short:text-[34px]'

function Row({ id, name, value, record = false }: { id: string; name: string; value: string; record?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3.5 py-[3px]">
      <dt className="text-[17px] whitespace-nowrap">{name}</dt>
      <dd id={id} className={`text-right font-pop text-[19px] leading-[1.2] font-normal ${record ? 'text-yuzu' : ''}`}>
        {value}
      </dd>
    </div>
  )
}

/** The end of a run. */
export function Over({ result: r, onAgain }: { result: Result; onAgain: () => void }) {
  const best = r.newGates ? ', a new best' : r.bestGates ? `, best ${r.bestGates}` : ''
  return (
    <section
      id="over"
      className="panel animate-rise justify-end gap-1 pb-[calc(var(--bottom)+5vh)] short:pb-(--bottom)"
    >
      <h2 className={HEADING}>Snowed under</h2>
      <p
        id="points"
        className="font-pop text-[clamp(54px,17vmin,92px)] leading-[1.08] text-white tabular-nums ink-[.18em] short:text-[52px]"
      >
        {r.gates}
      </p>
      <p
        id="record"
        className="min-h-[1.4em] text-[18px] font-black text-yuzu ink-[5px]"
      >{`${r.gates === 1 ? 'gate' : 'gates'}${best}`}</p>
      <dl className="mt-3 mb-10 w-[min(100%,320px)] text-white ink-[5px] short:mt-1 short:mb-6">
        <Row id="most" name="Points" value={r.points.toLocaleString('en')} record={r.newPoints} />
        <Row id="far" name="Distance" value={`${r.metres.toLocaleString('en')} m`} />
        <Row id="trick" name="Best trick" value={r.trick} />
      </dl>
      <BigButton id="again" onClick={onAgain}>
        Ride again
      </BigButton>
    </section>
  )
}

const ADVICE: Record<number, string> = {
  [FALL.wash]: 'Ease off as the edge starts to chatter.',
  [FALL.edge]: 'Let the board run flat before changing edges.',
  [FALL.landing]: 'Start the trick on the snow. Let go before landing.',
  [FALL.hit]: 'Look for the wider gap. Start the turn sooner.',
}

/** Give one way to ride the same spot on the next try. */
export function PracticeEnd({ attempt: a, onAgain }: { attempt: Attempt; onAgain: () => void }) {
  const advice =
    a.rail && a.how === FALL.landing
      ? 'Let go halfway along the rail. Land with the board straight.'
      : a.rail && a.how === FALL.hit
        ? 'Line up before the ramp. Ride straight onto the rail.'
        : ADVICE[a.how]
  return (
    <section
      id="practice-end"
      className="panel animate-rise justify-end gap-2 pb-[calc(var(--bottom)+5vh)] text-center text-white short:pb-(--bottom)"
    >
      <p className="text-[17px] font-black text-yuzu ink-[4.5px]">
        Practice · {a.metres} m · {a.kmh} km/h
      </p>
      <h2 className={HEADING}>{FALLS[a.how]?.name}</h2>
      <p className="max-w-[360px] text-[19px] font-black text-balance ink-[5px]">{advice}</p>
      {a.skids > 0 && (
        <p className="ink-[4px] short:hidden">
          Saved {a.saves} of {a.skids} {a.skids === 1 ? 'skid' : 'skids'}
        </p>
      )}
      <div className="mt-8 short:mt-4">
        <BigButton id="again" onClick={onAgain}>
          Try again
        </BigButton>
      </div>
    </section>
  )
}

const CHOICE = `${SMALL} inline-flex min-h-11 items-center justify-center`

const KEYS = [
  ['Left, right', 'Look from the lift'],
  ['Enter', 'Skip to the top'],
  ['Tab', 'Resize the small map'],
  ['O', 'View from above'],
]

const MOVES = [
  ['Slide left thumb', 'Left, right', 'Lean'],
  ['Tap right thumb', 'Space', 'Jump'],
  ['Flick across', 'J, L', 'Spin'],
  ['Flick up, down', 'I, K', 'Flip'],
  ['Hold right thumb', 'Shift', 'Grab'],
  ['Swipe up in air', 'Shift then Up', 'Japan grab'],
  ['Left thumb up, down', 'Up, down', 'Press nose, tail'],
  ['Pull farther down', 'B', 'Brake'],
]

function Guide() {
  return (
    <dl
      id="guide"
      className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-[17px] font-black text-white ink-[4.5px] short:gap-y-0.5 short:text-[16px] short:leading-[1.24] max-[370px]:text-[15px]"
    >
      {MOVES.map(([touch, keys, does]) => (
        <Fragment key={does}>
          <dt className="text-right text-yuzu">
            <span className="hidden group-data-touched/app:inline pointer-coarse:inline group-data-keys/app:hidden!">
              {touch}
            </span>
            <span className="group-data-touched/app:hidden pointer-coarse:hidden group-data-keys/app:inline!">
              {keys}
            </span>
          </dt>
          <dd>{does}</dd>
        </Fragment>
      ))}
    </dl>
  )
}

/** A real mountain also has a list of its keys, which phones leave out, and a way back to the other resorts. */
export function Paused({
  real,
  onStop,
  fox,
  ghost,
  onGhost,
  vibration,
  onVibration,
  onResume,
  onHome,
  onRetry,
  retryLabel,
}: {
  real: boolean
  onStop?: () => void
  fox?: string
  ghost?: boolean
  onGhost: () => void
  vibration: boolean | null
  onVibration: () => void
  onResume: () => void
  onHome: () => void
  onRetry?: () => void
  retryLabel: string
}) {
  return (
    <section
      id="paused"
      className="panel justify-center gap-8 bg-ai-deep/50 short:flex-row short:justify-evenly short:gap-2 short:pt-6"
    >
      <div className="flex flex-col items-center gap-6 short:gap-3">
        <h2 className={HEADING}>Paused</h2>
        {fox && <FoxGuide line={fox} />}
        <Guide />
        {real && (
          <dl
            id="keys"
            className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-[16px] text-white ink-[4.5px] group-data-touched/app:hidden pointer-coarse:hidden group-data-keys/app:grid!"
          >
            {(onStop ? KEYS.slice(2, 3) : fox ? KEYS.slice(2) : KEYS).map(([key, does]) => (
              <Fragment key={key}>
                <dt className="text-right text-yuzu">{key}</dt>
                <dd>{does}</dd>
              </Fragment>
            ))}
          </dl>
        )}
      </div>
      <div className="flex flex-col items-center gap-7 short:gap-5">
        <BigButton id="resume" onClick={onResume}>
          Keep riding
        </BigButton>
        <div className="flex items-center justify-center gap-3" id="ride-settings">
          {fox && ghost !== undefined && (
            <button
              id="fox-ghost-toggle"
              type="button"
              {...shortcut('G')}
              className={CHOICE}
              onClick={onGhost}
              aria-label="Ghost"
              aria-pressed={ghost}
            >
              Ghost <span className={ghost ? 'bg-yuzu' : 'bg-shade'}>{ghost ? 'On' : 'Off'}</span>
            </button>
          )}
          {vibration !== null && (
            <button
              id="vibration"
              type="button"
              {...shortcut('V')}
              className={`${CHOICE} gap-3 py-2!`}
              onClick={onVibration}
              aria-label="Vibration"
              aria-pressed={vibration}
            >
              Vibration
              <span className={`w-12 rounded-lg py-1 text-[15px] ${vibration ? 'bg-yuzu' : 'bg-shade'}`}>
                {vibration ? 'On' : 'Off'}
              </span>
            </button>
          )}
        </div>
        <div className="flex gap-3">
          {onRetry && (
            <button id="retry" {...shortcut('R')} type="button" onClick={onRetry} className={CHOICE}>
              {retryLabel}
            </button>
          )}
          {onStop ? (
            <button id="leave" type="button" {...shortcut('H')} onClick={onStop} className={CHOICE}>
              End my run
            </button>
          ) : real ? (
            <Link id="leave" to="/resorts" {...shortcut('H')} className={CHOICE}>
              All resorts
            </Link>
          ) : (
            <button id="leave" type="button" {...shortcut('H')} onClick={onHome} className={CHOICE}>
              Home
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
