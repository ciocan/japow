import { useEffect, useRef, useState } from 'react'
import { shortcut } from '../engine/menu'
import type { Setup } from '../engine/mode'
import { SMALL } from './small-button'

const START: Setup = { powder: false, right: false, forward: false }

// Seen from overhead, with the sun at the nose. One metre is 400 units.
// Both boots move 18 mm toward the tail on the powder board.
function Diagram({ powder, right, forward }: Setup) {
  const centre = powder ? -7.2 : 0
  const rear = forward ? 9 : -15,
    front = forward ? 27 : 15
  const a = powder ? 59.4 : 60.2,
    b = powder ? 64 : 60.2
  const outline = `M-314 0Q-314 ${-a} -244 ${-a} C-190 ${-a} -95 -50.2 0 -50.2 S190 ${-b} 244 ${-b} Q314 ${-b} 314 0 T244 ${b} C190 ${b} 95 50.2 0 50.2 S-190 ${a} -244 ${a} Q-314 ${a} -314 0Z`
  return (
    <svg viewBox="-332 -115 664 238" aria-hidden="true" className="w-full overflow-visible">
      <defs>
        <pattern id="ripples" width="32" height="16" patternUnits="userSpaceOnUse">
          <path
            d="M0 16a16 16 0 0 1 32 0 M4 16a12 12 0 0 1 24 0 M8 16a8 8 0 0 1 16 0 M12 16a4 4 0 0 1 8 0"
            fill="none"
            stroke="#cfe0f4"
            strokeWidth="1.6"
          />
        </pattern>
        <linearGradient id="top-sheet" x1="0" x2="0.22" y1="0" y2="1">
          <stop stopColor="#2859a3" />
          <stop offset=".48" stopColor="#14326b" />
          <stop offset="1" stopColor="#0b2048" />
        </linearGradient>
        <linearGradient id="binding" x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#99b7d5" />
          <stop offset=".22" stopColor="#f8fcff" />
          <stop offset=".74" stopColor="#d2e4f6" />
          <stop offset="1" stopColor="#8ca7c4" />
        </linearGradient>
      </defs>
      <path d={outline} transform="translate(0 6)" strokeWidth="5" className="fill-shu stroke-shu" />
      <path d={outline} fill="url(#top-sheet)" strokeWidth="5" className="stroke-shade" />
      <path d="M-145 -53Q0 -37 146 -53L146 52Q0 37 -145 53Z" fill="url(#ripples)" opacity=".42" />
      <path d="M0 -36v72" className="stroke-shade" strokeWidth="2" />
      <circle cx="224" cy="0" r="35.2" fill="#fc4929" />
      <text x="-235" y="11" fill="#eff6ff" textAnchor="middle" className="font-pop text-[26px]" transform="skewX(-11)">
        JAPOW
      </text>
      {[-1, 1].map((s) => {
        const angle = s < 0 ? rear : front
        return (
          <g key={s} transform={`translate(${s * 104 + centre} 0)`}>
            <g
              transform={`rotate(${right ? 180 + angle : -angle})`}
              stroke="#0a1a39"
              strokeWidth="4"
              strokeLinejoin="round"
            >
              <path
                d="M-22 -42Q0 -56 22 -42L26 42Q22 65 0 65T-26 42Z"
                fill="#081936"
                opacity=".48"
                transform="translate(4 4)"
              />
              <path d="M-24 -53Q0 -68 24 -53L26 38Q25 60 0 60T-26 38Z" fill="#6985a7" />
              <path d="M-17 43L-17 -33Q0 -43 17 -33L17 43Q0 55 -17 43Z" fill="#233654" />
              <path d="M-25 -50Q0 -73 25 -50L20 -36Q0 -49 -20 -36Z" fill="url(#binding)" />
              <circle r="14" fill="#11234b" stroke="#8292ac" strokeWidth="2" />
              <circle r="5" fill="#cfe0f4" strokeWidth="2" />
              <path d="M-28 -29Q0 -37 28 -29V-6Q0 -15 -28 -6ZM-26 24Q0 16 26 24V39Q0 31 -26 39Z" fill="url(#binding)" />
              <path d="M-25 -21H-10M-22 29H-7" strokeWidth="7" strokeLinecap="round" stroke="#e2412a" />
            </g>
            <text y="106" textAnchor="middle" className="fill-shade text-[30px] font-black">
              {angle > 0 ? '+' : ''}
              {angle}°
            </text>
          </g>
        )
      })}
      <g className="fill-yuzu text-[27px] font-black">
        <text x="104" y="-89" textAnchor="middle">
          {right ? 'Right' : 'Left'} foot
        </text>
        <path d="M182 -99h42v-8l15 11-15 11v-8h-42Z" />
      </g>
    </svg>
  )
}

const choices = [
  ['powder', 'Board', 'Twin', 'Powder'],
  ['right', 'Lead foot', 'Left', 'Right'],
  ['forward', 'Stance', 'Duck', 'Forward'],
] as const

interface Props {
  active: boolean
  onFit: (setup: Setup) => void
}

