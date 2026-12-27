const BUTTON = 'focus-ring size-12 cursor-pointer place-items-center'
const ICON =
  'size-[30px] line-[2.6] [filter:drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1.5px_var(--color-ai))]'

interface Props {
  sound: boolean
  over: boolean // a run has ended, and its end is on the screen
  onSound: () => void
  onPause: () => void
  onHome: () => void
}

/** Sound and pause, in the top corner. After a run the way home stands there, where the title has About. */
export function Tools({ sound, over, onSound, onPause, onHome }: Props) {
  return (
    <div className="absolute top-[calc(var(--top)-4px)] right-[calc(var(--side)-6px)] flex">
      {over && (
        <button
          id="leave"
          type="button"
          aria-keyshortcuts="H"
          title="Home (H)"
          onClick={onHome}
          className="focus-ring flex h-12 cursor-pointer touch-manipulation items-center px-1.5 text-[17px] font-black text-white ink-[4.5px]"
        >
          Home
        </button>
      )}
      <button
        id="sound"
        type="button"
        aria-label="Sound"
        aria-keyshortcuts="M"
        aria-pressed={sound}
        onClick={onSound}
        className={`grid ${BUTTON}`}
      >
        <svg viewBox="0 0 24 24" className={ICON}>
          <path d="M4 9.5h3.2L12 5.4v13.2L7.2 14.5H4z" className="fill-white stroke-[1.6]" />
          <path
            d={sound ? 'M15.2 9.2c1.6 1.6 1.6 4 0 5.6M17.8 6.8c3 3 3 7.4 0 10.4' : 'M15.6 9.6l4.8 4.8m0-4.8l-4.8 4.8'}
          />
        </svg>
      </button>
      <button
        id="pause"
        type="button"
        aria-label="Pause"
        aria-keyshortcuts="P Escape"
        onClick={onPause}
        className={`hidden group-data-[screen=riding]/app:grid ${BUTTON}`}
      >
        <svg viewBox="0 0 24 24" className={ICON}>
          <path d="M8.6 6v12M15.4 6v12" />
        </svg>
      </button>
    </div>
  )
}
