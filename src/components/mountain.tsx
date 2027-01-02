import { Link } from '@tanstack/react-router'
import { memo, useState } from 'react'
import { shortcut } from '../engine/menu'
import type { FoxRide } from '../engine/fox-run'
import type { Note } from '../engine/live'
import type { Size } from '../engine/minimap'
import { keepName, lastName } from '../engine/name'
import { NAME_MAX, nickname } from '../engine/nickname'
import type { Place } from '../resorts'
import { FoxDrop } from './fox-home'
import { BigButton } from './big-button'
import { Arrow } from './links'
import { SMALL } from './small-button'

const BUTTON =
  'focus-ring pointer-events-auto hidden size-12 cursor-pointer place-items-center group-data-[screen=riding]/app:grid'
const EDGE =
    '[filter:drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1px_var(--color-ai))_drop-shadow(0_0_1.5px_var(--color-ai))]',
  ICON = `size-[30px] line-[2.6] ${EDGE}`

/** The names of the pistes in the view from above. engine/overview.ts fills them in, so React must render this once. */
const Names = memo(function Names() {
  return (
    <>
      <div
        id="names"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 hidden overflow-hidden group-data-[screen=above]/app:block"
      />
      <button
        type="button"
        id="places"
        aria-keyshortcuts="ArrowUp ArrowDown Home End"
        className="focus-ring pointer-events-none absolute top-[calc(50%+28px)] left-1/2 hidden max-w-[min(90vw,312px)] short:max-[760px]:left-[72%] short:max-[760px]:max-w-[46vw] -translate-x-1/2 flex-col items-center rounded-2xl bg-ai-deep/95 px-4 py-2 text-[16px] leading-tight font-black text-white opacity-0 focus:pointer-events-auto focus:opacity-100 group-data-[screen=above]/app:flex"
      >
        <span id="place-name" aria-live="polite" className="text-yuzu" />
        <span className="text-[14px] whitespace-nowrap">↑ ↓ Choose · Enter to ride</span>
      </button>
    </>
  )
})

/** The names over the other riders. engine/tags.ts fills them in. */
const Tags = memo(function Tags() {
  return (
    <div
      id="tags"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden overflow-hidden group-data-[screen=riding]/app:block"
    />
  )
})

const NAME = 'font-pop text-[clamp(38px,10vw,56px)] short:text-[34px] leading-[1.1] font-normal text-yuzu ink-[.16em]'

/** Back to the page with all the resorts. */
export function Leave() {
  return (
    <Link
      to="/resorts"
      {...shortcut('Escape')}
      className="focus-ring pointer-events-auto absolute top-[calc(var(--top)-4px)] left-[calc(var(--side)-6px)] flex h-12 touch-manipulation items-center pr-2 text-[17px] font-black text-white ink-[4.5px]"
    >
      <Arrow className={EDGE} />
      Resorts
    </Link>
  )
}

/** While the map is on its way. */
export function Arriving({ place, share }: { place: Place; share: number }) {
  return (
    <div id="arriving" className="absolute inset-0 grid place-content-center gap-5 text-center">
      <p className={NAME}>{place.name}</p>
      <progress
        aria-label="The mountain is loading"
        value={share}
        className="h-4 w-[min(70vw,280px)] appearance-none overflow-hidden rounded-full border-[3px] border-ai bg-white [&::-moz-progress-bar]:bg-shu [&::-webkit-progress-bar]:bg-white [&::-webkit-progress-value]:bg-shu"
      />
    </div>
  )
}

const OLD = 'Japow has a new version. Reload to see the others'

/** The name that the others see. Nobody has to have one. */
function Nick({ note, onName }: { note: Note; onName: () => void }) {
  const [typed, setTyped] = useState(lastName),
    [said, setSaid] = useState('')
  function keep() {
    const { name, wrong } = typed.trim() ? nickname(typed) : { name: '' }
    setSaid(wrong ?? '')
    if (name === undefined || name === lastName()) return
    keepName(name)
    onName()
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        // A phone puts its keyboard away, and that keeps the name.
        ;(document.activeElement as HTMLElement | null)?.blur()
      }}
      className="pointer-events-auto flex flex-col items-center"
    >
      <input
        id="nick"
        {...shortcut('N')}
        type="text"
        name="nickname"
        aria-label="Your name for the others on the mountain"
        placeholder="Your name"
        autoComplete="off"
        autoCapitalize="words"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        maxLength={NAME_MAX}
        value={typed}
        onChange={(e) => {
          setTyped(e.target.value)
          setSaid('')
        }}
        onBlur={keep}
        className="focus-ring w-[176px] touch-manipulation rounded-2xl bg-white px-4 py-2 text-center text-[17px] leading-tight font-black text-ai shadow-[0_4px_0_rgb(15_34_80/.35)] select-text placeholder:text-ai/45"
      />
      <output className="mt-1.5 block text-[14px] leading-tight font-black text-white ink-[4px] empty:hidden">
        {said || (note === 'name' ? 'Pick another name' : note === 'old' ? OLD : '')}
      </output>
    </form>
  )
}

