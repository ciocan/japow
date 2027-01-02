import { useLayoutEffect, useRef } from 'react'
import type { Menu } from '../engine/fox-run'
import { shortcut } from '../engine/menu'
import { FoxIcon, FoxMarks } from './fox-buttons'

interface Props {
  menu: Menu
  onSelect: (index: number) => void
  onStart: (ghost: boolean) => void
  back?: () => void
}

const top =
  'focus-ring pointer-events-auto relative flex h-12 items-center justify-center gap-1.5 px-2 text-[16px] font-black text-white ink-[4px]'

/** The list and the drawing on the mountain share one selection. Looking never starts the ride. */
export default function FoxPicker({ menu, onSelect, onStart, back }: Props) {
  const { entries, index, finished, total } = menu
  const {
    choice: { line },
    progress,
    ghost,
  } = entries[index]
  const west = line.resort === 'rusutsu',
    name = west ? 'Rusutsu' : 'Grand Hirafu'
  const other = west ? 'Grand Hirafu' : 'Rusutsu'
  const list = useRef<HTMLFieldSetElement>(null)
  useLayoutEffect(() => {
    const box = list.current,
      at = box?.children[index] as HTMLElement | undefined
    if (!box || !at) return
    if (at.offsetTop < box.scrollTop || at.offsetTop + at.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = at.offsetTop - (box.clientHeight - at.offsetHeight) / 2
    }
  }, [index])
  return (
    <>
      <nav
        aria-label="Leave fox runs"
        className="absolute top-[calc(var(--top)-4px)] left-[calc(var(--side)-7px)] flex gap-1"
      >
        {back ? (
          <button id="fox-back" type="button" className={top} {...shortcut('Escape')} onClick={back}>
            ‹ Back
          </button>
        ) : (
          <a id="fox-free" className={top} href={'/' + line.resort} {...shortcut('Escape')}>
            ‹ Free ride
          </a>
        )}
        <a id="fox-switch" className={top} {...shortcut('R')} href={'/' + (west ? 'hirafu' : 'rusutsu') + '?fox'}>
          {other} <span aria-hidden="true">›</span>
        </a>
      </nav>
      <section
        id="fox-panel"
        aria-label="Choose a fox run"
        className="pointer-events-auto absolute right-0 bottom-0 flex h-[min(48%,425px)] w-full flex-col overflow-hidden rounded-t-[26px] border-t-[3px] border-white bg-[#112a58]/97 pt-3 pb-(--bottom) text-white shadow-[0_-8px_32px_#10285836] landscape:top-[calc(var(--top)+44px)] landscape:group-data-keys/app:top-[calc(var(--top)+63px)] landscape:right-(--side) landscape:bottom-(--bottom) landscape:h-auto landscape:max-h-[710px] landscape:w-[clamp(302px,37vw,378px)] landscape:rounded-[24px] landscape:border-[3px] landscape:pb-4 short:pt-1.5 short:pb-2"
      >
        <header className="mb-2 flex items-center justify-between gap-2 px-4 short:mb-1">
          <h1 className="font-pop text-[19px] text-yuzu short:text-[16px]">Fox runs</h1>
          <p className="text-[15px] font-black tabular-nums short:text-[14px]" aria-label={name + ' finishes'}>
            {name} · {entries.filter((e) => e.progress.done).length}/{entries.length}
          </p>
        </header>
        <fieldset
          id="fox-lines"
          aria-label="Lines"
          ref={list}
          className="relative min-h-0 min-w-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain bg-[#0b2045] px-2 py-1 [scrollbar-width:thin]"
        >
          {entries.map(({ choice: { line: l, path }, progress: p, best, ghost }, i) => (
            <label
              key={l.id}
              data-selected={i === index ? '' : undefined}
              className="flex min-h-[58px] cursor-pointer items-center gap-3 rounded-xl border-2 border-transparent px-2.5 py-1.5 text-left text-[15px] leading-[1.3] font-black tabular-nums hover:bg-white/10 data-selected:border-yuzu data-selected:bg-white/13 has-focus-visible:outline-2 has-focus-visible:outline-white short:min-h-[52px] short:gap-1.5 short:px-2"
            >
              <input
                type="radio"
                name="fox-line"
                checked={i === index}
                className="sr-only"
                onChange={() => onSelect(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (!e.repeat) onStart(false)
                  } else if (e.key === 'Home' || e.key === 'End') {
                    e.preventDefault()
                    const at = e.key === 'Home' ? 0 : entries.length - 1
                    list.current?.querySelectorAll('input')[at]?.focus()
                    onSelect(at)
                  }
                }}
              />
              <span
                className={p.done ? 'text-[#9ef0d3]' : 'text-white/70'}
                aria-label={p.done ? 'Finished' : p.tried ? 'Tried' : 'New'}
              >
                {p.done ? '✓' : p.tried ? '◐' : '○'}
              </span>
              <span className="grow">
                <span className="flex flex-wrap items-center gap-x-1.5">
                  <strong className="text-[17px] font-black short:text-[16px]">{l.name}</strong>
                  {l.trees && (
                    <span className="inline-flex items-center gap-0.5 text-[14px] text-[#9ef0d3]">
                      <svg aria-hidden="true" viewBox="0 0 18 18" className="size-4 fill-current">
                        <path d="M7 0 2.8 6.7h2L1.5 11h2L0 15h6v3h2v-3h6l-3.6-4h2.1L9.2 6.7h2L7 0Z" />
                        <path d="m13.6 3.2-1.8 3 2.2 2.9h-1.5l2.7 3.4h-1.9l2.1 2.5H18l-3-4h1.7L13.6 6h1.8Z" />
                      </svg>
                      {l.trees[path]}%<span className="sr-only"> in trees</span>
                    </span>
                  )}
                </span>
                <span className="block text-[14px] text-[#c2daf9] short:text-[13px]">
                  {l.style} · {(l.metres / 1000).toFixed(2)} km · {l.drop} m down
                </span>
              </span>
              <span className="text-right text-[14px]">
                <span
                  className={
                    l.difficulty === 'Hard'
                      ? 'text-[#ffaf99]'
                      : l.difficulty === 'Easy'
                        ? 'text-[#a2ffe5]'
                        : 'text-[#ffe49b]'
                  }
                >
                  {l.difficulty}
                </span>
                {!!best && (
                  <span className="block">
                    <span className="sr-only">Best </span>
                    {best.toLocaleString('en')}
                    {ghost && (
                      <span aria-label="Ghost" className="ml-1 text-sky-200">
                        ◈
                      </span>
                    )}
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
        <div className="px-3 pt-2 text-center text-[14px] leading-tight font-black short:pt-1">
          <FoxMarks progress={progress} label="Marks on this line" />
          <div className="mt-2 flex items-stretch justify-center gap-2 short:mt-1">
            <button
              type="button"
              id="fox-start"
              {...shortcut('Enter')}
              onClick={() => onStart(false)}
              className="focus-ring relative flex min-h-12 min-w-0 flex-1 cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-[15px] bg-linear-to-b from-[#ffdf88] to-yuzu px-2 py-1 font-pop text-[16px] font-normal text-ai shadow-[0_3px_0_#b5551e] active:translate-y-0.5 active:shadow-none short:min-h-11"
            >
              <FoxIcon />
              <span>Ride {line.name}</span>
            </button>
            {ghost && (
              <button
                type="button"
                id="fox-race"
                {...shortcut('G')}
                onClick={() => onStart(true)}
                className="focus-ring relative w-16 cursor-pointer touch-manipulation rounded-2xl bg-sky-200 text-[14px] leading-[1.05] text-ai"
              >
                Ride with
                <br />
                ghost
              </button>
            )}
          </div>
          <p className="mt-3 text-white/85 short:hidden">
            Both resorts · {finished} of {total} lines finished
          </p>
        </div>
      </section>
    </>
  )
}
