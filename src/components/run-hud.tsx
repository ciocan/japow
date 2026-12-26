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
      <div className="group-data-bare/app:hidden">
        <div className="group/way absolute top-[calc(var(--top)+7px)] right-[calc(var(--side)+104px)] left-(--side) flex items-center">
          <Way>
            <div id="run-way" className="h-full min-w-3 rounded-full bg-yuzu" />
            <i
              id="run-far"
              className="absolute -top-1 hidden h-5 w-[5px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_0_2px_var(--color-ai)] data-on:block"
            />
          </Way>
        </div>
        <div className="absolute inset-x-0 top-[calc(var(--top)+46px)] text-center short:top-[calc(var(--top)+30px)]">
          <div
            id="run-score"
            className="text-[clamp(44px,14.5vmin,76px)] leading-[1.05] tabular-nums ink-[.2em] data-on:animate-gate short:text-[40px]"
          />
          <div className="mt-1 flex h-[30px] justify-center">
            <div id="run-flock" className="relative flex items-center">
              <b id="run-times" className="relative ml-[15px] text-[21px] font-normal" />
            </div>
          </div>
        </div>
      </div>
      <div id="run-calls" className="absolute inset-x-0 top-[27%] text-center short:top-[34%]" />
      <p
        id="run-tip"
        className="absolute inset-x-0 top-[37%] px-7 text-center font-text text-[clamp(18px,5vmin,24px)] leading-[1.25] font-black text-balance opacity-0 ink-[5px] data-on:animate-lesson short:top-[52%]"
      />
      <div className="absolute inset-x-0 bottom-[calc(var(--bottom)+92px)] text-center text-[27px] leading-none tabular-nums short:bottom-(--bottom)">
        <span id="run-speed" />
        <small className="mt-1 block text-[13px] ink-[3.6px]">km/h</small>
      </div>
    </div>
  )
})