interface FirstProps {
  fox: boolean
  place: Place
  note: Note
  onGo: () => void
  onName: () => void
}

/** The first look at the mountain: what it is called, and a way onto the snow. */
function First({ place, fox, note, onGo, onName }: FirstProps) {
  return (
    <div id="first" className="pointer-events-none absolute inset-0 hidden group-data-[screen=above]/app:block">
      <Leave />
      <header className="absolute inset-x-0 top-[calc(var(--top)+38px)] text-center md:right-auto md:left-(--side) md:text-left short:right-auto short:left-(--side) short:text-left">
        <h1 className={NAME}>{place.name}</h1>
        <p className="mt-1.5 text-[16px] font-black text-white ink-[4.5px]">
          {fox ? 'Fox run · Mount Isola' : place.sum}
        </p>
      </header>
      <div className="absolute inset-x-0 bottom-(--bottom) flex flex-col items-center gap-3.5 short:right-auto short:left-(--side)">
        {fox ? (
          <p className="mb-1 text-[20px] font-black text-white ink-[5px]">Carve on the prints for more points</p>
        ) : (
          <Nick note={note} onName={onName} />
        )}
        {import.meta.env.DEV && fox ? (
          <FoxDrop onGo={onGo} />
        ) : (
          <>
            <BigButton id="drop" onClick={onGo}>
              Drop in
            </BigButton>
            {import.meta.env.DEV && place.map === 'rusutsu' && <FoxDrop />}
          </>
        )}
        <p className="text-[16px] font-black text-white ink-[4.5px]">
          <span className="pointer-coarse:hidden group-data-keys/app:hidden!">
            {fox ? 'or click the map for a free ride' : 'or click a run, a lift or any place'}
          </span>
          <span className="hidden pointer-coarse:inline group-data-keys/app:hidden!">
            {fox ? 'or tap the map for a free ride' : 'or tap a run, a lift or any place'}
          </span>
          <span className="hidden group-data-keys/app:inline">
            {fox ? 'Tab to choose a free ride' : 'Tab to choose a run or lift'}
          </span>
        </p>
      </div>
    </div>
  )
}

interface Props {
  fox: FoxRide
  place: Place
  first: boolean // nobody has ridden yet
  minimap: Size
  note: Note
  onMinimap: () => void
  onName: () => void
  onAbove: (on: boolean) => void
}

/** What only a real mountain has: the small map, and the view from above. */
export function Mountain({ place, fox, first, minimap, note, onMinimap, onName, onAbove }: Props) {
  return (
    <>
      <Names />
      <Tags />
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
      {first ? (
        <First place={place} fox={!!fox && !fox.home} note={note} onGo={() => onAbove(false)} onName={onName} />
      ) : (
        <>
          <div
            id="map-hint"
            className="pointer-events-none absolute inset-x-0 top-[calc(var(--top)+4px)] hidden px-16 text-center group-data-[screen=above]/app:block"
          >
            <p className="text-[16px] font-black text-white ink-[4.5px]">
              <span className="group-data-touched/app:hidden">
                Click a place to ride, or press Tab and Enter
                <span className="block text-[14px] opacity-85">Arrows turn · + and − zoom · WASD moves</span>
              </span>
              <span className="hidden group-data-touched/app:inline">
                Tap a place or a name to ride from there
                <span className="block text-[14px] opacity-85">Drag to turn, pinch to zoom, two fingers to move</span>
              </span>
              {note === 'old' && <span className="block text-[14px]">{OLD}</span>}
            </p>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--bottom)+16px)] hidden flex-col items-center gap-3 px-6 text-center short:max-[760px]:items-start [@media(max-height:340px)]:items-start group-data-[screen=above]/app:flex">
            <button
              id="back"
              type="button"
              aria-keyshortcuts="O Escape"
              onClick={() => onAbove(false)}
              className={SMALL}
            >
              {fox?.home ? 'Back to the score' : 'Back to the ride'}
            </button>
          </div>
        </>
      )}
    </>
  )
}
