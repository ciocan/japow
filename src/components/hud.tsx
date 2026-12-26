import { memo, type ReactNode } from 'react'

const PAW =
  'M16 15c4 0 8 5 8 9 0 3-3 4-5 3s-4-1-6 0-5 0-5-3c0-4 4-9 8-9zM6 12c2 0 3.500 2 3.500 4S8 19 6.500 19 3 17 3 15s1-3 3-3zm20 0c2 0 3 1 3 3s-2 4-3.500 4-3-1-3-3 1.500-4 3.500-4zM12 4c2 0 3 2 3 4.500S14 13 12.500 13 9 11 9 8.500 10 4 12 4zm8 0c2 0 3 2 3 4.500S21 13 19.500 13 17 11 17 8.500 18 4 20 4z'
const SIDEWAYS = 'M30 48L18 60l12 12M90 48l12 12-12 12'

/** A ring for one thumb. It waits where the thumb should go, then follows it. */
function Pad({ arrows, className, children }: { arrows: string; className: string; children: ReactNode }) {
  return (
    <div
      className={`group/pad absolute bottom-[calc(var(--bottom)+62px)] size-[120px] opacity-0 transition-opacity duration-300 group-data-touched/app:opacity-34 group-data-new/pads:opacity-80! data-on:opacity-62 short:bottom-[calc(var(--bottom)+34px)] ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="absolute inset-0 line-[5] [filter:drop-shadow(0_0_1.5px_var(--color-ai))_drop-shadow(0_0_1.5px_var(--color-ai))]"
      >
        <circle cx="60" cy="60" r="54" />
        <path d={arrows} />
      </svg>
      <i className="absolute top-[38px] left-[38px] size-11 rounded-full border-3 border-white bg-shu shadow-[0_0_0_2px_var(--color-ai)]" />
      <span className="absolute -inset-x-[30px] top-[124px] text-center font-text text-[15px] leading-[1.2] font-black opacity-0 transition-opacity duration-300 ink-[4.5px] group-not-data-on/pad:group-data-new/pads:opacity-100 short:-top-[22px] short:group-last/pad:-top-[38px]">
        {children}
      </span>
    </div>
  )
}

/** The readout while riding. engine/hud.ts fills it in, so React must never render it twice. */
export const HudView = memo(function HudView() {
  return (
    <div
      id="hud"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 font-pop text-white opacity-0 transition-opacity duration-300 ink-[4.8px] group-data-[screen=riding]/app:opacity-100"
    >
      <div
        id="gates"
        className="absolute inset-x-0 top-[calc(var(--top)+62px)] text-center text-[clamp(56px,19vmin,92px)] leading-none tabular-nums ink-[.2em] group-data-course/app:top-[calc(var(--top)+84px)] data-on:animate-gate short:top-(--top) short:text-[52px]"
      />
      <div className="absolute top-(--top) left-(--side) group-data-lab/app:not-group-data-course/app:hidden">
        <div id="score" className="text-[clamp(30px,9.4vmin,46px)] leading-[1.1] tabular-nums ink-[.24em]" />
        <div id="flock" className="group/flock mt-0.5 flex h-[30px] items-center" />
      </div>
      <div id="calls" className="absolute inset-x-0 top-[25%] text-center short:top-[22%]" />
      <div
        id="combo"
        className="absolute bottom-[calc(var(--bottom)+214px)] left-1/2 -ml-[84px] w-[168px] text-center text-[19px] opacity-0 transition-opacity duration-250 data-on:opacity-100 short:bottom-[calc(var(--bottom)+70px)]"
      >
        <b className="block font-normal whitespace-nowrap text-yuzu" />
        <i className="mt-[3px] block h-2 rounded-[4px] bg-yuzu shadow-[0_0_0_2.5px_var(--color-ai)]" />
      </div>
      <div
        id="place"
        className="absolute inset-x-0 top-[34%] text-center text-[clamp(26px,8.4vmin,44px)] leading-[1.2] opacity-0 data-on:animate-place short:top-[31%]"
      >
        <b className="block font-normal" />
        <span lang="ja" className="-mr-[.3em] text-[.56em] tracking-[.3em] text-shade" />
      </div>
      <p
        id="tip"
        className="absolute inset-x-0 top-[45%] px-7 text-center font-text text-[clamp(16px,4.5vmin,21px)] leading-[1.3] font-black text-balance opacity-0 ink-[5px] data-on:animate-tip short:top-[58%]"
      />
      <div
        id="fox"
        className="absolute inset-x-0 bottom-[calc(var(--bottom)+196px)] text-center text-[20px] opacity-0 transition-opacity duration-300 data-on:opacity-100 short:bottom-[calc(var(--bottom)+10px)]"
      >
        <p />
        <div className="mt-1 flex justify-center gap-[7px]">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <svg
              key={i}
              viewBox="0 0 32 32"
              className="size-[30px] fill-white stroke-ai stroke-5 opacity-55 transition-[scale] duration-250 ease-[cubic-bezier(.3,2,.5,1)] [paint-order:stroke] [stroke-linejoin:round] even:mt-[9px] data-in:scale-[1.18] data-in:fill-fox data-in:opacity-100"
            >
              <path d={PAW} />
            </svg>
          ))}
        </div>
      </div>
      <div id="pads" className="group/pads hidden group-data-touched/app:block pointer-coarse:block">
        <Pad arrows={SIDEWAYS} className="left-[calc(23%-60px)] short:left-[calc(13%-60px)]">
          Steer
        </Pad>
        <Pad
          arrows={`${SIDEWAYS}M48 30l12-12 12 12M48 90l12 12 12-12`}
          className="left-[calc(77%-60px)] group-data-lab/app:not-group-data-jumps/app:hidden short:left-[calc(87%-60px)]"
        >
          Tap to jump
          <br />
          Flick for tricks
        </Pad>
      </div>
    </div>
  )
})
