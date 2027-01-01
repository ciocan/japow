import { memo, type ReactNode } from 'react'

const SIDEWAYS = 'M30 48L18 60l12 12M90 48l12 12-12 12'

/** A ring for one thumb. It waits where the thumb should go, then follows it. */
function Pad({ arrows, className, children }: { arrows: string; className: string; children: ReactNode }) {
  return (
    <div
      className={`group/pad absolute bottom-[calc(var(--bottom)+74px)] size-[120px] opacity-0 transition-opacity duration-300 group-data-touched/app:opacity-34 group-data-new/pads:opacity-80! data-on:opacity-62 short:bottom-[calc(var(--bottom)+34px)] ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="absolute inset-0 line-[5] [filter:drop-shadow(0_0_1.5px_var(--color-ai))_drop-shadow(0_0_1.5px_var(--color-ai))]"
      >
        <circle cx="60" cy="60" r="54" />
        <path d={arrows} />
      </svg>
      <i className="absolute top-[38px] left-[38px] size-11 rounded-full border-3 border-white bg-shu group-data-brake/pad:bg-yuzu shadow-[0_0_0_2px_var(--color-ai)]" />
      <span className="absolute group-data-chair/app:hidden -inset-x-[30px] top-[124px] text-center font-text text-[15px] leading-[1.2] font-black opacity-0 transition-opacity duration-300 ink-[4.5px] group-not-data-on/pad:group-data-new/pads:opacity-100 short:-top-[38px]">
        {children}
      </span>
    </div>
  )
}

/** Where the thumbs go. engine/pads.ts moves them, so React must never render it twice. */
export const PadsView = memo(function PadsView() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 text-white opacity-0 transition-opacity duration-300 ink-[4.8px] group-data-[screen=riding]/app:opacity-100"
    >
      <div
        id="pads"
        className="group/pads hidden group-data-touched/app:block pointer-coarse:block group-data-keys/app:hidden!"
      >
        <Pad
          arrows={`${SIDEWAYS}M50 28l10-10 10 10M50 86l10 10 10-10`}
          className="left-[calc(23%-60px)] landscape:left-[calc(13%-60px)]"
        >
          <span className="group-data-lab/app:hidden">Steer</span>
          <span className="not-group-data-lab/app:hidden">Lean</span>
          <br />
          Pull farther to brake
        </Pad>
        <Pad
          arrows={`${SIDEWAYS}M48 30l12-12 12 12M48 90l12 12 12-12`}
          className="left-[calc(77%-60px)] landscape:left-[calc(87%-60px)]"
        >
          Tap to jump
          <br />
          Flick for tricks
        </Pad>
      </div>
    </div>
  )
})
