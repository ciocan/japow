import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { SEASON } from '../engine/board'
import { shortcut } from '../engine/menu'
import { dayName } from '../engine/records'
import { UPDATES } from '../updates'
import { BIG } from './big-button'
import { FoxButtons, FriendsLink } from './fox-buttons'
import { Back, Game, LINK, PAGE } from './links'
import { PastScores, WIDTH } from './scores'
import { useVisit } from './use-visit'

/** Leave names and scores out of the static page. Only fetch them on request. */
function Earlier() {
  const [open, setOpen] = useState(false)
  return (
    <div className="shrink-0">
      <button
        id="season-scores"
        type="button"
        {...shortcut('T')}
        aria-expanded={open}
        aria-controls="standings"
        onClick={(event) => {
          if (!open) event.currentTarget.scrollIntoView({ block: 'start' })
          setOpen(!open)
        }}
        className="focus-ring flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-ai px-4 font-black text-white hover:bg-ai-deep max-md:w-full"
      >
        Season {SEASON - 1} scores
        <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-5 line-[3] ${open ? 'rotate-180' : ''}`}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <section
        id="standings"
        hidden={!open}
        aria-label="Past scores"
        className="mt-4 rounded-2xl bg-ai-deep p-3 text-white sm:p-5"
      >
        <div className={`mx-auto ${WIDTH}`}>{open && <PastScores />}</div>
      </section>
    </div>
  )
}

function DateLine({ day }: { day: string }) {
  return (
    <time dateTime={day} className="block text-[15px] font-black text-shu-deep">
      {dayName(day)} {day.slice(0, 4)}
    </time>
  )
}

export function Updates() {
  useVisit('updates')
  return (
    <main id="updates" className={PAGE}>
      <div className="mx-auto max-w-[896px]">
        <nav className="flex items-center justify-between max-[365px]:text-[15px]">
          <Back />
          <Link
            id="how-to-ride"
            to="/about"
            hash="ride"
            {...shortcut('A')}
            className={`${LINK} inline-flex h-11 items-center`}
          >
            How to ride
          </Link>
        </nav>
        <h1 className="mt-6 mb-12 flex items-end gap-3 font-pop text-[clamp(44px,13vw,68px)] leading-none font-normal text-white ink-[.18em] short:mt-1 short:mb-8 short:text-[40px]">
          Updates
          <span aria-hidden="true" className="mb-[.08em] bird size-[.62em]" />
        </h1>
        {UPDATES.map(({ id, day, title, text, picture, changes, season }) => (
          <article
            id={id}
            key={id}
            aria-labelledby={id + '-heading'}
            className={picture ? 'mt-11 scroll-mt-6 first-of-type:mt-0' : 'scroll-mt-6'}
          >
            {picture ? (
              <header className="relative before:snowcap before:absolute before:-inset-x-1 before:-top-[16px] before:z-10 before:h-[34px]">
                <img
                  src={picture.src}
                  alt={picture.alt}
                  width="1600"
                  height="1000"
                  className="aspect-[1.65] w-full rounded-t-[22px] object-cover sm:aspect-[2.4]"
                />
                <div className="absolute inset-y-0 right-[5%] flex flex-col justify-center text-center short:bottom-[18%]">
                  <DateLine day={day} />
                  <h2
                    id={id + '-heading'}
                    className="mt-1 max-w-[5.6em] font-pop text-[clamp(23px,6.6vw,58px)] leading-tight font-normal text-balance"
                  >
                    {title}
                  </h2>
                </div>
              </header>
            ) : (
              <header className="mt-8 border-t-2 border-ai/15 pt-7 sm:grid sm:grid-cols-[160px_1fr] sm:items-baseline">
                <DateLine day={day} />
                <h2 id={id + '-heading'} className="mt-1 font-pop text-[23px] leading-tight font-normal">
                  {title}
                </h2>
              </header>
            )}
            <div
              className={
                picture ? 'rounded-b-[22px] bg-white px-5 pt-5 pb-7 sm:px-9 sm:pt-7 sm:pb-9' : 'mt-2 sm:ml-[160px]'
              }
            >
              <p>{text}</p>
              {id === 'ride-with-friends' && (
                <div className="mt-5 flex max-md:justify-center">
                  <FriendsLink />
                </div>
              )}
              {id === 'fox-runs' && (
                <div className="mt-5 flex max-md:justify-center">
                  <FoxButtons day={null} />
                </div>
              )}
              {season === SEASON && (
                <div className="mt-4">
                  <Earlier />
                </div>
              )}
              {changes && (
                <div className="mt-7 grid gap-x-10 gap-y-7 border-t-2 border-ai/15 pt-7 md:grid-cols-2">
                  {changes.map(([name, detail]) => (
                    <section key={name}>
                      <h3 className="mb-1.5 font-pop text-[19px] leading-snug font-normal">{name}</h3>
                      <p>{detail}</p>
                    </section>
                  ))}
                </div>
              )}
            </div>
          </article>
        ))}
        <p className="mt-14 text-center">
          <Game id="play" className={`${BIG} inline-block`}>
            Play Japow
          </Game>
        </p>
      </div>
    </main>
  )
}
