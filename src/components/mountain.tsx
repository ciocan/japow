import { memo } from 'react'
import type { Size } from '../engine/minimap'
import { SMALL } from './small-button'

const BUTTON =
  'focus-ring pointer-events-auto hidden size-12 cursor-pointer place-items-center group-data-[screen=riding]/app:grid'
const ICON =
  'size-[30px] line-[2.6] [filter:drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1.5px_var(--color-ai))]'

/** The names of the pistes in the view from above. engine/overview.ts fills them in, so React must render this once. */
const Names = memo(function Names() {
  return (
    <div
      id="names"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden overflow-hidden group-data-[screen=above]/app:block"
    />
  )
})

interface Props {
  minimap: Size
  onMinimap: () => void
  onAbove: (on: boolean) => void
}

/** What only a real mountain has: the small map, and the view from above. */
export function Mountain({ minimap, onMinimap, onAbove }: Props) {
  return (
    <>
      <Names />
      <canvas
        id="minimap"
        aria-label="Map of the mountain around you"
        hidden={minimap === null}
        className="pointer-events-none absolute top-(--top) left-(--side) hidden size-[clamp(104px,31vmin,150px)] rounded-full border-[3px] border-white bg-shade shadow-[0_0_0_2.5px_var(--color-ai)] group-data-[screen=riding]/app:not-[[hidden]]:block"
      />
      <div className="absolute top-[calc(var(--top)+44px)] right-[calc(var(--side)-6px)] flex">
        <button
          id="map"
          type="button"
          aria-label="Small map: change its size or turn it off"
          aria-keyshortcuts="Tab"
          title="Small map (Tab)"
          data-off={minimap === null ? '' : undefined}
          onClick={onMinimap}
          className={`${BUTTON} data-off:opacity-60`}
        >
          <svg viewBox="0 0 24 24" className={ICON}>
            <path d="M4 7l5-2 6 2 5-2v12l-5 2-6-2-5 2zM9 5v12M15 7v12" />
          </svg>
        </button>
        <button
          id="above"
          type="button"
          aria-label="See the mountain from above, and ride from any place on it"
          aria-keyshortcuts="O"
          title="See the mountain from above and pick a place to ride (O)"
          onClick={() => onAbove(true)}
          className={BUTTON}
        >
          <svg viewBox="0 0 24 24" className={ICON}>
            <path d="M3 19l6.5-12 4 7 2-3 5.5 8zM17 3.5v4M15 5.5h4" />
          </svg>
        </button>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-[calc(var(--top)+4px)] hidden px-16 text-center group-data-[screen=above]/app:block">
        <p className="text-[16px] font-black text-white ink-[4.5px]">
          <span className="group-data-touched/app:hidden">
            Click a place or a name to ride from there, or press Tab and Enter
            <span className="block text-[14px] opacity-85">
              Drag or arrows turn, scroll or + and - zoom, right-drag or WASD move
            </span>
          </span>
          <span className="hidden group-data-touched/app:inline">
            Tap a place or a name to ride from there
            <span className="block text-[14px] opacity-85">Drag to turn, pinch to zoom, two fingers to move</span>
          </span>
        </p>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--bottom)+16px)] hidden flex-col items-center gap-3 px-6 text-center group-data-[screen=above]/app:flex">
        <button id="back" type="button" aria-keyshortcuts="O Escape" onClick={() => onAbove(false)} className={SMALL}>
          Back to the ride
        </button>
      </div>
    </>
  )
}
