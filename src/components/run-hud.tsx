import { memo } from 'react'

/** The way to the great gate, with the torii at its end. */
export function Way({ children }: { children?: React.ReactNode }) {
  return (
    <>
      <div className="h-3 flex-1 rounded-full bg-ai/45 shadow-[0_0_0_2.5px_var(--color-ai)]">
        <div className="relative h-full">{children}</div>
      </div>
      <svg
        viewBox="0 0 32 28"
        className="-ml-0.5 size-8 shrink-0 fill-shu stroke-ai stroke-[2.6] [paint-order:stroke] [stroke-linejoin:round] group-data-there/way:animate-gate"
      >
        <path d="M2 4c9 3 19 3 28 0v5H2zM6 9h4v17H6zm16 0h4v17h-4zM4 13h24v3.600H4z" />
      </svg>
    </>
  )
}

/** The readout of the run. engine/run-hud.ts fills it in, so React must never render it twice. */
export const RunHudView = memo(function RunHudView() {
  return (
    <div
      id="run-hud"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 font-pop text-white opacity-0 transition-opacity duration-300 ink-[4.8px] group-data-lab/app:group-data-[screen=riding]/app:opacity-100"
    >
      <div className="absolute top-[calc(var(--top)+5px)] right-[calc(var(--side)+104px)] left-(--side) flex items-center justify-end gap-3 portrait:max-[620px]:group-data-fox/app:inset-x-0 portrait:max-[620px]:group-data-fox/app:top-[calc(var(--top)+clamp(63px,16.5vmin,88px))] portrait:max-[620px]:group-data-fox/app:justify-center landscape:not-group-data-bare/app:max-w-[min(31vw,390px)]">
        <div className="group/way flex flex-1 items-center group-data-bare/app:hidden">
          <Way>
            <div id="run-way" className="h-full min-w-3 rounded-full bg-yuzu" />
            <i
              id="run-far"
              className="absolute -top-1 hidden h-5 w-[5px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_2px_var(--color-ai)] data-on:block"
            />
          </Way>
        </div>
        <div className="text-[clamp(19px,5.6vmin,27px)] leading-none whitespace-nowrap tabular-nums">
          <span
            id="run-speed"
            className="inline-block min-w-[2.4em] text-right max-[620px]:group-data-fox/app:min-w-0"
          />
          <small className="ml-1 text-[13px] ink-[3.6px]">km/h</small>
        </div>
      </div>
      <div className="absolute top-[calc(var(--top)+clamp(47px,9vmin,60px))] left-(--side) group-data-bare/app:hidden">
        <div
          id="run-score"
          className="text-[min(clamp(32px,10vmin,64px),var(--fit,64px))] leading-[1.15] tabular-nums ink-[.2em] data-on:animate-earned short:text-[min(30px,var(--fit,30px))]"
        />
        <div id="run-flock" className="mt-[max(12px,1.6vmin)] flex items-center text-[clamp(14px,4vmin,21px)]">
          <b id="run-times" className="relative ml-[1em] font-normal" />
        </div>
      </div>
      <div
        id="run-calls"
        className="absolute top-[calc(var(--top)+clamp(56px,10vmin,70px))] right-(--side) w-[43%] text-right landscape:w-[31%]"
      />
      <p
        id="run-tip"
        onAnimationEnd={(event) => event.currentTarget.removeAttribute('data-on')}
        className="absolute inset-x-(--side) bottom-(--bottom) text-center font-text text-[clamp(16px,4.6vmin,24px)] leading-[1.25] font-black text-balance opacity-0 ink-[5px] data-on:animate-lesson"
      />
    </div>
  )
})