export default function Equipment({ onFit, active }: Props) {
  const [saved, save] = useState(START)
  const [draft, setDraft] = useState(START)
  const panel = useRef<HTMLDialogElement>(null)
  // A second tap can open the setup during the fade into a run.
  useEffect(() => {
    if (!active) panel.current?.close()
  }, [active])
  const board = saved.powder ? 'Powder' : 'Twin',
    lead = saved.right ? 'Right' : 'Left',
    stance = saved.forward ? 'Forward' : 'Duck'
  function apply() {
    save(draft)
    panel.current?.close()
    onFit(draft)
  }

  return (
    <>
      <button
        id="setup"
        {...shortcut('E')}
        type="button"
        className={`${SMALL} flex w-[142px] items-center justify-center gap-2 px-2! py-1! max-[350px]:w-[128px] max-[350px]:gap-1`}
        aria-haspopup="dialog"
        aria-label={`Board setup, ${board}, ${lead} foot first, ${stance}`}
        onClick={() => {
          setDraft(saved)
          panel.current?.showModal()
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 32 40" className="h-9 w-7 -rotate-[27deg]">
          <path fill="currentColor" d="M9 8C8-1 24-1 23 8Q21 20 23 32C24 41 8 41 9 32Q11 20 9 8Z" />
          <circle cx="16" cy="6" r="3.7" className="fill-shu" />
          <path d="M12 14l8-2M12 24l8 2" className="line-[3.5]" />
        </svg>
        <span className="text-left">
          {board}
          <span className="mt-1 block text-[13px] text-ai/85">
            {lead} · {stance}
          </span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 24"
          className="size-4 fill-none stroke-shu stroke-[3.5] [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="m5 5 7 7-7 7" />
        </svg>
      </button>
      <dialog
        id="equipment"
        ref={panel}
        aria-labelledby="setup-title"
        className="pointer-events-auto m-auto size-full max-h-none max-w-none touch-manipulation overflow-y-auto bg-ai-deep/98 text-white backdrop:bg-ai/50"
      >
        <div className="mx-auto flex min-h-full max-w-[500px] flex-col items-center justify-center gap-[clamp(14px,4vh,40px)] px-(--side) pt-(--top) pb-(--bottom) short:max-w-[1000px] short:flex-row short:gap-[4vw]">
          <div className="w-full text-center short:w-[46%] short:min-w-0">
            <div className="relative flex h-12 items-center justify-center">
              <button
                type="button"
                id="cancel-setup"
                {...shortcut('Escape')}
                aria-label="Cancel"
                className="focus-ring absolute -left-2 flex size-12 cursor-pointer touch-manipulation items-center justify-center"
                onClick={() => panel.current?.close()}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 28 28"
                  className="size-7 fill-none stroke-white stroke-[3.6] [stroke-linecap:round]"
                >
                  <path d="M6 6l16 16M6 22 22 6" />
                </svg>
              </button>
              <h2
                id="setup-title"
                className="font-pop text-[clamp(22px,6.6vw,32px)] font-normal short:text-[clamp(18px,3.3vw,28px)]"
              >
                Board setup
              </h2>
            </div>
            <div className="mx-auto mt-[min(3vh,28px)] w-full short:mt-1 short:max-w-[112vh]">
              <Diagram {...draft} />
            </div>
            <p
              id="spec"
              aria-live="polite"
              className="mt-3 text-[16px] leading-snug font-black text-white short:mt-1 short:text-[15px]"
            >
              {draft.powder ? 'A wide nose floats in powder.' : 'Ride either end first.'}
              <span className="mt-1 block text-[14px] font-bold text-shade">
                157 cm · {draft.powder ? 'Set back 18 mm' : 'Centred'} · {draft.forward ? 'Toes forward' : 'Toes out'}
                <span className="sr-only">{draft.forward ? ' Front 27°, rear 9°' : ' Front 15°, rear −15°'}</span>
              </span>
            </p>
          </div>
          <div className="flex w-full max-w-[394px] flex-col items-center gap-[clamp(10px,2vh,18px)] short:flex-1 short:gap-2">
            {choices.map(([key, label, one, two]) => (
              <fieldset className="w-full min-w-0" key={key}>
                <legend className="sr-only">{label}</legend>
                <div className="grid grid-cols-[0.86fr_1fr_1fr] items-center gap-1.5 text-[16px] font-black max-[350px]:text-[15px] short:max-[620px]:text-[14px]">
                  <span aria-hidden="true" className="text-shade">
                    {label}
                  </span>
                  {[one, two].map((name, i) => (
                    <label key={name} className="cursor-pointer touch-manipulation">
                      <input
                        type="radio"
                        name={key}
                        value={name}
                        checked={draft[key] === !!i}
                        className="peer sr-only"
                        onChange={() => setDraft({ ...draft, [key]: !!i })}
                      />
                      <span className="flex h-12 items-center justify-center rounded-[14px] bg-white/12 transition-colors peer-checked:bg-yuzu peer-checked:text-ai-deep peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white short:h-11">
                        {name}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <button
              id="use-setup"
              {...shortcut('U')}
              type="button"
              onClick={apply}
              className="focus-ring mt-4 h-[56px] w-full cursor-pointer touch-manipulation rounded-2xl bg-shu font-pop text-[20px] font-normal text-white shadow-[0_5px_0_#891b10] active:translate-y-1 active:shadow-none short:mt-2 short:h-12"
            >
              Use setup
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
