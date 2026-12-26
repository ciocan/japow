import { useState } from 'react'
import { boast, dayName, FALLS, GREAT_M, reach, type Ending } from '../engine/records'
import { BigButton } from './big-button'
import { Way } from './run-hud'
import { SMALL } from './small-button'

/** What the score means next to the best one. */
function verdict({ score, best, first, day, metres, far }: Ending) {
  if (metres >= GREAT_M && far < GREAT_M) return 'Your first great gate!'
  const mine = day ? "today's best" : 'your best'
  if (first) return day ? 'First ride on this mountain' : 'Your first score'
  if (score > best) return day ? "Today's best" : 'A new best!'
  return score === best ? `Level with ${mine}` : `${(best - score).toLocaleString('en')} short of ${mine}`
}

/** Send a run to a friend, or copy it where a phone has nowhere to send it. */
function Share({ of: e }: { of: Ending }) {
  const [said, setSaid] = useState('Share')
  async function send() {
    const text = boast(e)
    try {
      if ('share' in navigator && matchMedia('(pointer: coarse)').matches) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setSaid('Copied')
      }
    } catch (error) {
      // Closing the share sheet is not a failure, and neither is a second tap while it opens.
      const fine = error instanceof DOMException && ['AbortError', 'InvalidStateError'].includes(error.name)
      if (!fine) setSaid('Could not share')
    }
  }
  return (
    <button id="share" type="button" onClick={() => void send()} className={SMALL}>
      {said}
    </button>
  )
}

interface Props {
  ending: Ending
  onAgain: () => void
  onOther: () => void
}

/** How far along the way to the great gate. */
const along = (metres: number) => `${Math.min(metres / GREAT_M, 1) * 100}%`

/** The end of a run: the score, what went wrong, and how close the great gate was. */
export function EndingView({ ending: e, onAgain, onOther }: Props) {
  const fall = FALLS[e.how] ?? { name: 'Wiped out', why: 'Fell' }
  // The score goes above the fallen rider and the buttons below, so that the fall itself stays in view.
  return (
    <section id="ending" className="panel animate-rise justify-between text-center text-white">
      <div className="mt-[5vh] short:mt-0">
        <h2 className="font-pop text-[clamp(24px,7vmin,38px)] leading-[1.1] font-normal ink-[.22em] short:text-[22px]">
          {fall.name}
        </h2>
        <p
          id="final"
          className="font-pop text-[clamp(56px,19vmin,104px)] leading-[1.08] tabular-nums ink-[.18em] short:text-[48px]"
        >
          {e.score.toLocaleString('en')}
        </p>
        <p id="verdict" className="text-[21px] leading-tight font-black text-yuzu ink-[5px]">
          {verdict(e)}
        </p>
        <p className="mt-1.5 text-[17px] leading-tight ink-[5px]">
          {fall.why} at {e.kmh} km/h
        </p>
      </div>
      <div className="flex w-full flex-col items-center">
        <div
          className="group/way flex w-[min(100%,330px)] items-center"
          data-there={e.metres >= GREAT_M ? '' : undefined}
        >
          <Way>
            <div className="h-full min-w-3 rounded-full bg-yuzu" style={{ width: along(e.metres) }} />
            {e.far > 60 && e.far < GREAT_M && (
              <i
                className="absolute -top-1 h-5 w-[5px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_2px_var(--color-ai)]"
                style={{ left: along(e.far) }}
              />
            )}
          </Way>
        </div>
        <p id="reach" className="mt-2 text-[17px] leading-tight ink-[5px]">
          {reach(e.metres)}
          {e.flock > 0 && `, ${e.flock} ${e.flock === 1 ? 'bird' : 'birds'} at most`}
        </p>
        <div className="mt-8 flex flex-col items-center gap-5 short:mt-5 short:flex-row">
          <BigButton id="again" onClick={onAgain}>
            Ride again
          </BigButton>
          <div className="flex gap-3">
            <button id="other" type="button" onClick={onOther} className={SMALL}>
              {e.day ? 'New mountain' : 'Daily mountain'}
            </button>
            <Share of={e} />
          </div>
        </div>
        {e.day && <p className="mt-3 text-[15px] leading-none ink-[4px]">Daily mountain, {dayName(e.day)}</p>}
      </div>
    </section>
  )
}
