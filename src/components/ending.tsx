import { useState, type FormEvent } from 'react'
import { shortcut } from '../engine/menu'
import { placed, standing, type Place } from '../engine/board'
import type { Rank } from '../engine/game'
import { keepName, lastName } from '../engine/name'
import { NAME_MAX, nickname } from '../engine/nickname'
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
    <button id="share" {...shortcut('S')} type="button" onClick={() => void send()} className={SMALL}>
      {said}
    </button>
  )
}

/** Asks for a nickname when a run has made the leaderboard. */
export function Sign({ place, onSign }: { place: Place; onSign: Props['onSign'] }) {
  const [typed, setTyped] = useState(lastName),
    [said, setSaid] = useState(''),
    [busy, setBusy] = useState(false)
  async function send(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const { name, wrong } = nickname(typed)
    if (wrong !== undefined) {
      setSaid(wrong)
      return
    }
    setBusy(true)
    setSaid('Checking your run')
    keepName(name)
    // The form goes away once the name is on the board.
    const problem = await onSign(name)
    if (problem === null) return
    setSaid(problem)
    setBusy(false)
  }
  return (
    <form
      id="sign"
      onSubmit={(e) => void send(e)}
      className="pointer-events-auto mt-2 flex flex-col items-center short:mt-0"
    >
      <p id="standing" className="text-[21px] leading-tight font-black text-yuzu ink-[5px]">
        {standing(place)}
      </p>
      <div className="mt-2.5 flex gap-2 short:mt-1.5">
        <input
          id="nick"
          {...shortcut('N')}
          type="text"
          name="nickname"
          aria-label="Nickname"
          placeholder="Nickname"
          autoComplete="off"
          autoCapitalize="words"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          maxLength={NAME_MAX}
          value={typed}
          readOnly={busy}
          onChange={(e) => {
            setTyped(e.target.value)
            setSaid('')
          }}
          className="focus-ring w-[176px] touch-manipulation rounded-2xl bg-white px-4 py-2.5 text-[18px] leading-tight font-black text-ai shadow-[0_4px_0_rgb(15_34_80/.35)] select-text placeholder:text-ai/45"
        />
        <button id="save" type="submit" disabled={busy} className={`${SMALL} bg-yuzu disabled:opacity-60`}>
          Save
        </button>
      </div>
      <output className="mt-1.5 block min-h-[1.3em] text-[15px] leading-tight ink-[4px]">
        {said || 'Save it to the leaderboard'}
      </output>
    </form>
  )
}

interface Props {
  ending: Ending
  rank: Rank
  onAgain: () => void
  onOther: () => void
  /** Returns what is wrong with the name, or null once it is saved. */
  onSign: (name: string) => Promise<string | null>
}

/** How far along the way to the great gate. */
const along = (metres: number) => `${Math.min(metres / GREAT_M, 1) * 100}%`

/** The end of a run: the score, what went wrong, and how close the great gate was. */
export function EndingView({ ending: e, rank, onAgain, onOther, onSign }: Props) {
  const fall = FALLS[e.how] ?? { name: 'Wiped out', why: 'Fell' },
    asking = placed(rank.place),
    // A phone on its side only has room for the name and the buttons.
    spare = asking ? 'short:hidden' : ''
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
        <p id="verdict" className={`text-[21px] leading-tight font-black text-yuzu ink-[5px] ${spare}`}>
          {verdict(e)}
        </p>
        <p className={`mt-1.5 text-[17px] leading-tight ink-[5px] ${spare}`}>
          {fall.why} at {e.kmh} km/h
        </p>
        {asking && <Sign place={rank.place} onSign={onSign} />}
        {rank.note && (
          <output id="note" className="mt-2 block text-[17px] leading-tight text-yuzu ink-[5px]">
            {rank.note}
          </output>
        )}
      </div>
      <div className="flex w-full flex-col items-center">
        <div id="end-progress" className={`flex w-full flex-col items-center ${spare}`}>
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
        </div>
        <div className={`mt-8 flex flex-col items-center gap-5 short:flex-row ${asking ? 'short:mt-2' : 'short:mt-5'}`}>
          <BigButton id="again" onClick={onAgain}>
            Ride again
          </BigButton>
          <div className="flex gap-3">
            <button id="other" {...shortcut('D')} type="button" onClick={onOther} className={SMALL}>
              {e.day ? 'New mountain' : 'Daily mountain'}
            </button>
            <Share of={e} />
          </div>
        </div>
        {e.day && (
          <p id="end-day" className={`mt-3 text-[15px] leading-none ink-[4px] ${spare}`}>
            Daily mountain, {dayName(e.day)}
          </p>
        )}
      </div>
    </section>
  )
}
